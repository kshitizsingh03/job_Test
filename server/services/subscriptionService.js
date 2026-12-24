import { query, queryAll, queryOne } from '../db.js';
import { ApiError } from '../lib/llm.js';
import {
  PLAN_CATALOG,
  getPlanForUser,
  resolveEffectivePlanId,
} from '../lib/plans.js';
import {brand} from './platform.js';
import {checkout,verify,ready} from './checkout.js';

export async function getResumeQuotaForUser(user) {
  if (!user) {
    return {
      unlimited: false,
      limit: 2,
      used: 0,
      remaining: 2,
      tier: 'free',
      planId: 'free',
      planName: PLAN_CATALOG.free.name,
      paidSlot: '',
    };
  }
  if (user.role === 'admin' || user.role === 'super_admin') {
    return {
      unlimited: true,
      limit: null,
      used: 0,
      remaining: null,
      tier: 'admin',
      planId: 'pro_400',
      planName: 'Admin Unlimited',
      paidSlot: '',
    };
  }

  const plan = getPlanForUser(user);
  const profile = await queryOne('SELECT * FROM student_profiles WHERE user_id = $1', [user.id]);
  const currentMonth = new Date().toISOString().slice(0, 7);

  if (plan.resumeMonthlyLimit === null) {
    const used =
      profile?.resume_gen_month === currentMonth ? Number(profile?.resume_gen_count || 0) : 0;
    return {
      unlimited: true,
      limit: null,
      used,
      remaining: null,
      tier: 'paid',
      planId: plan.id,
      planName: plan.name,
      paidSlot: user.paid_onboarding_slot || '',
    };
  }

  if (plan.id !== 'free') {
    const used =
      profile?.resume_gen_month === currentMonth ? Number(profile?.resume_gen_count || 0) : 0;
    const limit = plan.resumeMonthlyLimit;
    return {
      unlimited: false,
      limit,
      used,
      remaining: Math.max(0, limit - used),
      tier: 'paid',
      planId: plan.id,
      planName: plan.name,
      paidSlot: user.paid_onboarding_slot || '',
    };
  }

  // Free tier: 2 total free generations
  const freeLimit = PLAN_CATALOG.free.resumeMonthlyLimit;
  const used = Number(profile?.resume_gen_count || 0);
  return {
    unlimited: false,
    limit: freeLimit,
    used,
    remaining: Math.max(0, freeLimit - used),
    tier: 'free',
    planId: 'free',
    planName: PLAN_CATALOG.free.name,
    paidSlot: '',
  };
}

export async function getJobApplyQuotaForUser(user) {
  if (!user) {
    return { limit: 2, used: 0, remaining: 2, planId: 'free' };
  }
  if (user.role === 'admin' || user.role === 'super_admin') {
    return { limit: 999, used: 0, remaining: 999, planId: 'pro_400' };
  }
  const plan = getPlanForUser(user);
  const profile = await queryOne('SELECT * FROM student_profiles WHERE user_id = $1', [user.id]);
  const currentMonth = new Date().toISOString().slice(0, 7);
  const used =
    profile?.job_apply_month === currentMonth ? Number(profile?.job_apply_count || 0) : 0;
  const limit = plan.jobApplyMonthlyLimit ?? 25;

  return {
    limit,
    used,
    remaining: Math.max(0, limit - used),
    planId: plan.id,
    planName: plan.name,
  };
}

export async function assertJobApplyQuotaAvailable(user) {
  const quota = await getJobApplyQuotaForUser(user);
  if (quota.remaining <= 0) {
    throw new ApiError(
      403,
      `You have reached your monthly limit of ${quota.limit} job & internship applications on the ${quota.planName}. Upgrade to JobReady Pro for 25 applications/month.`,
      { limitReached: true, jobLimitReached: true, jobApplyQuota: quota }
    );
  }
  return quota;
}

export async function consumeJobApplyQuota(user,db={query}) {
  const plan=getPlanForUser(user);
  const limit=plan.jobApplyMonthlyLimit;
  if(!limit)throw new ApiError(403,'This plan does not include job applications.');
  const month=new Date().toISOString().slice(0,7);
  const stored=await db.query(`INSERT INTO student_profiles(user_id,job_apply_count,job_apply_month,updated_at)
    VALUES($1,1,$2,now()) ON CONFLICT(user_id) DO UPDATE
    SET job_apply_count=CASE WHEN student_profiles.job_apply_month=$2 THEN student_profiles.job_apply_count+1 ELSE 1 END,
        job_apply_month=$2,updated_at=now()
    WHERE student_profiles.job_apply_month IS DISTINCT FROM $2 OR student_profiles.job_apply_count<$3
    RETURNING job_apply_count`,[user.id,month,limit]);
  if(!stored.rows.length)throw new ApiError(403,'You have reached your monthly application limit.',{jobLimitReached:true});
  const used=stored.rows[0].job_apply_count;
  return {limit,used,remaining:limit-used,planId:plan.id};
}

export async function getSubscriptionState(userId) {
  const user = await queryOne('SELECT * FROM users WHERE id = $1', [userId]);
  if (!user) throw new ApiError(404, 'User not found.');

  const effectivePlanId = resolveEffectivePlanId(user);
  const activePlan = PLAN_CATALOG[effectivePlanId] || PLAN_CATALOG.free;
  const {plans}=await brand();
  const resumeQuota = await getResumeQuotaForUser(user);
  const jobApplyQuota = await getJobApplyQuotaForUser(user);

  let orders = [];
  try {
    orders = await queryAll(
      "SELECT id, plan_id, plan_name, amount_inr, status, provider, razorpay_payment_id, created_at, paid_at FROM subscription_orders WHERE user_id = $1 AND provider IS DISTINCT FROM 'instant_checkout' ORDER BY created_at DESC LIMIT 10",
      [userId]
    );
  } catch {
    orders = [];
  }

  return {
    planId: activePlan.id,
    planName: activePlan.name,
    priceInr: plans.find(p=>p.id===activePlan.id)?.priceInr||0,
    status: effectivePlanId === 'free' ? 'free' : 'active',
    startedAt: user.subscription_started_at || null,
    expiresAt: user.subscription_expires_at || null,
    entitlements: activePlan.entitlements,
    resumeQuota,
    jobApplyQuota,
    plans,
    orders: orders.map((o) => ({
      id: o.id,
      planId: o.plan_id,
      planName: o.plan_name,
      amountInr: Number(o.amount_inr),
      status: o.status,
      provider: o.provider,
      paymentId: o.razorpay_payment_id || '',
      createdAt: o.created_at,
      paidAt: o.paid_at,
    })),
    razorpayConfigured: ready('student'),
  };
}


export function checkoutSubscriptionPlan(userId,body,custom){
  return checkout(userId,body,'student',custom);
}
export async function verifyRazorpaySubscriptionPayment(userId,body,custom){
  const result=await verify(userId,body,'student',custom);
  return {...result,subscription:await getSubscriptionState(userId)};
}
export async function activateSubscriptionOrderFromWebhook(){
  throw new ApiError(410,'Use the verified workspace payment endpoint.');
}
