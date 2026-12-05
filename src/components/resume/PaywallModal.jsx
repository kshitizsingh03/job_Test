import React, { useState } from 'react';
import {
  X,
  Check,
  Crown,
  FileCheck2,
  Briefcase,
  MessageSquare,
  Code2,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import { SUBSCRIPTION_PLANS, checkoutSubscription } from '../../services/paymentService.js';
import { useApp } from '../../context/AppContext.jsx';

export default function PaywallModal({ open, reason = 'resume_limit', onClose }) {
  const { student, activateSubscription } = useApp();
  const [selectedPlanId, setSelectedPlanId] = useState(
    SUBSCRIPTION_PLANS.find((p) => p.bestValue)?.id || SUBSCRIPTION_PLANS[1].id
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const selectedPlan =
    SUBSCRIPTION_PLANS.find((p) => p.id === selectedPlanId) || SUBSCRIPTION_PLANS[1];

  const handleSubscribe = async () => {
    setError('');
    setSubmitting(true);
    try {
      const receipt = await checkoutSubscription({
        plan: selectedPlan,
        customer: { name: student.name, email: student.email, phone: student.phone },
      });
      activateSubscription(receipt);
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Payment could not be completed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Upgrade to JobReady Premium"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] max-w-3xl w-full overflow-hidden my-auto shadow-2xl animate-modal-in">
        {/* Top Banner */}
        <div className="relative px-5 sm:px-7 py-5 bg-[#0F172A] text-white border-b border-white/10">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close paywall"
            className="absolute top-4 right-4 p-1.5 rounded-full bg-white/10 hover:bg-white/20 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#0A66C2]/30 border border-[#0A66C2]/50 text-[11px] font-semibold mb-2">
            <Crown className="w-3.5 h-3.5 text-amber-300" />
            <span>JobReady Pro</span>
          </div>

          <h2 className="text-lg sm:text-xl font-bold tracking-tight pr-8">
            {reason === 'jobs_locked'
              ? 'Unlock Placement Drives & Direct Applications'
              : 'You have used your free resume generations'}
          </h2>
          <p className="text-xs sm:text-sm text-white/75 mt-1 max-w-xl">
            Upgrade to generate unlimited ATS-tailored resumes for every drive, track applications, and access full mock practice sets.
          </p>

          {/* Included Highlights */}
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-medium">
            <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-[6px] px-2.5 py-1.5">
              <FileCheck2 className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span>Unlimited Resumes</span>
            </div>
            <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-[6px] px-2.5 py-1.5">
              <Briefcase className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span>Placement Drives</span>
            </div>
            <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-[6px] px-2.5 py-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-sky-200 shrink-0" />
              <span>Mentor Support</span>
            </div>
            <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-[6px] px-2.5 py-1.5">
              <Code2 className="w-3.5 h-3.5 text-amber-200 shrink-0" />
              <span>Practice Arena</span>
            </div>
          </div>
        </div>

        {/* Plans Grid */}
        <div className="p-5 sm:p-7 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {SUBSCRIPTION_PLANS.map((plan) => {
              const selected = plan.id === selectedPlanId;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedPlanId(plan.id)}
                  className={`relative text-left p-4 rounded-[10px] border transition-all flex flex-col justify-between ${
                    selected
                      ? 'border-[#0A66C2] ring-2 ring-[#0A66C2]/20 bg-[#0A66C2]/[0.03] dark:bg-[#378FE9]/[0.07]'
                      : 'border-[#E0DFDC] dark:border-[#2D3238] hover:border-[#65676B]'
                  }`}
                >
                  {plan.bestValue && (
                    <span className="absolute -top-2.5 right-3 px-2.5 py-0.5 rounded-full bg-[#057642] text-white text-[10px] font-bold uppercase tracking-wide">
                      Best value
                    </span>
                  )}

                  <div>
                    <div className="text-xs font-semibold text-[#191919] dark:text-[#E9ECEF]">
                      {plan.name}
                    </div>
                    <div className="mt-2 flex items-baseline gap-1">
                      <span className="text-2xl font-bold text-[#191919] dark:text-[#E9ECEF]">
                        ₹{plan.priceInr}
                      </span>
                      <span className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                        / {plan.periodLabel}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6] mt-1">
                      {plan.tagline}
                    </p>

                    <ul className="mt-3 pt-3 border-t border-[#E0DFDC] dark:border-[#2D3238] space-y-1.5">
                      {plan.features.map((feat) => (
                        <li
                          key={feat}
                          className="flex items-start gap-1.5 text-[11px] text-[#191919] dark:text-[#E9ECEF]"
                        >
                          <Check className="w-3.5 h-3.5 text-[#057642] shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-4 pt-2 flex items-center justify-between text-[11px] font-semibold">
                    <span
                      className={
                        selected ? 'text-[#0A66C2] dark:text-[#378FE9]' : 'text-[#65676B]'
                      }
                    >
                      {selected ? 'Selected plan' : 'Select plan'}
                    </span>
                    <span
                      className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                        selected
                          ? 'border-[#0A66C2] bg-[#0A66C2] text-white'
                          : 'border-[#D0CFCB] dark:border-[#3D434A]'
                      }`}
                    >
                      {selected && <Check className="w-2.5 h-2.5" />}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {error && (
            <div className="p-3 rounded-[8px] bg-[#B24020]/10 border border-[#B24020]/30 text-xs text-[#B24020]">
              {error}
            </div>
          )}

          {/* Action Footer */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#E0DFDC] dark:border-[#2D3238]">
            <div className="flex items-center gap-2 text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
              <ShieldCheck className="w-4 h-4 text-[#057642] shrink-0" />
              <span>Demo checkout (Razorpay-ready). Instant unlock for this browser session.</span>
            </div>
            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2 rounded-full border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-medium hover:border-[#191919]"
              >
                Maybe later
              </button>
              <button
                type="button"
                onClick={handleSubscribe}
                disabled={submitting}
                className="px-5 py-2 rounded-full bg-[#0A66C2] hover:bg-[#004182] disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <Crown className="w-3.5 h-3.5" />
                    Subscribe • ₹{selectedPlan.priceInr}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
