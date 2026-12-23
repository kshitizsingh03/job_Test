import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  MapPin,
  ExternalLink,
  CheckCircle2,
  Sparkles,
  X,
  Building2,
  RefreshCw,
  ArrowUpRight,
  Briefcase,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { apiFetch } from '../services/apiClient.js';

const FILTERS = [
  { id: 'all', label: 'All Matches' },
  { id: 'intern', label: 'SDE Intern' },
  { id: 'remote', label: 'Remote' },
  { id: 'high', label: '90%+ ATS Match' },
  { id: 'applied', label: 'Applied' },
];

const FALLBACK_JOBS = [
  {
    id: 'jr-sample-1',
    title: 'Frontend / SDE Intern',
    company: 'Linear Labs India',
    location: 'Remote · India',
    salary: '₹45,000 / mo',
    jobType: 'Internship',
    matchScore: 94,
    source: 'recommended',
    description:
      'Build keyboard-first React interfaces with Framer Motion micro-interactions, real-time state sync, and crisp design-system primitives.',
    whyMatches:
      'Strong overlap with your React, Tailwind CSS, JavaScript, and Git portfolio projects.',
    requiredSkills: ['React', 'Tailwind CSS', 'JavaScript', 'Git'],
    missingSkills: ['TypeScript'],
    applyUrl: '',
  },
  {
    id: 'jr-sample-2',
    title: 'Software Engineer Intern (Web)',
    company: 'Raycast Cloud',
    location: 'Bengaluru / Hybrid',
    salary: '₹55,000 / mo',
    jobType: 'Internship',
    matchScore: 91,
    source: 'recommended',
    description:
      'Work with product engineers to ship command-palette workflows, REST API integrations, and sub-100ms interactive dashboards.',
    whyMatches:
      'Matches your Frontend Intern target track and 74/100 ATS score baseline.',
    requiredSkills: ['React', 'JavaScript', 'REST APIs', 'Git'],
    missingSkills: ['PostgreSQL'],
    applyUrl: '',
  },
  {
    id: 'jr-sample-3',
    title: 'Associate Full-Stack Developer',
    company: 'CockroachDB Partner Studio',
    location: 'Hyderabad · Remote',
    salary: '₹9.5 – 12.0 LPA',
    jobType: 'Full-time',
    matchScore: 86,
    source: 'admin',
    description:
      'Develop high-density telemetry dashboards, API pipelines, and resilient React components backed by distributed SQL.',
    whyMatches:
      'Great growth role aligned with your UI engineering strengths.',
    requiredSkills: ['React', 'Node.js', 'SQL', 'Git'],
    missingSkills: ['System Design', 'PostgreSQL'],
    applyUrl: '',
  },
  {
    id: 'jr-sample-4',
    title: 'UI Engineering Intern',
    company: 'Framer Ecosystem Team',
    location: 'Remote',
    salary: '₹40,000 / mo',
    jobType: 'Internship',
    matchScore: 92,
    source: 'recommended',
    description:
      'Craft fluid layout transitions, interactive prototypes, and accessible UI systems used by thousands of builders.',
    whyMatches:
      'Directly highlights your motion & component-crafting portfolio.',
    requiredSkills: ['React', 'Tailwind CSS', 'CSS Animations'],
    missingSkills: ['TypeScript'],
    applyUrl: '',
  },
];

