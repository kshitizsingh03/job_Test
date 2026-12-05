/**
 * Subscription & Payment Service
 * Structured cleanly around Razorpay's order -> checkout -> signature verification lifecycle
 * so real Razorpay keys/endpoints can be dropped in without refactoring UI components.
 */

export const SUBSCRIPTION_PLANS = [
  {
    id: 'starter-monthly',
    name: 'Starter Monthly',
    priceInr: 299,
    periodLabel: 'month',
    tagline: 'Great for active placement season',
    bestValue: false,
    features: [
      'Unlimited AI Resume Generations',
      '2-pass ATS optimization & score card',
      'Jobs feed & Easy Apply unlocked',
      'Full Practice & AI Mentor access',
    ],
  },
  {
    id: 'pro-quarterly',
    name: 'Placement Pro',
    priceInr: 499,
    periodLabel: '3 months',
    tagline: 'Save 44% across your entire campus drive',
    bestValue: true,
    features: [
      'Everything in Starter Monthly',
      'Unlimited JD-tailored resume versions',
      'Priority job alerts & application tracker',
      'AI mentor messages & mock interviews',
    ],
  },
  {
    id: 'annual-pass',
    name: 'Career Annual',
    priceInr: 1299,
    periodLabel: 'year',
    tagline: 'Full-year access from internships to FTE',
    bestValue: false,
    features: [
      'Unlimited resumes for 12 months',
      'All partner job drives & referrals',
      'Unlimited coding & HR mock rounds',
      'Dedicated placement readiness roadmap',
    ],
  },
];

export const RAZORPAY_CONFIG = {
  // Replace with import.meta.env.VITE_RAZORPAY_KEY_ID when live
  keyId: 'rzp_test_placeholder',
  currency: 'INR',
  brandName: 'JobReady by SkillFlow',
  mode: 'mock', // 'mock' | 'razorpay'
};

/**
 * Initiates subscription checkout.
 * Swap `RAZORPAY_CONFIG.mode` to 'razorpay' and plug in backend order + verify routes when live.
 */
export async function checkoutSubscription({ plan, customer }) {
  if (!plan) throw new Error('Please choose a subscription plan.');

  if (RAZORPAY_CONFIG.mode === 'razorpay' && typeof window !== 'undefined' && window.Razorpay) {
    // Future live Razorpay integration path:
    // 1. const order = await fetch('/api/payments/razorpay/order', { method: 'POST', body: JSON.stringify({ planId: plan.id }) }).then(r => r.json());
    // 2. Open window.Razorpay({ key: RAZORPAY_CONFIG.keyId, amount: order.amount, order_id: order.id, ... })
    // 3. Verify signature via POST /api/payments/razorpay/verify
    throw new Error('Live Razorpay endpoint is not enabled yet.');
  }

  // Mock checkout delay to simulate payment confirmation
  await new Promise((resolve) => setTimeout(resolve, 650));

  return {
    success: true,
    paymentId: `mock_pay_${Date.now()}`,
    orderId: `mock_order_${Date.now()}`,
    planId: plan.id,
    planName: plan.name,
    amountInr: plan.priceInr,
    customerEmail: customer?.email || '',
    subscribedAt: new Date().toISOString(),
  };
}
