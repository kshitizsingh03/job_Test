import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Check,
  Crown,
  FileCheck2,
  Briefcase,
  Sparkles,
  Code2,
  ShieldCheck,
  Loader2,
  ArrowUpRight,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { SUBSCRIPTION_PLANS, checkoutSubscription } from '../../services/paymentService.js';
import { useApp } from '../../context/AppContext.jsx';

const REASON_COPY = {
  resume_limit: {
    title: 'Upgrade your plan for more ATS resumes',
    subtitle:
      'Pick ₹150/mo for 5 resumes, ₹300/mo for 10 resumes + weak-point practice, or ₹400/mo for unlimited resumes, AI Mock Interviews & 25 job applications.',
  },
  jobs_locked: {
    title: 'Unlock up to 25 Job & Internship Applications',
    subtitle:
      'Upgrade to JobReady Pro (₹400/mo) for 25 monthly applications, AI Mock Interviews, test-based study guide, and 1-on-1 AI Assistant.',
  },
  weak_point_practice: {
    title: 'Unlock Targeted Practice for Your Weak Points',
    subtitle:
      'Upgrade to ₹300/mo Career Builder or ₹400/mo JobReady Pro to drill weak topics and get weekly progress reports.',
  },
  mock_interview: {
    title: 'Unlock AI Mock Interviews in Practice Arena',
    subtitle:
      'Upgrade to JobReady Pro (₹400/mo) for interactive Technical, HR, Resume Deep-Dive & JD-targeted AI mock interviews with instant scoring.',
  },
  weekly_report: {
    title: 'Unlock Weekly Progress Reports & Role Updates',
    subtitle:
      'Get weekly reports, new industry demands, and regular job role updates starting at ₹300/month.',
  },
  study_guide: {
    title: 'Unlock Test-Based Weekly Study Guide & Best Program Picks',
    subtitle:
      'Get a custom study guide from your test results, AI Mock Interviews, best program suggestions, and AI mentoring at ₹400/month.',
  },
  ai_assistant: {
    title: 'Unlock Your 1-on-1 AI Job-Ready Assistant',
    subtitle:
      'Upgrade to JobReady Pro (₹400/mo) for unlimited AI career coaching, AI Mock Interviews, and resume-grounded prep.',
  },
  upgrade: {
    title: 'Upgrade Your JobReady Plan',
    subtitle:
      'Choose the monthly plan that fits your placement preparation — ₹150, ₹300, or ₹400/month.',
  },
};