export default function JobsPage() {
  const {
    student,
    studentDashboard,
    batchJobsData,
    appliedJobs,
    applyToJob,
    refreshStudentData,
  } = useApp();

  const prefersReducedMotion = useReducedMotion();
  const prefRoles = studentDashboard?.profile?.preferredRoles || [];
  const prefLocations = studentDashboard?.profile?.preferredLocations || [];
  const aimRole =
    studentDashboard?.aimProfile?.aimRole || prefRoles[0] || student.targetRole || 'SDE Intern';

  const [activeFilter, setActiveFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [remoteJobs, setRemoteJobs] = useState([]);
  const [detailJob, setDetailJob] = useState(null);
  const [localApplied, setLocalApplied] = useState({});

  const loadJobs = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch('/api/jobs/search', {
        method: 'POST',
        body: JSON.stringify({
          role: aimRole,
          skills: student.skills || [],
          location: prefLocations[0] || student.location || 'India',
        }),
      });
      if (Array.isArray(data?.jobs) && data.jobs.length > 0) {
        setRemoteJobs(data.jobs);
      } else {
        setRemoteJobs([]);
      }
    } catch {
      setRemoteJobs([]);
    } finally {
      setLoading(false);
    }
  }, [aimRole, prefLocations, student.location, student.skills]);

  useEffect(() => {
    refreshStudentData?.();
    loadJobs();
  }, []);

  const allJobs = useMemo(() => {
    const adminList = Array.isArray(batchJobsData?.adminPicks) ? batchJobsData.adminPicks : [];
    const combined = [...remoteJobs, ...adminList];
    return combined.length > 0 ? combined : FALLBACK_JOBS;
  }, [remoteJobs, batchJobsData]);

  const isJobApplied = useCallback(
    (jobId) => Boolean(appliedJobs?.[jobId] || localApplied[jobId]),
    [appliedJobs, localApplied]
  );

  const filteredJobs = useMemo(() => {
    return allJobs.filter((job) => {
      const text = `${job.title || ''} ${job.jobType || ''} ${job.location || ''}`.toLowerCase();
      if (activeFilter === 'intern') return /intern/.test(text);
      if (activeFilter === 'remote') return /remote|hybrid/.test(text);
      if (activeFilter === 'high') return (Number(job.matchScore) || 0) >= 90;
      if (activeFilter === 'applied') return isJobApplied(job.id);
      return true;
    });
  }, [allJobs, activeFilter, isJobApplied]);

  const totalAppliedCount = useMemo(() => {
    const ids = new Set([
      ...Object.keys(appliedJobs || {}),
      ...Object.keys(localApplied || {}),
    ]);
    return ids.size;
  }, [appliedJobs, localApplied]);

  const handleQuickApply = async (job, e) => {
    e?.stopPropagation?.();
    if (!job || isJobApplied(job.id)) return;
    setLocalApplied((prev) => ({ ...prev, [job.id]: true }));
    try {
      await applyToJob?.(job, 'Quick applied from JobReady dashboard.');
    } catch {
      // Keep optimistic Applied state during offline UI preview
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-4 lg:px-6 py-4 sm:py-5 space-y-4">
      <div className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-blue-600 font-semibold">
              Job Pipeline
            </div>
            <h1 className="text-lg font-semibold tracking-tight text-slate-900 mt-0.5">
              Matched Opportunities
            </h1>
            <p className="text-xs text-slate-600">
              Curated roles ranked against your skills, resume, and target track.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-mono font-medium tabular-nums">
              {totalAppliedCount} Applied
            </span>
            <button
              type="button"
              onClick={loadJobs}
              disabled={loading}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-xs text-slate-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <div className="flex flex-nowrap sm:flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200 w-full sm:w-fit max-w-full overflow-x-auto no-scrollbar">
          {FILTERS.map((f) => {
            const active = activeFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setActiveFilter(f.id)}
                className={`relative px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="jr-jobs-filter-pill"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 500, damping: 36 }
                    }
                    className="absolute inset-0 rounded-lg bg-slate-900 shadow-xs"
                  />
                )}
                <span className="relative z-10">{f.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {filteredJobs.length === 0 ? (
        <div className="obsidian-card rounded-2xl p-10 text-center space-y-2">
          <Briefcase className="w-7 h-7 text-slate-400 mx-auto" />
          <div className="text-sm font-medium text-slate-900">No matches in this filter</div>
          <p className="text-xs text-slate-600">
            Try switching back to <strong>All Matches</strong> or Quick Apply to a role first.
          </p>
        </div>
      ) : (
        <motion.div
          layout={!prefersReducedMotion}
          className="grid grid-cols-1 md:grid-cols-2 gap-3"
        >
          <AnimatePresence mode="popLayout">
            {filteredJobs.map((job) => {
              const applied = isJobApplied(job.id);
              const match = Number(job.matchScore) || 85;
              return (
                <motion.div
                  key={job.id}
                  layout={!prefersReducedMotion}
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                  whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                  transition={{
                    layout: { type: 'spring', stiffness: 420, damping: 34 },
                    duration: 0.2,
                  }}
                  onClick={() => setDetailJob(job)}
                  className="obsidian-card rounded-2xl p-4 flex flex-col justify-between gap-4 cursor-pointer group"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-medium text-slate-500 inline-flex items-center gap-1">
                            <Building2 className="w-3 h-3 text-slate-400" />
                            {job.company}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-mono font-medium tabular-nums">
                            {match}% ATS Match
                          </span>
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900 group-hover:text-blue-600 transition-colors flex items-center gap-1">
                          <span className="truncate">{job.title}</span>
                          <ArrowUpRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all shrink-0" />
                        </h3>
                      </div>

                      <motion.button
                        type="button"
                        whileHover={prefersReducedMotion ? undefined : { scale: 1.03 }}
                        whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                        onClick={(e) => handleQuickApply(job, e)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 cursor-pointer transition-colors ${
                          applied
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-900 text-white hover:bg-slate-800'
                        }`}
                      >
                        <AnimatePresence mode="wait" initial={false}>
                          {applied ? (
                            <motion.span
                              key="applied"
                              initial={{ opacity: 0, scale: 0.85 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.9 }}
                              transition={{ duration: 0.14 }}
                              className="inline-flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Applied ✓</span>
                            </motion.span>
                          ) : (
                            <motion.span
                              key="apply"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              transition={{ duration: 0.12 }}
                            >
                              Quick Apply
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </motion.button>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        {job.location}
                      </span>
                      {job.salary && (
                        <span className="font-mono text-slate-900 font-medium tabular-nums">
                          {job.salary}
                        </span>
                      )}
                      {job.jobType && (
                        <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-medium">
                          {job.jobType}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {job.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                    {(job.requiredSkills || []).slice(0, 3).map((sk) => (
                      <span
                        key={sk}
                        className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10.5px] font-medium"
                      >
                        {sk}
                      </span>
                    ))}
                    {(job.missingSkills || []).slice(0, 2).map((sk) => (
                      <span
                        key={`m-${sk}`}
                        className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10.5px] font-medium"
                      >
                        Gap: {sk}
                      </span>
                    ))}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </motion.div>
      )}

      <AnimatePresence>
        {detailJob && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
            onClick={() => setDetailJob(null)}
            className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[3px] flex justify-end"
          >
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label={`Details for ${detailJob.title}`}
              initial={prefersReducedMotion ? { opacity: 0 } : { x: '100%' }}
              animate={{ x: 0, opacity: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { x: '100%' }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 380, damping: 36 }
              }
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md h-full bg-white border-l border-slate-200 p-5 overflow-y-auto flex flex-col justify-between gap-6 shadow-2xl"
            >
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-2 pb-4 border-b border-slate-200">
                  <div className="space-y-1">
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-mono font-medium">
                      {detailJob.matchScore || 90}% ATS Match
                    </span>
                    <h2 className="text-base font-semibold text-slate-900">{detailJob.title}</h2>
                    <p className="text-xs text-slate-500">
                      {detailJob.company} · {detailJob.location}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailJob(null)}
                    aria-label="Close drawer"
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                    Role Requirements
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{detailJob.description}</p>
                </div>

                {detailJob.whyMatches && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                    <Sparkles className="w-3.5 h-3.5 inline mr-1.5 text-emerald-600" />
                    <strong>AI Skill-Match Breakdown:</strong> {detailJob.whyMatches}
                  </div>
                )}

                <div className="space-y-2">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                    Matched vs. Gap Skills
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(detailJob.requiredSkills || []).map((sk) => (
                      <span
                        key={sk}
                        className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-medium"
                      >
                        ✓ {sk}
                      </span>
                    ))}
                    {(detailJob.missingSkills || []).map((sk) => (
                      <span
                        key={`d-${sk}`}
                        className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-medium"
                      >
                        Gap: {sk}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center gap-2">
                {detailJob.applyUrl && (
                  <a
                    href={detailJob.applyUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-medium text-center inline-flex items-center justify-center gap-1"
                  >
                    <span>Open Listing</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={(e) => handleQuickApply(detailJob, e)}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    isJobApplied(detailJob.id)
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'obsidian-btn-primary'
                  }`}
                >
                  {isJobApplied(detailJob.id) ? 'Applied ✓' : 'Quick Apply'}
                </button>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
