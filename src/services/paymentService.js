import { apiFetch } from './apiClient.js';

/**
 * Subscription & Payment Service
 * Aligned with server/lib/plans.js (INR 150 / 300 / 400 per month).
 */

export const SUBSCRIPTION_PLANS = [
  {
    id: 'starter_150',
    name: 'Resume Starter',
    priceInr: 150,
    periodLabel: 'month',
    tagline: 'Build your resume with ATS feedback & dream-role weak points',
    badge: 'Starter',
    bestValue: false,
    resumeMonthlyLimit: 5,
    jobApplyMonthlyLimit: 5,
    mockInterviewMonthlyLimit: 0,
    features: [
      'Create up to 5 resumes per month with AI optimization',
      'Get an ATS score estimate & tips to improve it',
      'See weak points for your target role',
      'Learn how to write a stronger resume',
    ],
  },
  {
    id: 'growth_300',
    name: 'Career Builder',
    priceInr: 300,
    periodLabel: 'month',
    tagline: 'Practice weak points, weekly progress report & role updates',
    badge: 'Popular',
    bestValue: false,
    resumeMonthlyLimit: 10,
    jobApplyMonthlyLimit: 10,
    mockInterviewMonthlyLimit: 0,
    features: [
      'Create up to 10 resumes per month with AI optimization',
      'Practice the skills you need to improve',
      'Get a weekly progress report & 4-week tracker',
      'Access the JobReady platform',
      'Get updates on in-demand skills and job roles',
    ],
  },
  {
    id: 'pro_400',
    name: 'JobReady Pro',
    priceInr: 400,
    periodLabel: 'month',
    tagline: 'Unlimited resumes, study guide, 25 jobs, AI Assistant & AI Mock Interviews',
    badge: 'Best Value',
    bestValue: true,
    resumeMonthlyLimit: null,
    jobApplyMonthlyLimit: 25,
    mockInterviewMonthlyLimit: 25,
    features: [
      'Create unlimited resumes & JD-tailored versions',
      'AI Mock Interviews inside Practice Arena (Tech, HR & Resume)',
      'Get weekly reports based on your test results + study guide',
      'Apply to up to 25 jobs & internships per month',
      'Get program recommendations suited to your goals',
      'Use an AI assistant to prepare for your target role',
      'Get updates on in-demand skills and job roles',
    ],
  },
];

export const RAZORPAY_CONFIG = {
  currency: 'INR',
  brandName: 'JobReady by SkillFlow',
};

function loadRazorpayCheckoutScript() {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

/**
 * Initiates subscription checkout:
 * - If server returns mode === 'razorpay' (RAZORPAY_KEY_ID & SECRET configured), opens live Razorpay Checkout
 *   and verifies HMAC signature via POST /api/student/subscription/verify.
 * - Otherwise activates directly in demo/instant mode via server.
 */
export async function checkoutSubscription({ plan, customer }) {
  if (!plan?.id) throw new Error('Please choose a subscription plan.');

  const data = await apiFetch('/api/student/subscription/checkout', {
    method: 'POST',
    body: JSON.stringify({ planId: plan.id }),
  });

  if (data.mode === 'razorpay' && data.order) {
    const loaded = await loadRazorpayCheckoutScript();
    if (!loaded || !window.Razorpay) {
      throw new Error('Could not load Razorpay Checkout. Please check your internet connection.');
    }

    const order = data.order;
    const verificationResult = await new Promise((resolve, reject) => {
      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency || 'INR',
        name: RAZORPAY_CONFIG.brandName,
        description: order.description || `${plan.name} (₹${plan.priceInr}/month)`,
        order_id: order.razorpayOrderId,
        prefill: {
          name: customer?.name || order.customer?.name || '',
          email: customer?.email || order.customer?.email || '',
          contact: customer?.phone || '',
        },
        theme: { color: '#0A66C2' },
        handler: async (response) => {
          try {
            const verified = await apiFetch('/api/student/subscription/verify', {
              method: 'POST',
              body: JSON.stringify({
                subscriptionOrderId: order.subscriptionOrderId,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
            resolve(verified);
          } catch (err) {
            reject(err);
          }
        },
        modal: {
          ondismiss: () => reject(new Error('Payment cancelled.')),
        },
      });
      rzp.on('payment.failed', (resp) => {
        reject(new Error(resp?.error?.description || 'Payment failed. Please try again.'));
      });
      rzp.open();
    });

    return {
      success: true,
      ...verificationResult.receipt,
      subscription: verificationResult.subscription,
    };
  }

  return {
    success: true,
    ...data.receipt,
    subscription: data.subscription,
  };
}
