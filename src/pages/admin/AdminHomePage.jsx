import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  FileText,
  Award,
  Briefcase,
  Activity,
  Loader2,
  AlertCircle,
  Sparkles,
  BookOpen,
  Contact,
  Mail,
  Bot,
  X,
  CheckCircle2,
  Cpu,
} from 'lucide-react';
import { apiFetch } from '../../services/apiClient.js';
import { useApp } from '../../context/AppContext.jsx';

const PREMIUM_SERVICES = [
  {
    name: 'AI LMS Portal',
    icon: BookOpen,
    value: 'Cohort courses, coding labs, and AI assignment feedback in one workspace.',
    benefits: [
      'Automated module tracking & readiness syncing per student',
      'AI doubt tutor grounded in your placement curriculum',
      'Built-in coding assessments and completion certificates',
    ],
  },
  {
    name: 'CRM',
    icon: Contact,
    value: 'Track inquiries, counselor follow-ups, and seat conversions end-to-end.',
    benefits: [
      'Lead pipeline from inquiry to paid program onboarding',
      'Counselor follow-up reminders and structured notes',
      'Slot-wise conversion and fee collection reporting',
    ],
  },
  {
    name: 'AI Email Blast',
    icon: Mail,
    value: 'Personalized hiring alerts and placement campaigns tailored by AI.',
    benefits: [
      'Role-targeted outreach matched to student readiness',
      'Automated interview reminders and follow-up drips',
      'Delivery, open, and engagement metrics per drive',
    ],
  },
  {
    name: 'AI Chatbot',
    icon: Bot,
    value: '24/7 embedded counselor assistant for curriculum and onboarding FAQs.',
    benefits: [
      'Instant answers for student fees, schedules, and placement prep',
      'Captures prospective leads straight into your CRM pipeline',
      'Seamless handoff to human counselors for edge cases',
    ],
  },
];

