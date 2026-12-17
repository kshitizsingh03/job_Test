import crypto from 'node:crypto';
import { newId, query, queryAll, queryOne, recordAuditLog } from '../db.js';
import { ApiError } from '../lib/llm.js';
import {
  PLAN_CATALOG,
  PAID_PLAN_LIST,
  getPlanForUser,
  resolveEffectivePlanId,
} from '../lib/plans.js';
import { getRazorpayConfigStatus } from './onboardingPaymentService.js';

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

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
      `You have reached your monthly limit of ${quota.limit} job & internship applications on the ${quota.planName}. Upgrade to JobReady Pro (₹400/mo) for up to 25 applications/month.`,
      { limitReached: true, jobLimitReached: true, jobApplyQuota: quota }
    );
  }
  return quota;
}

export async function consumeJobApplyQuota(user) {
  if (!user || user.role === 'admin' || user.role === 'super_admin') return null;
  const quota = await assertJobApplyQuotaAvailable(user);
  const currentMonth = new Date().toISOString().slice(0, 7);
  const nextUsed = quota.used + 1;
  const nowIso = new Date().toISOString();

  await query(
    `INSERT INTO student_profiles (user_id, job_apply_count, job_apply_month, updated_at)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id) DO UPDATE
       SET job_apply_count = EXCLUDED.job_apply_count,
           job_apply_month = EXCLUDED.job_apply_month,
           updated_at = EXCLUDED.updated_at`,
    [user.id, nextUsed, currentMonth, nowIso]
  );

  return {
    ...quota,
    used: nextUsed,
    remaining: Math.max(0, quota.limit - nextUsed),
  };
}

export async function getSubscriptionState(userId) {
  const user = await queryOne('SELECT * FROM users WHERE id = $1', [userId]);
  if (!user) throw new ApiError(404, 'User not found.');

  const effectivePlanId = resolveEffectivePlanId(user);
  const activePlan = PLAN_CATALOG[effectivePlanId] || PLAN_CATALOG.free;
  const resumeQuota = await getResumeQuotaForUser(user);
  const jobApplyQuota = await getJobApplyQuotaForUser(user);

  let orders = [];
  try {
    orders = await queryAll(
      'SELECT id, plan_id, plan_name, amount_inr, status, provider, razorpay_payment_id, created_at, paid_at FROM subscription_orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 10',
      [userId]
    );
  } catch {
    orders = [];
  }

  return {
    planId: activePlan.id,
    planName: activePlan.name,
    priceInr: activePlan.priceInr,
    status: effectivePlanId === 'free' ? 'free' : 'active',
    startedAt: user.subscription_started_at || null,
    expiresAt: user.subscription_expires_at || null,
    entitlements: activePlan.entitlements,
    resumeQuota,
    jobApplyQuota,
    plans: PAID_PLAN_LIST,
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
    razorpayConfigured: getRazorpayConfigStatus().configured,
  };
}

async function activatePlanForUser({
  userId,
  userEmail,
  userRole,
  orderId,
  plan,
  paymentId,
  provider = 'instant_checkout',
  razorpayOrderId = '',
  insertOrder = true,
}) {
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresIso = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();

  if (insertOrder) {
    await query(
      `INSERT INTO subscription_orders (
        id, user_id, plan_id, plan_name, amount_inr, status, provider, razorpay_order_id, razorpay_payment_id, period_days, created_at, paid_at
      ) VALUES ($1, $2, $3, $4, $5, 'paid', $6, $7, $8, 30, $9, $9)`,
      [orderId, userId, plan.id, plan.name, plan.priceInr, provider, razorpayOrderId, paymentId, nowIso]
    );
  } else {
    await query(
      `UPDATE subscription_orders
       SET status = 'paid', razorpay_payment_id = $1, paid_at = $2
       WHERE id = $3`,
      [paymentId, nowIso, orderId]
    );
  }

  await query(
    `UPDATE users
     SET subscription_plan = $1,
         subscription_status = 'active',
         subscription_started_at = $2,
         subscription_expires_at = $3,
         last_active_at = $2
     WHERE id = $4`,
    [plan.id, nowIso, expiresIso, userId]
  );

  await query(
    `INSERT INTO notifications (id, user_id, kind, title, body, route, created_at)
     VALUES ($1, $2, 'subscription_active', $3, $4, '/upgrade', $5)`,
    [
      newId(),
      userId,
      `${plan.name} Activated (₹${plan.priceInr}/mo)`,
      `All ${plan.name} features are now unlocked for 30 days.`,
      nowIso,
    ]
  );

  await recordAuditLog({
    actorUserId: userId,
    actorEmail: userEmail,
    actorRole: userRole,
    action: 'SUBSCRIPTION_UPGRADED',
    target: plan.id,
    details: { orderId, planName: plan.name, amountInr: plan.priceInr, provider, paymentId },
  });

  return {
    receipt: {
      orderId,
      paymentId,
      planId: plan.id,
      planName: plan.name,
      amountInr: plan.priceInr,
      subscribedAt: nowIso,
      expiresAt: expiresIso,
    },
    subscription: await getSubscriptionState(userId),
  };
}