export default function PaywallModal({ open, reason = 'upgrade', defaultPlanId = 'pro_400', onClose }) {
  const { student, planId, activateSubscription } = useApp();
  const navigate = useNavigate();
  const [selectedPlanId, setSelectedPlanId] = useState(defaultPlanId || 'pro_400');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (open && defaultPlanId) {
      setSelectedPlanId(defaultPlanId);
      setError('');
    }
  }, [open, defaultPlanId]);

  const selectedPlan =
    SUBSCRIPTION_PLANS.find((p) => p.id === selectedPlanId) || SUBSCRIPTION_PLANS[2];
  const copy = REASON_COPY[reason] || REASON_COPY.upgrade;
  const isAlreadyOnSelected = planId === selectedPlan.id;

  const handleSubscribe = async () => {
    setError('');
    setSubmitting(true);
    try {
      const receipt = await checkoutSubscription({
        plan: selectedPlan,
        customer: { name: student.name, email: student.email, phone: student.phone },
      });
      await activateSubscription(receipt);
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Upgrade could not be completed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Upgrade JobReady Plan"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[4px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 420, damping: 32 }
            }
            className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[14px] max-w-4xl w-full overflow-hidden my-auto shadow-2xl"
          >
        {/* Top Banner */}
        <div className="relative px-5 sm:px-7 py-5 bg-[#0F172A] text-white border-b border-white/10">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade dialog"
            className="absolute top-4 right-4 p-1.5 rounded-full bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#0A66C2]/30 border border-[#0A66C2]/50 text-[11px] font-semibold mb-2">
            <Crown className="w-3.5 h-3.5 text-amber-300" />
            <span>JobReady Monthly Plans</span>
          </div>

          <h2 className="text-lg sm:text-xl font-bold tracking-tight pr-8">{copy.title}</h2>
          <p className="text-xs sm:text-sm text-white/75 mt-1 max-w-2xl">{copy.subtitle}</p>

          {/* Included Highlights */}
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-medium">
            <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-[6px] px-2.5 py-1.5">
              <FileCheck2 className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span>10 / 30 / Unlimited Resumes</span>
            </div>
            <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-[6px] px-2.5 py-1.5">
              <Code2 className="w-3.5 h-3.5 text-amber-200 shrink-0" />
              <span>Weak-Point Practice</span>
            </div>
            <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-[6px] px-2.5 py-1.5">
              <Briefcase className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span>25 Jobs &amp; Internships</span>
            </div>
            <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-[6px] px-2.5 py-1.5">
              <Sparkles className="w-3.5 h-3.5 text-sky-200 shrink-0" />
              <span>AI Job-Ready Assistant</span>
            </div>
          </div>
        </div>

        {/* Plans Grid */}
        <div className="p-5 sm:p-7 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {SUBSCRIPTION_PLANS.map((plan) => {
              const selected = plan.id === selectedPlanId;
              const isCurrent = plan.id === planId;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedPlanId(plan.id)}
                  className={`relative text-left p-4 rounded-[10px] border transition-all flex flex-col justify-between cursor-pointer ${
                    selected
                      ? 'border-[#0A66C2] ring-2 ring-[#0A66C2]/20 bg-[#0A66C2]/[0.03] dark:bg-[#378FE9]/[0.07]'
                      : 'border-[#E0DFDC] dark:border-[#2D3238] hover:border-[#65676B]'
                  }`}
                >
                  {plan.bestValue ? (
                    <span className="absolute -top-2.5 right-3 px-2.5 py-0.5 rounded-full bg-[#057642] text-white text-[10px] font-bold uppercase tracking-wide">
                      Best value
                    </span>
                  ) : plan.badge === 'Popular' ? (
                    <span className="absolute -top-2.5 right-3 px-2.5 py-0.5 rounded-full bg-[#0A66C2] text-white text-[10px] font-bold uppercase tracking-wide">
                      Popular
                    </span>
                  ) : null}

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#191919] dark:text-[#E9ECEF]">
                        {plan.name}
                      </span>
                      {isCurrent && (
                        <span className="px-2 py-0.5 rounded-full bg-[#057642]/15 text-[#057642] text-[10px] font-bold">
                          Current
                        </span>
                      )}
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
                      {isCurrent ? 'Active plan' : selected ? 'Selected plan' : 'Select plan'}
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
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#057642] shrink-0" />
                <span>30-day instant plan activation • Cancel anytime</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  navigate('/upgrade');
                }}
                className="text-[#0A66C2] dark:text-[#378FE9] font-semibold inline-flex items-center gap-0.5 hover:underline cursor-pointer"
              >
                <span>Compare all features</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>
            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2 rounded-full border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-medium hover:border-[#191919] cursor-pointer"
              >
                Maybe later
              </button>
              <button
                type="button"
                onClick={handleSubscribe}
                disabled={submitting}
                className="px-5 py-2 rounded-full bg-[#0A66C2] hover:bg-[#004182] disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Activating...
                  </>
                ) : (
                  <>
                    <Crown className="w-3.5 h-3.5" />
                    {isAlreadyOnSelected
                      ? `Renew ${selectedPlan.name} • ₹${selectedPlan.priceInr}/mo`
                      : `Upgrade to ₹${selectedPlan.priceInr}/mo`}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
