import { apiFetch } from './apiClient.js';

/**
 * Subscription & Payment Service
 * Aligned with server/lib/plans.js (INR 150 / 300 / 400 per month).
 */

export { PAID_PLAN_LIST as SUBSCRIPTION_PLANS } from '../../data/plans.js';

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
 * - No paid plan is activated without a verified payment.
 */
export async function checkoutSubscription({ plan, customer, topup }) {
  const route=topup!=null?'/api/admin/billing':'/api/student/subscription';
  if (topup==null&&!plan?.id) throw new Error('Please choose a subscription plan.');

  const data = await apiFetch(route+'/checkout', {
    method: 'POST',
    body: JSON.stringify(topup!=null?{amount:topup}:{planId:plan.id,expectedPrice:plan.priceInr}),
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
        name: order.brand||RAZORPAY_CONFIG.brandName,
        description: order.description || `${plan.name} (₹${plan.priceInr}/month)`,
        order_id: order.razorpayOrderId,
        prefill: {
          name: customer?.name || order.customer?.name || '',
          email: customer?.email || order.customer?.email || '',
          contact: customer?.phone || '',
        },
        theme: { color: '#174e42' },
        handler: async (response) => {
          try {
            const verified = await apiFetch(route+'/verify', {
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

  throw new Error('Checkout is unavailable. Please contact your placement team.');
}