export default function AdminHomePage() {
  const { authUser } = useApp();
  const isSuperAdmin = authUser?.role === 'super_admin';

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedService, setSelectedService] = useState(null);
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestedMap, setRequestedMap] = useState({});
  const [requestErr, setRequestErr] = useState('');

  const [interestRequests, setInterestRequests] = useState([]);
  const [aiUsage, setAiUsage] = useState(null);

  const loadSuperAdminPanels = async () => {
    if (!isSuperAdmin) return;
    try {
      const [intRes, usageRes] = await Promise.all([
        apiFetch('/api/admin/services/interest').catch(() => null),
        apiFetch('/api/admin/ai-usage').catch(() => null),
      ]);
      if (intRes?.requests) setInterestRequests(intRes.requests);
      if (usageRes?.ok) setAiUsage(usageRes);
    } catch {
      // Optional panels fail softly
    }
  };

  useEffect(() => {
    apiFetch('/api/admin/dashboard')
      .then((res) => setData(res))
      .catch((err) => setError(err?.message || 'Failed to load admin overview.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadSuperAdminPanels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuperAdmin]);

  const handleRequestAccess = async (serviceName) => {
    setRequestBusy(true);
    setRequestErr('');
    try {
      await apiFetch('/api/admin/services/interest', {
        method: 'POST',
        body: JSON.stringify({ serviceName }),
      });
      setRequestedMap((prev) => ({ ...prev, [serviceName]: true }));
      if (isSuperAdmin) await loadSuperAdminPanels();
    } catch (err) {
      setRequestErr(err?.message || 'Could not record access request.');
    } finally {
      setRequestBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="p-10 flex items-center justify-center text-xs text-[#65676B]">
        <Loader2 className="w-4 h-4 animate-spin mr-2" />
        Loading overview...
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 rounded-[8px] bg-[#B24020]/10 border border-[#B24020]/30 text-xs text-[#B24020] flex items-center gap-2">
        <AlertCircle className="w-4 h-4" />
        <span>{error}</span>
      </div>
    );
  }

  const s = data?.stats || {};
  const cards = [
    { label: 'Total Students', value: s.totalStudents ?? 0, icon: Users },
    { label: 'Active (7d)', value: s.activeStudents ?? 0, icon: Activity },
    { label: 'Inactive (>7d)', value: s.inactiveStudents ?? 0, icon: Activity },
    { label: 'Resumes Built', value: s.resumesBuilt ?? 0, icon: FileText },
    { label: 'Avg ATS Score', value: `${s.avgAts ?? 0}/100`, icon: Award },
    { label: 'Tests Taken', value: s.testsTaken ?? 0, icon: Award },
    { label: 'Applications', value: s.applicationsCount ?? 0, icon: Briefcase },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold">Admin Dashboard</h1>
        <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
          Real-time student readiness, resumes, ATS averages, and job applications
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {cards.map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-3.5 space-y-1"
          >
            <div className="flex items-center justify-between text-[#65676B] dark:text-[#9AA0A6]">
              <span className="text-[11px] font-medium">{label}</span>
              <Icon className="w-3.5 h-3.5 text-[#0A66C2]" />
            </div>
            <div className="text-xl font-bold">{value}</div>
          </div>
        ))}
      </div>

      <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#2D3238] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">Student Tracker</h2>
            <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
              {data?.hasRealStudents
                ? 'Live progress across registered students'
                : 'Showing sample rows until students sign in and build resumes'}
            </p>
          </div>
          <Link to="/admin/students" className="text-xs text-[#0A66C2] font-semibold hover:underline">
            View all students
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F8FAFC] dark:bg-[#16191D] text-[#65676B] dark:text-[#9AA0A6] border-b border-[#E2E8F0] dark:border-[#2D3238]">
              <tr>
                <th className="px-4 py-2.5">Student</th>
                <th className="px-4 py-2.5">Batch</th>
                <th className="px-4 py-2.5">Resume</th>
                <th className="px-4 py-2.5">ATS</th>
                <th className="px-4 py-2.5">Career Aim</th>
                <th className="px-4 py-2.5">Test</th>
                <th className="px-4 py-2.5">Applied</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#2D3238]">
              {(data?.trackerRows || []).map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <span>{row.name}</span>
                      {row.isSample && (
                        <span className="px-1.5 py-0.5 rounded bg-[#F3F5F8] dark:bg-[#252A30] text-[9px] text-[#65676B]">
                          sample
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#65676B]">{row.email}</div>
                  </td>
                  <td className="px-4 py-2.5">{row.batch}</td>
                  <td className="px-4 py-2.5">{row.resumeStatus}</td>
                  <td className="px-4 py-2.5 font-semibold">
                    {typeof row.atsScore === 'number' ? `${row.atsScore}/100` : '—'}
                  </td>
                  <td className="px-4 py-2.5">{row.careerAim || '—'}</td>
                  <td className="px-4 py-2.5">
                    {typeof row.testScore === 'number' ? `${row.testScore}%` : '—'}
                  </td>
                  <td className="px-4 py-2.5">{row.jobsApplied}</td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        row.status === 'active'
                          ? 'bg-[#057642]/10 text-[#057642]'
                          : 'bg-[#F3F5F8] dark:bg-[#252A30] text-[#65676B]'
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Super Admin: AI Usage Panel */}
      {isSuperAdmin && aiUsage && (
        <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-xl overflow-hidden shadow-sm">
          <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#2D3238] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#0A66C2]" />
              <div>
                <h2 className="text-sm font-bold text-[#1D2226] dark:text-[#E8EAED]">AI Usage</h2>
                <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                  Live token metering, cache hits, and estimated INR spend
                </p>
              </div>
            </div>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-[#0A66C2] dark:bg-blue-950/40">
              Super Admin Only
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 p-4 border-b border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#14171A]">
            <div>
              <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">Calls Today</div>
              <div className="text-base font-bold text-[#1D2226] dark:text-[#E8EAED]">
                {aiUsage.callsToday ?? 0}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">Tokens Today</div>
              <div className="text-base font-bold text-[#1D2226] dark:text-[#E8EAED]">
                {(aiUsage.tokensToday ?? 0).toLocaleString('en-IN')}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">Cached Today</div>
              <div className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                {aiUsage.cachedTodayCount ?? 0}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">Est. Cost Today</div>
              <div className="text-base font-bold text-[#1D2226] dark:text-[#E8EAED]">
                INR {Number(aiUsage.costTodayInr ?? 0).toFixed(4)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">Est. Cost This Month</div>
              <div className="text-base font-bold text-[#0A66C2]">
                INR {Number(aiUsage.costMonthInr ?? 0).toFixed(4)}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="sticky top-0 bg-[#F8FAFC] dark:bg-[#14171A] text-[11px] text-[#65676B] dark:text-[#9AA0A6] border-b border-[#E2E8F0] dark:border-[#2D3238]">
                <tr>
                  <th className="px-4 py-2">Route</th>
                  <th className="px-3 py-2">Model / Tier</th>
                  <th className="px-3 py-2">Tokens</th>
                  <th className="px-3 py-2">Cache</th>
                  <th className="px-3 py-2">Est. Cost</th>
                  <th className="px-4 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#2D3238]">
                {(aiUsage.recentCalls || []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-xs text-[#65676B]">
                      No LLM calls recorded yet.
                    </td>
                  </tr>
                ) : (
                  (aiUsage.recentCalls || []).map((call) => (
                    <tr key={call.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#23282D]/60">
                      <td className="px-4 py-2 font-mono text-[11px]">{call.route}</td>
                      <td className="px-3 py-2">
                        <span className="font-medium">{call.model}</span>
                        <span className="ml-1.5 text-[10px] uppercase text-[#65676B]">({call.tier})</span>
                      </td>
                      <td className="px-3 py-2">
                        {call.totalTokens} ({call.inputTokens} in / {call.outputTokens} out)
                      </td>
                      <td className="px-3 py-2">
                        {call.cached ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800">
                            Cached
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            Live
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">INR {Number(call.estimatedCostInr || 0).toFixed(4)}</td>
                      <td className="px-4 py-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            call.success
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/30 dark:text-rose-300'
                          }`}
                        >
                          {call.success ? 'OK' : 'Error'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* More Services Section */}
      <div className="space-y-3 pb-12 md:pb-2">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-[#1D2226] dark:text-[#E8EAED]">More services</h2>
            <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
              Upcoming add-on modules you can request early access to
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PREMIUM_SERVICES.map((svc) => {
            const Icon = svc.icon;
            return (
              <button
                key={svc.name}
                type="button"
                onClick={() => {
                  setRequestErr('');
                  setSelectedService(svc);
                }}
                className="text-left bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] hover:border-[#0A66C2] rounded-xl p-4 space-y-2.5 transition-all hover:shadow-md cursor-pointer group"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="w-8 h-8 rounded-lg bg-[#0A66C2]/10 text-[#0A66C2] flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-800">
                    <Sparkles className="w-2.5 h-2.5" />
                    Premium add-on
                  </span>
                </div>
                <div className="font-bold text-sm text-[#1D2226] dark:text-[#E8EAED] group-hover:text-[#0A66C2] transition-colors">
                  {svc.name}
                </div>
                <p className="text-xs text-[#65676B] dark:text-[#9AA0A6] leading-relaxed">
                  {svc.value}
                </p>
              </button>
            );
          })}
        </div>

        {isSuperAdmin && interestRequests.length > 0 && (
          <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-xl p-4 space-y-2">
            <div className="text-xs font-bold text-[#1D2226] dark:text-[#E8EAED]">
              Access Requests from Admins ({interestRequests.length})
            </div>
            <div className="divide-y divide-[#E2E8F0] dark:divide-[#2D3238]">
              {interestRequests.map((req) => (
                <div key={req.id} className="py-1.5 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-semibold text-[#1D2226] dark:text-[#E8EAED]">
                      {req.serviceName}
                    </span>
                    <span className="text-[#65676B] dark:text-[#9AA0A6] ml-2">by {req.adminEmail}</span>
                  </div>
                  <span className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                    {new Date(req.createdAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* More Services Modal */}
      {selectedService && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setSelectedService(null)}
        >
          <div
            className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-800">
                  Coming soon
                </span>
                <h3 className="text-base font-bold text-[#1D2226] dark:text-[#E8EAED]">
                  Upgrade your plan to unlock {selectedService.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedService(null)}
                className="p-1 rounded-lg text-[#65676B] hover:text-[#1D2226] dark:hover:text-[#E8EAED]"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">{selectedService.value}</p>

            <ul className="space-y-2">
              {selectedService.benefits.map((b) => (
                <li key={b} className="flex items-start gap-2 text-xs text-[#1D2226] dark:text-[#E8EAED]">
                  <CheckCircle2 className="w-4 h-4 text-[#0A66C2] shrink-0 mt-0.5" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>

            {requestErr && (
              <div className="text-xs text-rose-600 dark:text-rose-400">{requestErr}</div>
            )}

            {requestedMap[selectedService.name] ? (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Thank you! Your interest for {selectedService.name} has been saved. We&apos;ll notify you before launch.
                </span>
              </div>
            ) : (
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedService(null)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#E2E8F0] dark:border-[#2D3238] text-[#65676B] hover:text-[#1D2226]"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={requestBusy}
                  onClick={() => handleRequestAccess(selectedService.name)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0A66C2] text-white hover:bg-[#08529B] disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  {requestBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Request access
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
