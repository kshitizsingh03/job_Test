import {PLAN_CATALOG} from '../../data/plans.js';
export {PLAN_CATALOG,PAID_PLAN_LIST} from '../../data/plans.js';

export function resolveEffectivePlanId(user) {
  if (!user) return 'free';
  if (user.role === 'admin' || user.role === 'super_admin') return 'pro_400';

  const rawPlan = String(user.subscription_plan || '').trim();
  const status = String(user.subscription_status || '').trim();
  const expiresAt = user.subscription_expires_at ? new Date(user.subscription_expires_at).getTime() : null;
  const notExpired = !expiresAt || expiresAt > Date.now();

  if (PLAN_CATALOG[rawPlan] && rawPlan !== 'free' && status === 'active' && notExpired) {
    return rawPlan;
  }

  // Backward compatibility: students onboarded via paid admin program slot get full Pro entitlements
  if (user.linked_onboarding_id) {
    return 'pro_400';
  }

  return 'free';
}

export function getPlanForUser(user) {
  const planId = resolveEffectivePlanId(user);
  return PLAN_CATALOG[planId] || PLAN_CATALOG.free;
}
