import {queryOne,campus} from '../db.js';
import {resolveEffectivePlanId} from '../lib/plans.js';
import {getAdminBillingState} from './adminService.js';
import {check,OWNER} from './platform.js';

export async function learningSeat(email){
  const {activeProducts}=await getAdminBillingState();
  if(!activeProducts.includes('LMS'))return false;
  return Boolean(await queryOne(`SELECT 1 FROM lms_member m JOIN lms_batch b ON b.id=m.batch
    JOIN lms_program p ON p.id=b.program WHERE lower(m.email)=lower($1)
    AND NOT m.suspended AND p.deleted_at IS NULL LIMIT 1`,[email]));
}

// Check the institute licence and the learner's own subscription independently.
// Never apply the plan helper's staff privileges to a learner hand-off.
export async function jobStudentAccess(email,subject){
  if(!subject||(campus()==='main'&&email===OWNER))return null;
  const {activeProducts}=await getAdminBillingState();
  if(!activeProducts.includes('Job Ready'))return null;
  const row=await queryOne(`SELECT id,role,name,active,google_sub,subscription_plan,subscription_status,
    subscription_expires_at FROM users WHERE email=$1`,[email]);
  if(row){
    if(!row.active||row.role!=='student'||(row.google_sub&&row.google_sub!==subject))return null;
    if(resolveEffectivePlanId(row)!=='free')return {tier:'paid',name:row.name};
  }
  // A paid onboarding may predate the student's first Job Ready sign-in.
  const paid=await queryOne(`SELECT student_name AS name FROM onboarding_payments
    WHERE lower(student_email)=lower($1) AND status='paid' AND (linked_user_id IS NULL OR linked_user_id=$2)
    ORDER BY paid_at DESC NULLS LAST,created_at DESC LIMIT 1`,[email,row?.id||null]);
  // First-time free students are created only when they explicitly open Job Ready.
  return {tier:paid?'paid':'free',name:row?.name||paid?.name};
}

export async function switchStudent(req,res,session){
  const {authenticateWithVerifiedGoogleUser,createSession,setAuthCookies,checkAuthRateLimit}=await import('../lib/auth.js');
  checkAuthRateLimit(req,'job-switch:'+session.googleSub);
  const email=session.verifiedEmail;
  check(await learningSeat(email),'Your course access has changed. Sign in again.',403);
  const access=await jobStudentAccess(email,session.googleSub);
  check(access,'Job Ready is unavailable for this account. Check your access or sign in again.',403);
  const user=await authenticateWithVerifiedGoogleUser({
    email,sub:session.googleSub,name:access.name||email.split('@')[0]
  },'student');
  if(access.tier==='free')check(resolveEffectivePlanId(user)==='free','Plan changed. Refresh and try again.',409);
  setAuthCookies(req,res,await createSession(user.id,false,email,'student'));
}