export async function checkoutSubscriptionPlan(userId, { planId }, customFetch = null) {
  const cleanPlanId = String(planId || '').trim();
  const plan = PLAN_CATALOG[cleanPlanId];
  if (!plan || cleanPlanId === 'free') {
    throw new ApiError(400, 'Please select a valid paid plan (₹150, ₹300, or ₹400/month).');
  }

  const user = await queryOne('SELECT * FROM users WHERE id = $1', [userId]);
  if (!user) throw new ApiError(404, 'Student account not found.');

  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();

  // If Razorpay keys are configured on server, create a real Razorpay Order for live Checkout
  if (keyId && keySecret) {
    const orderId = newId();
    const nowIso = new Date().toISOString();
    const fetcher = customFetch || fetch;
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

    const res = await fetcher(`${RAZORPAY_API_BASE}/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: Math.round(plan.priceInr * 100),
        currency: 'INR',
        receipt: orderId.slice(0, 40),
        notes: {
          subscription_order_id: orderId,
          user_id: userId,
          plan_id: plan.id,
        },
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.id) {
      throw new ApiError(
        502,
        data?.error?.description || `Razorpay order creation failed (${res.status}).`
      );
    }

    await query(
      `INSERT INTO subscription_orders (
        id, user_id, plan_id, plan_name, amount_inr, status, provider, razorpay_order_id, period_days, created_at
      ) VALUES ($1, $2, $3, $4, $5, 'pending', 'razorpay', $6, 30, $7)`,
      [orderId, userId, plan.id, plan.name, plan.priceInr, String(data.id), nowIso]
    );

    return {
      mode: 'razorpay',
      order: {
        keyId,
        razorpayOrderId: String(data.id),
        subscriptionOrderId: orderId,
        amount: Number(data.amount || plan.priceInr * 100),
        currency: 'INR',
        planId: plan.id,
        planName: plan.name,
        description: `${plan.name} (₹${plan.priceInr}/month)`,
        customer: {
          name: user.name || 'Student',
          email: user.email || '',
        },
      },
    };
  }

  // Fallback instant activation when Razorpay keys are not configured yet
  const orderId = newId();
  const paymentId = `jr_pay_${Date.now()}`;
  const activated = await activatePlanForUser({
    userId,
    userEmail: user.email,
    userRole: user.role,
    orderId,
    plan,
    paymentId,
    provider: 'instant_checkout',
    insertOrder: true,
  });

  return {
    mode: 'instant',
    ...activated,
  };
}

export async function verifyRazorpaySubscriptionPayment(
  userId,
  { subscriptionOrderId, razorpay_order_id, razorpay_payment_id, razorpay_signature }
) {
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keySecret) {
    throw new ApiError(503, 'RAZORPAY_KEY_SECRET is not configured on server.');
  }
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    throw new ApiError(400, 'Missing Razorpay payment verification fields.');
  }

  const order = subscriptionOrderId
    ? await queryOne('SELECT * FROM subscription_orders WHERE id = $1 AND user_id = $2', [
        subscriptionOrderId,
        userId,
      ])
    : await queryOne(
        'SELECT * FROM subscription_orders WHERE razorpay_order_id = $1 AND user_id = $2',
        [razorpay_order_id, userId]
      );

  if (!order) {
    throw new ApiError(404, 'Matching subscription order not found.');
  }

  if (order.razorpay_order_id && order.razorpay_order_id !== razorpay_order_id) {
    throw new ApiError(400, 'Razorpay order ID mismatch.');
  }

  const expectedSig = crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');
  const sigA = Buffer.from(expectedSig, 'hex');
  const sigB = Buffer.from(String(razorpay_signature || '').trim(), 'hex');
  if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
    throw new ApiError(401, 'Invalid Razorpay payment signature.');
  }

  const user = await queryOne('SELECT * FROM users WHERE id = $1', [userId]);
  const plan = PLAN_CATALOG[order.plan_id];
  if (!user || !plan) {
    throw new ApiError(404, 'Plan or user record not found.');
  }

  if (order.status === 'paid') {
    return {
      receipt: {
        orderId: order.id,
        paymentId: order.razorpay_payment_id || razorpay_payment_id,
        planId: plan.id,
        planName: plan.name,
        amountInr: plan.priceInr,
        subscribedAt: order.paid_at,
        expiresAt: user.subscription_expires_at,
      },
      subscription: await getSubscriptionState(userId),
    };
  }

  return activatePlanForUser({
    userId,
    userEmail: user.email,
    userRole: user.role,
    orderId: order.id,
    plan,
    paymentId: String(razorpay_payment_id),
    provider: 'razorpay',
    razorpayOrderId: String(razorpay_order_id),
    insertOrder: false,
  });
}

export async function activateSubscriptionOrderFromWebhook({
  orderId,
  paymentId = 'razorpay_paid',
  paidPaise = 0,
}) {
  const order = await queryOne('SELECT * FROM subscription_orders WHERE id = $1', [orderId]);
  if (!order) return null;

  if (order.status === 'paid') {
    return { ok: true, idempotent: true, orderId: order.id };
  }

  const expectedPaise = Number(order.amount_inr) * 100;
  if (!Number.isFinite(paidPaise) || paidPaise < expectedPaise) {
    throw new ApiError(400, `Paid amount mismatch for subscription order ${orderId}.`);
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const expiresIso = new Date(
    now.getTime() + Number(order.period_days || 30) * 24 * 60 * 60 * 1000
  ).toISOString();

  await query(
    `UPDATE subscription_orders
     SET status = 'paid', razorpay_payment_id = $1, paid_at = $2
     WHERE id = $3`,
    [paymentId, nowIso, order.id]
  );

  await query(
    `UPDATE users
     SET subscription_plan = $1,
         subscription_status = 'active',
         subscription_started_at = $2,
         subscription_expires_at = $3
     WHERE id = $4`,
    [order.plan_id, nowIso, expiresIso, order.user_id]
  );

  return { ok: true, orderId: order.id, planId: order.plan_id };
}
