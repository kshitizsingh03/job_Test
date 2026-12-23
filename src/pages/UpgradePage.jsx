import React, { useEffect, useState } from 'react';
import {
  Check,
  Crown,
  Sparkles,
  FileText,
  Briefcase,
  ShieldCheck,
  Loader2,
  X,
  TrendingUp,
  BookOpen,
  Bot,
  CalendarCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { apiFetch } from '../services/apiClient.js';
import { SUBSCRIPTION_PLANS, checkoutSubscription } from '../services/paymentService.js';

const COMPARISON_ROWS = [
  {
    feature: 'Monthly AI Resume Making',
    free: '2 total',
    p150: '5 / month',
    p300: '10 / month',
    p400: 'Unlimited',
  },
  {
    feature: 'ATS Score Detection & Breakdown',
    free: 'Basic',
    p150: true,
    p300: true,
    p400: true,
  },
  {
    feature: 'How to Make a Resume Guide',
    free: 'Basic',
    p150: true,
    p300: true,
    p400: true,
  },
  {
    feature: 'Weak Points for Your Dream Role',
    free: 'Preview',
    p150: true,
    p300: true,
    p400: true,
  },
  {
    feature: 'Practice Drills for Your Weak Points',
    free: false,
    p150: false,
    p300: true,
    p400: true,
  },
  {
    feature: 'Weekly Progress Report',
    free: false,
    p150: false,
    p300: true,
    p400: 'Test-Integrated',
  },
  {
    feature: 'New Industry Demands & Regular Job Role Updates',
    free: false,
    p150: false,
    p300: true,
    p400: true,
  },
  {
    feature: 'Weekly Study Guide ("What You Want to Study")',
    free: false,
    p150: false,
    p300: false,
    p400: true,
  },
  {
    feature: 'Jobs & Internships Applications / Month',
    free: '2 / month',
    p150: '5 / month',
    p300: '10 / month',
    p400: '25 / month',
  },
  {
    feature: 'Suggest Best Program for You',
    free: false,
    p150: false,
    p300: false,
    p400: true,
  },
  {
    feature: '1-on-1 AI Assistant (Real Job-Ready Coaching)',
    free: false,
    p150: false,
    p300: false,
    p400: true,
  },
  {
    feature: 'AI Mock Interviews (Practice Arena — Tech, HR & Resume)',
    free: false,
    p150: false,
    p300: false,
    p400: '25 / month',
  },
];

function CellValue({ val }) {
  if (val === true) {
    return <Check className="w-4 h-4 text-[#057642] mx-auto" />;
  }
  if (val === false) {
    return <X className="w-4 h-4 text-[#CBD5E1] dark:text-[#475569] mx-auto" />;
  }
  return (
    <span className="text-xs font-semibold text-[#191919] dark:text-[#E9ECEF]">{val}</span>
  );
}

export default function UpgradePage() {
  const {
    student,
    subscription,
    planId,
    resumeQuota,
    jobApplyQuota,
    isSubscribed,
    freeResumesLeft,
    activateSubscription,
  } = useApp();

  const [orders, setOrders] = useState([]);
  const [busyPlanId, setBusyPlanId] = useState(null);
  const [error, setError] = useState('');

  const loadSubscriptionHistory = async () => {
    try {
      const data = await apiFetch('/api/student/subscription');
      setOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch {
      // non-blocking
    }
  };

  useEffect(() => {
    loadSubscriptionHistory();
  }, [planId]);

  const handleUpgrade = async (plan) => {
    setError('');
    setBusyPlanId(plan.id);
    try {
      const receipt = await checkoutSubscription({
        plan,
        customer: { name: student.name, email: student.email, phone: student.phone },
      });
      await activateSubscription(receipt);
      await loadSubscriptionHistory();
    } catch (err) {
      setError(err?.message || 'Could not activate plan. Please try again.');
    } finally {
      setBusyPlanId(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-6 py-6 space-y-6">
      {/* Hero / Current Plan Status */}
      <section className="bg-gradient-to-br from-[#0F172A] via-[#0B2948] to-[#0A66C2] text-white rounded-[14px] p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-semibold">
              <Crown className="w-3.5 h-3.5 text-amber-300" />
              <span>Upgrade Your Placement Plan</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              Choose the plan built for your Dream Role
            </h1>
            <p className="text-xs sm:text-sm text-white/80 max-w-2xl">
              Start at ₹150/month for 10 ATS resumes &amp; weak-point detection, step up to ₹300/month for weak-point practice &amp; weekly reports, or unlock everything at ₹400/month.
            </p>
          </div>

          <div className="bg-white/10 border border-white/15 rounded-[10px] px-4 py-3 text-xs space-y-1.5 min-w-[220px]">
            <div className="text-white/70 text-[11px]">Current Active Plan</div>
            <div className="text-sm font-bold flex items-center gap-2">
              <span>{subscription?.planName || 'Free Starter'}</span>
              {subscription?.priceInr > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 text-[10px]">
                  ₹{subscription.priceInr}/mo
                </span>
              )}
            </div>
            <div className="text-[11px] text-white/80 flex items-center gap-1.5 pt-0.5">
              <FileText className="w-3.5 h-3.5 text-sky-300" />
              <span>
                Resumes:{' '}
                {isSubscribed
                  ? 'Unlimited'
                  : `${freeResumesLeft}/${resumeQuota?.limit ?? 2} left`}
              </span>
            </div>
            <div className="text-[11px] text-white/80 flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5 text-emerald-300" />
              <span>
                Jobs &amp; Internships: {jobApplyQuota?.remaining ?? 2}/
                {jobApplyQuota?.limit ?? 2} left this month
              </span>
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div className="p-3 rounded-[10px] bg-[#B24020]/10 border border-[#B24020]/30 text-xs text-[#B24020]">
          {error}
        </div>
      )}

      {/* 3 Plan Cards: ₹150 / ₹300 / ₹400 */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {SUBSCRIPTION_PLANS.map((plan) => {
          const isCurrent = plan.id === planId;
          const isBusy = busyPlanId === plan.id;
          return (
            <div
              key={plan.id}
              className={`relative bg-white dark:bg-[#1B1F23] rounded-[14px] border p-5 flex flex-col justify-between transition-all ${
                plan.bestValue
                  ? 'border-[#0A66C2] ring-2 ring-[#0A66C2]/15 shadow-md'
                  : 'border-[#E2E8F0] dark:border-[#2D3238]'
              }`}
            >
              {plan.bestValue ? (
                <span className="absolute -top-3 right-4 px-3 py-0.5 rounded-full bg-[#057642] text-white text-[10px] font-bold uppercase tracking-wider shadow-xs">
                  Best Value • Complete JobReady
                </span>
              ) : plan.badge === 'Popular' ? (
                <span className="absolute -top-3 right-4 px-3 py-0.5 rounded-full bg-[#0A66C2] text-white text-[10px] font-bold uppercase tracking-wider shadow-xs">
                  Most Popular
                </span>
              ) : null}

              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-[#191919] dark:text-[#E9ECEF]">
                      {plan.name}
                    </h2>
                    {isCurrent && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#057642]/12 text-[#057642] text-[10px] font-bold">
                        Current Plan
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex items-baseline gap-1">
                    <span className="text-3xl font-extrabold text-[#191919] dark:text-[#E9ECEF]">
                      ₹{plan.priceInr}
                    </span>
                    <span className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                      / {plan.periodLabel}
                    </span>
                  </div>
                  <p className="text-xs text-[#65676B] dark:text-[#9AA0A6] mt-1.5">
                    {plan.tagline}
                  </p>
                </div>

                {/* Key Highlight Pills */}
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2 rounded-[8px] bg-[#F8FAFC] dark:bg-[#16191D] border border-[#E2E8F0] dark:border-[#2D3238]">
                    <div className="text-[#65676B] dark:text-[#9AA0A6] text-[10px]">Resumes</div>
                    <div className="font-bold text-[#191919] dark:text-[#E9ECEF]">
                      {plan.resumeMonthlyLimit === null
                        ? 'Unlimited'
                        : `${plan.resumeMonthlyLimit} / month`}
                    </div>
                  </div>
                  <div className="p-2 rounded-[8px] bg-[#F8FAFC] dark:bg-[#16191D] border border-[#E2E8F0] dark:border-[#2D3238]">
                    <div className="text-[#65676B] dark:text-[#9AA0A6] text-[10px]">
                      Jobs &amp; Internships
                    </div>
                    <div className="font-bold text-[#191919] dark:text-[#E9ECEF]">
                      {plan.jobApplyMonthlyLimit} / month
                    </div>
                  </div>
                </div>

                <ul className="space-y-2 pt-2 border-t border-[#E2E8F0] dark:border-[#2D3238]">
                  {plan.features.map((feat) => (
                    <li
                      key={feat}
                      className="flex items-start gap-2 text-xs text-[#191919] dark:text-[#E9ECEF]"
                    >
                      <Check className="w-4 h-4 text-[#057642] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-5 mt-5 border-t border-[#E2E8F0] dark:border-[#2D3238]">
                <button
                  type="button"
                  disabled={Boolean(busyPlanId)}
                  onClick={() => handleUpgrade(plan)}
                  className={`w-full py-2.5 px-4 rounded-[10px] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    plan.bestValue
                      ? 'bg-[#0A66C2] hover:bg-[#004182] text-white'
                      : isCurrent
                        ? 'bg-[#057642]/10 text-[#057642] border border-[#057642]/30 hover:bg-[#057642]/15'
                        : 'bg-[#191919] hover:bg-[#333] dark:bg-[#E9ECEF] dark:text-[#191919] text-white'
                  } disabled:opacity-60`}
                >
                  {isBusy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Activating...</span>
                    </>
                  ) : isCurrent ? (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>Active • Renew ₹{plan.priceInr}/mo</span>
                    </>
                  ) : (
                    <>
                      <Crown className="w-4 h-4" />
                      <span>Upgrade to ₹{plan.priceInr}/month</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </section>

      {/* Feature Highlights Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] p-4 space-y-1.5">
          <FileText className="w-5 h-5 text-[#0A66C2]" />
          <div className="text-xs font-bold">ATS Detection &amp; Resume Guide</div>
          <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
            Every paid tier includes ATS score diagnostics, step-by-step resume making tips, and dream-role weak point checks.
          </p>
        </div>
        <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] p-4 space-y-1.5">
          <TrendingUp className="w-5 h-5 text-[#057642]" />
          <div className="text-xs font-bold">Weak-Point Practice &amp; Trends</div>
          <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
            ₹300+ unlocks targeted weak-point drills, weekly progress reports, and live industry demand updates.
          </p>
        </div>
        <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] p-4 space-y-1.5">
          <BookOpen className="w-5 h-5 text-amber-600" />
          <div className="text-xs font-bold">Test Study Guide &amp; Best Program</div>
          <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
            ₹400 turns your test scores and desired study topic into a custom 7-day study roadmap + best program fit.
          </p>
        </div>
        <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] p-4 space-y-1.5">
          <Bot className="w-5 h-5 text-indigo-600" />
          <div className="text-xs font-bold">AI Assistant &amp; 25 Applications</div>
          <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
            ₹400 unlocks your 1-on-1 AI Job-Ready Assistant and up to 25 job &amp; internship applications/month.
          </p>
        </div>
      </section>

      {/* Complete Feature Comparison Table */}
      <section className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#2D3238] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#0A66C2]" />
              <span>Plan Comparison</span>
            </h2>
            <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
              Clear breakdown across Free, ₹150/mo, ₹300/mo, and ₹400/mo plans
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] text-[11px] font-bold text-[#65676B] dark:text-[#9AA0A6]">
                <th className="py-3 px-4">Feature</th>
                <th className="py-3 px-3 text-center">Free</th>
                <th className="py-3 px-3 text-center">Resume Starter (₹150/mo)</th>
                <th className="py-3 px-3 text-center">Career Builder (₹300/mo)</th>
                <th className="py-3 px-3 text-center text-[#0A66C2]">JobReady Pro (₹400/mo)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#2D3238] text-xs">
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.feature} className="hover:bg-[#F8FAFC]/60 dark:hover:bg-[#252A30]/40">
                  <td className="py-2.5 px-4 font-medium text-[#191919] dark:text-[#E9ECEF]">
                    {row.feature}
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <CellValue val={row.free} />
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <CellValue val={row.p150} />
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <CellValue val={row.p300} />
                  </td>
                  <td className="py-2.5 px-3 text-center bg-[#0A66C2]/[0.03]">
                    <CellValue val={row.p400} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Subscription History */}
      {orders.length > 0 && (
        <section className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] p-5 space-y-3">
          <h2 className="text-sm font-bold flex items-center gap-1.5">
            <CalendarCheck className="w-4 h-4 text-[#057642]" />
            <span>Your Upgrade History</span>
          </h2>
          <div className="divide-y divide-[#E2E8F0] dark:divide-[#2D3238] text-xs">
            {orders.map((ord) => (
              <div key={ord.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold">{ord.planName}</span>
                  <span className="text-[#65676B] dark:text-[#9AA0A6] ml-2">
                    ₹{ord.amountInr}/mo
                  </span>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                  <span className="px-2 py-0.5 rounded-full bg-[#057642]/10 text-[#057642] font-semibold uppercase">
                    {ord.status}
                  </span>
                  <span>{new Date(ord.paidAt || ord.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
