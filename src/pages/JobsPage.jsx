import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MapPin,
  Bookmark,
  CheckCircle2,
  Users,
  X,
  ArrowLeft,
  FileText,
  Briefcase,
  Eye,
  Clock,
  Check,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Calendar,
  Building2,
  Plus,
  BookOpen,
  SlidersHorizontal,
  AlertCircle,
  IndianRupee,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';

const STARTER_PREVIEW_SKILLS = [
  'JavaScript',
  'React',
  'Node.js',
  'SQL',
  'Git',
  'REST APIs',
];

const QUICK_ADD_SKILLS = [
  'TypeScript',
  'Python',
  'C++',
  'Tailwind CSS',
  'Data Structures',
  'Docker',
  'AWS',
  'Redis',
];

const STAGE_BADGE_STYLES = {
  Applied: 'bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9] border-[#0A66C2]/25',
  Shortlisted: 'bg-[#057642]/10 text-[#057642] border-[#057642]/25',
  'Online Assessment': 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
  'Technical Interview': 'bg-[#0A66C2]/15 text-[#0A66C2] dark:text-[#378FE9] border-[#0A66C2]/30',
  Offer: 'bg-[#057642] text-white border-[#057642]',
};

export default function JobsPage() {
  const {
    jobs,
    student,
    setStudent,
    savedJobIds,
    appliedJobs,
    selectedJobId,
    setSelectedJobId,
    toggleSaveJob,
    applyToJob,
    withdrawApplication,
    addToast,
  } = useApp();

  const navigate = useNavigate();
  const [viewTab, setViewTab] = useState('drives'); // 'drives' | 'track' | 'saved'
  const [typeFilter, setTypeFilter] = useState('All'); // 'All' | 'Internship' | 'Full-time' | 'Remote'
  const [trackStageFilter, setTrackStageFilter] = useState('All');
  const [expandedTrackIds, setExpandedTrackIds] = useState({});
  const [showSkillEditor, setShowSkillEditor] = useState(false);
  const [skillDraft, setSkillDraft] = useState('');

  // Mobile detail drawer
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  // Apply modal
  const [applyModalJob, setApplyModalJob] = useState(null);
  const [applyNote, setApplyNote] = useState('');

  const usingStarterSkills = student.skills.length === 0;
  const effectiveSkills = usingStarterSkills ? STARTER_PREVIEW_SKILLS : student.skills;

  const effectiveSkillsLower = useMemo(
    () => new Set(effectiveSkills.map((s) => s.toLowerCase())),
    [effectiveSkills]
  );

  const computeMatch = (job) => {
    const matched = [];
    const missing = [];
    for (const req of job.requiredSkills) {
      if (effectiveSkillsLower.has(req.toLowerCase())) {
        matched.push(req);
      } else {
        missing.push(req);
      }
    }
    const percent =
      job.requiredSkills.length > 0
        ? Math.round((matched.length / job.requiredSkills.length) * 100)
        : 0;
    return { matched, missing, percent };
  };

  const handleQuickAddSkill = (skillName) => {
    const clean = skillName.trim();
    if (!clean) return;
    setStudent((prev) => {
      const base = prev.skills.length === 0 ? [...STARTER_PREVIEW_SKILLS] : [...prev.skills];
      if (base.some((s) => s.toLowerCase() === clean.toLowerCase())) return prev;
      return { ...prev, skills: [...base, clean] };
    });
    addToast(`Added ${clean} to your skill profile`);
  };

  const handleRemoveSkill = (skillName) => {
    setStudent((prev) => {
      const base = prev.skills.length === 0 ? [...STARTER_PREVIEW_SKILLS] : [...prev.skills];
      return { ...prev, skills: base.filter((s) => s !== skillName) };
    });
  };

  const filteredDrives = useMemo(() => {
    return jobs
      .filter((job) => {
        if (viewTab === 'saved' && !savedJobIds.includes(job.id)) return false;
        if (typeFilter === 'Internship' && job.jobType !== 'Internship') return false;
        if (typeFilter === 'Full-time' && job.jobType !== 'Full-time') return false;
        if (typeFilter === 'Remote' && job.remote !== 'Remote') return false;
        return true;
      })
      .map((job) => ({
        ...job,
        match: computeMatch(job),
      }));
  }, [jobs, viewTab, savedJobIds, typeFilter, effectiveSkillsLower]);

  // Split into "Job Suggested by AI" (matched roles >= 60% or <= 1 missing skill) & "Missing Skill Jobs"
  const { aiSuggestedJobs, missingSkillJobs } = useMemo(() => {
    const sorted = [...filteredDrives].sort((a, b) => b.match.percent - a.match.percent);
    const suggested = [];
    const missingGap = [];

    for (const job of sorted) {
      if (job.match.percent >= 65 || job.match.missing.length <= 1) {
        suggested.push(job);
      } else {
        missingGap.push(job);
      }
    }

    // Guarantee both sections stay meaningful if profile skills change sharply
    if (suggested.length === 0 && sorted.length > 0) {
      suggested.push(...sorted.slice(0, 2));
      missingGap.splice(0, missingGap.length, ...sorted.slice(2));
    }

    return { aiSuggestedJobs: suggested, missingSkillJobs: missingGap };
  }, [filteredDrives]);

  const activeJob =
    filteredDrives.find((j) => j.id === selectedJobId) ||
    aiSuggestedJobs[0] ||
    missingSkillJobs[0] ||
    null;

  const activeMatch = activeJob ? activeJob.match : null;

  const handleSelectJob = (jobId) => {
    setSelectedJobId(jobId);
    setMobileDetailOpen(true);
  };

  const handleSubmitApplication = (e) => {
    e.preventDefault();
    if (!applyModalJob) return;
    applyToJob(applyModalJob.id, applyNote);
    setApplyModalJob(null);
    setApplyNote('');
  };

  const trackedJobList = useMemo(() => {
    const list = jobs
      .filter((j) => Boolean(appliedJobs[j.id]))
      .map((j) => ({
        ...j,
        match: computeMatch(j),
        tracking: appliedJobs[j.id],
      }));
    if (trackStageFilter === 'All') return list;
    return list.filter((item) => item.tracking.status === trackStageFilter);
  }, [jobs, appliedJobs, trackStageFilter, effectiveSkillsLower]);

  const allTrackedCount = Object.keys(appliedJobs).length;
  const shortlistedCount = Object.values(appliedJobs).filter(
    (a) => (a.stageIndex ?? 0) >= 1
  ).length;
  const interviewOrTestCount = Object.values(appliedJobs).filter(
    (a) => (a.stageIndex ?? 0) >= 2
  ).length;
  const offersCount = Object.values(appliedJobs).filter(
    (a) => a.status === 'Offer'
  ).length;

  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-6 py-5 space-y-4">
      {/* Placement Portal Header & Navigation */}
      <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] saas-card p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-[#191919] dark:text-[#E9ECEF]">
                Placement & Hiring Drives
              </h1>
              <span className="px-2 py-0.5 rounded bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9] text-[11px] font-semibold">
                JobReady Portal
              </span>
            </div>
            <p className="text-xs text-[#65676B] dark:text-[#9AA0A6] mt-0.5">
              Verified openings offered directly on JobReady. Apply with your profile and track every hiring round.
            </p>
          </div>

          {/* Superset-Style Tabs */}
          <div className="flex items-center gap-1 bg-[#F4F2EE] dark:bg-[#252A30] p-1 rounded-[8px] self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setViewTab('drives')}
              className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold transition-colors ${
                viewTab === 'drives'
                  ? 'bg-white dark:bg-[#1B1F23] text-[#191919] dark:text-[#E9ECEF] shadow-xs'
                  : 'text-[#65676B] dark:text-[#9AA0A6] hover:text-[#191919]'
              }`}
            >
              Job Drives ({jobs.length})
            </button>
            <button
              type="button"
              onClick={() => setViewTab('track')}
              className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                viewTab === 'track'
                  ? 'bg-white dark:bg-[#1B1F23] text-[#0A66C2] dark:text-[#378FE9] shadow-xs'
                  : 'text-[#65676B] dark:text-[#9AA0A6] hover:text-[#191919]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Track Jobs ({allTrackedCount})
            </button>
            <button
              type="button"
              onClick={() => setViewTab('saved')}
              className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold transition-colors ${
                viewTab === 'saved'
                  ? 'bg-white dark:bg-[#1B1F23] text-[#191919] dark:text-[#E9ECEF] shadow-xs'
                  : 'text-[#65676B] dark:text-[#9AA0A6] hover:text-[#191919]'
              }`}
            >
              Saved ({savedJobIds.length})
            </button>
          </div>
        </div>

        {/* Filter & Active Profile Skills Bar */}
        {viewTab !== 'track' && (
          <div className="pt-2.5 border-t border-[#E0DFDC] dark:border-[#2D3238] flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-[#65676B] dark:text-[#9AA0A6] mr-1 flex items-center gap-1">
                  <SlidersHorizontal className="w-3 h-3" />
                  Drive Type:
                </span>
                {['All', 'Internship', 'Full-time', 'Remote'].map((filter) => (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setTypeFilter(filter)}
                    className={`px-2.5 py-1 rounded-[6px] text-xs font-medium border transition-colors ${
                      typeFilter === filter
                        ? 'bg-[#191919] text-white border-[#191919] dark:bg-[#E9ECEF] dark:text-[#191919] dark:border-[#E9ECEF]'
                        : 'border-[#E0DFDC] dark:border-[#2D3238] text-[#65676B] dark:text-[#9AA0A6] hover:border-[#191919]'
                    }`}
                  >
                    {filter}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowSkillEditor((v) => !v)}
                className="text-xs font-medium text-[#0A66C2] dark:text-[#378FE9] hover:underline flex items-center gap-1"
              >
                <span>
                  Matching against {effectiveSkills.length} skills
                  {usingStarterSkills ? ' (Starter profile)' : ''}
                </span>
                {showSkillEditor ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {showSkillEditor && (
              <div className="p-3 rounded-[8px] bg-[#F8FAFC] dark:bg-[#111315] border border-[#E2E8F0] dark:border-[#2D3238] space-y-2.5 animate-fade-slide">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#191919] dark:text-[#E9ECEF]">
                    Active Profile Skills for AI Job Matching
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('/resume')}
                    className="text-[11px] font-semibold text-[#0A66C2] dark:text-[#378FE9] hover:underline"
                  >
                    Sync from Resume Builder
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {effectiveSkills.map((sk) => (
                    <span
                      key={sk}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[6px] bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] text-[11px] font-medium"
                    >
                      {sk}
                      <button
                        type="button"
                        onClick={() => handleRemoveSkill(sk)}
                        aria-label={`Remove ${sk}`}
                        className="text-[#65676B] hover:text-[#B24020]"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleQuickAddSkill(skillDraft);
                      setSkillDraft('');
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={skillDraft}
                      onChange={(e) => setSkillDraft(e.target.value)}
                      placeholder="Add skill (e.g. Docker)..."
                      className="px-2.5 py-1 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23] focus:outline-none focus:border-[#0A66C2]"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold"
                    >
                      Add
                    </button>
                  </form>
                  <div className="flex flex-wrap items-center gap-1">
                    {QUICK_ADD_SKILLS.filter(
                      (s) => !effectiveSkillsLower.has(s.toLowerCase())
                    )
                      .slice(0, 4)
                      .map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => handleQuickAddSkill(s)}
                          className="px-2 py-0.5 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23] text-[11px] text-[#65676B] hover:border-[#0A66C2] hover:text-[#0A66C2]"
                        >
                          + {s}
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* TRACK JOBS VIEW (Superset Style) */}
      {viewTab === 'track' ? (
        <div key="track-view" className="space-y-4 animate-page-enter">
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Total Applied', value: allTrackedCount, tone: 'text-[#191919] dark:text-[#E9ECEF]', bar: 'bg-[#64748B]' },
              { label: 'Shortlisted', value: shortlistedCount, tone: 'text-[#057642]', bar: 'bg-[#057642]' },
              { label: 'Assessment / Interview', value: interviewOrTestCount, tone: 'text-[#0A66C2] dark:text-[#378FE9]', bar: 'bg-[#0A66C2]' },
              { label: 'Offers', value: offersCount, tone: 'text-[#057642]', bar: 'bg-emerald-500' },
            ].map((stat, sIdx) => (
              <div
                key={stat.label}
                style={{ animationDelay: `${sIdx * 60}ms` }}
                className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] saas-card saas-card-interactive overflow-hidden animate-fade-slide"
              >
                <div className={`h-1 w-full ${stat.bar}`} />
                <div className="px-4 py-3">
                  <div className="text-[11px] font-medium text-[#65676B] dark:text-[#9AA0A6]">
                    {stat.label}
                  </div>
                  <div className={`text-2xl font-bold mt-0.5 ${stat.tone}`}>{stat.value}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] saas-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E0DFDC] dark:border-[#2D3238] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">Application Tracker</h2>
                <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                  Live stage-by-stage status across all JobReady placement drives
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {['All', 'Applied', 'Shortlisted', 'Online Assessment', 'Technical Interview', 'Offer'].map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setTrackStageFilter(st)}
                      className={`px-2.5 py-1 rounded-[6px] text-[11px] font-medium border ${
                        trackStageFilter === st
                          ? 'bg-[#0A66C2] text-white border-[#0A66C2]'
                          : 'border-[#E0DFDC] dark:border-[#2D3238] text-[#65676B] dark:text-[#9AA0A6]'
                      }`}
                    >
                      {st}
                    </button>
                  )
                )}
              </div>
            </div>

            {trackedJobList.length === 0 ? (
              <div className="p-10 text-center space-y-2.5">
                <Briefcase className="w-8 h-8 text-[#65676B] mx-auto" />
                <div className="text-sm font-semibold">No applications in this stage</div>
                <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                  Apply to any drive in Job Drives to monitor shortlisting, assessments, and interview rounds here.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setTrackStageFilter('All');
                    setViewTab('drives');
                  }}
                  className="px-4 py-1.5 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold"
                >
                  Browse Job Drives
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#E0DFDC] dark:divide-[#2D3238]">
                {trackedJobList.map((job) => {
                  const { tracking } = job;
                  const stages =
                    tracking.timeline ||
                    (job.hiringStages || ['Applied', 'Shortlisted', 'Online Assessment', 'Technical Interview', 'Offer']).map(
                      (stage, idx) => ({
                        stage,
                        status: idx === 0 ? 'active' : 'upcoming',
                        date: idx === 0 ? tracking.appliedAt : 'Pending',
                        detail: idx === 0 ? 'Application submitted' : 'Awaiting update',
                      })
                    );
                  const currentStageIdx = tracking.stageIndex ?? 0;
                  const isExpanded = Boolean(expandedTrackIds[job.id]);
                  const badgeStyle =
                    STAGE_BADGE_STYLES[tracking.status] || STAGE_BADGE_STYLES.Applied;

                  return (
                    <div key={job.id} className="p-5 space-y-4">
                      {/* Top Row */}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div
                            className="w-11 h-11 rounded-[8px] text-white font-bold text-xs flex items-center justify-center shrink-0"
                            style={{ backgroundColor: job.companyColor }}
                          >
                            {job.companyInitials}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-bold text-[#191919] dark:text-[#E9ECEF]">
                                {job.title}
                              </h3>
                              <span className="text-[11px] font-mono-code text-[#65676B] dark:text-[#9AA0A6]">
                                {job.driveCode}
                              </span>
                            </div>
                            <div className="text-xs text-[#65676B] dark:text-[#9AA0A6] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="font-medium text-[#191919] dark:text-[#E9ECEF]">
                                {job.company}
                              </span>
                              <span>•</span>
                              <span>{job.location}</span>
                              <span>•</span>
                              <span>{job.salary}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                              <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                Applied: {tracking.appliedAt}
                              </span>
                              <span className="flex items-center gap-1">
                                <FileText className="w-3 h-3" />
                                {tracking.resumeName || 'ATS_Resume.pdf'}
                              </span>
                              {tracking.viewedByRecruiter && (
                                <span className="text-[#057642] font-medium flex items-center gap-1">
                                  <Eye className="w-3 h-3" />
                                  Viewed {tracking.viewedAt}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 self-start">
                          <span
                            className={`px-2.5 py-1 rounded-[6px] border text-xs font-semibold ${badgeStyle}`}
                          >
                            {tracking.status}
                          </span>
                        </div>
                      </div>

                      {/* Superset 5-Stage Animated Progress Stepper */}
                      <div className="p-4 rounded-[8px] bg-[#F8FAFC] dark:bg-[#111315] border border-[#E2E8F0] dark:border-[#2D3238] relative overflow-hidden">
                        <div className="hidden sm:block absolute left-8 right-8 top-[27px] h-0.5 bg-[#E2E8F0] dark:bg-[#2D3238]">
                          <div
                            className="h-full bg-gradient-to-r from-[#057642] to-[#0A66C2] transition-all duration-700 ease-out"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round((currentStageIdx / Math.max(1, stages.length - 1)) * 100)
                              )}%`,
                            }}
                          />
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 relative z-10">
                          {stages.map((st, idx) => {
                            const done = idx < currentStageIdx;
                            const active = idx === currentStageIdx;
                            return (
                              <div key={st.stage} className="flex sm:flex-col items-center sm:text-center gap-2 sm:gap-1.5">
                                <div className="relative flex items-center justify-center">
                                  {active && (
                                    <span className="absolute inset-0 rounded-full bg-[#0A66C2]/40 animate-beacon" />
                                  )}
                                  <div
                                    className={`relative w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 transition-all duration-300 ${
                                      done
                                        ? 'bg-[#057642] text-white shadow-xs'
                                        : active
                                          ? 'bg-[#0A66C2] text-white ring-4 ring-[#0A66C2]/20'
                                          : 'bg-white dark:bg-[#1B1F23] border border-[#CBD5E1] dark:border-[#334155] text-[#65676B] dark:text-[#9AA0A6]'
                                    }`}
                                  >
                                    {done ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                                  </div>
                                </div>
                                <div className="min-w-0">
                                  <div
                                    className={`text-[11px] font-semibold truncate ${
                                      done || active
                                        ? 'text-[#0F172A] dark:text-[#E9ECEF]'
                                        : 'text-[#65676B] dark:text-[#9AA0A6]'
                                    }`}
                                  >
                                    {st.stage}
                                  </div>
                                  <div className="text-[10px] text-[#65676B] dark:text-[#9AA0A6] truncate">
                                    {st.date}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Next Action & Controls */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs text-[#191919] dark:text-[#E9ECEF] flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 text-[#0A66C2] shrink-0" />
                          <span>
                            <span className="font-semibold">Next step:</span>{' '}
                            {tracking.nextAction || 'Under hiring team review'}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedTrackIds((prev) => ({
                                ...prev,
                                [job.id]: !prev[job.id],
                              }))
                            }
                            className="px-3 py-1.5 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-medium hover:border-[#191919] flex items-center gap-1"
                          >
                            {isExpanded ? 'Hide timeline' : 'Workflow timeline'}
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedJobId(job.id);
                              setViewTab('drives');
                            }}
                            className="px-3 py-1.5 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-medium hover:border-[#0A66C2] hover:text-[#0A66C2]"
                          >
                            View drive
                          </button>
                          <button
                            type="button"
                            onClick={() => withdrawApplication(job.id)}
                            className="px-3 py-1.5 rounded-[6px] text-xs font-medium text-[#B24020] hover:bg-[#B24020]/10"
                          >
                            Withdraw
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="pl-3 border-l-2 border-[#0A66C2]/40 space-y-2 pt-1 animate-fade-slide">
                          {stages.map((st) => (
                            <div key={st.stage} className="text-xs flex items-start justify-between gap-4">
                              <div>
                                <span className="font-semibold text-[#191919] dark:text-[#E9ECEF]">
                                  {st.stage}
                                </span>
                                <span className="text-[#65676B] dark:text-[#9AA0A6] ml-2">
                                  {st.detail}
                                </span>
                              </div>
                              <span className="text-[11px] text-[#65676B] shrink-0">
                                {st.date}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* TWO-PANE JOB DRIVES LAYOUT */
        <div key={viewTab} className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start animate-page-enter">
          {/* Left Column: Job Suggested by AI + Missing Skill Jobs */}
          <div className="lg:col-span-5 space-y-4">
            {filteredDrives.length === 0 ? (
              <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] saas-card p-8 text-center space-y-2">
                <Briefcase className="w-8 h-8 text-[#65676B] mx-auto" />
                <div className="text-sm font-semibold">
                  {viewTab === 'saved' ? 'No saved drives yet' : 'No drives match this filter'}
                </div>
                <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                  {viewTab === 'saved'
                    ? 'Save any placement drive to review it later.'
                    : 'Switch drive type to All to see every open role.'}
                </p>
              </div>
            ) : (
              <>
                {/* SECTION 1: JOB SUGGESTED BY AI */}
                <section className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] saas-card overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-xs font-bold uppercase tracking-wide text-[#0A66C2] dark:text-[#378FE9]">
                        Job Suggested by AI
                      </h2>
                      <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                        Matched to your skills — apply directly on JobReady
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-[6px] bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9] text-[11px] font-bold">
                      {aiSuggestedJobs.length}
                    </span>
                  </div>

                  <div className="divide-y divide-[#E2E8F0] dark:divide-[#2D3238]">
                    {aiSuggestedJobs.map((job, idx) => (
                      <JobDriveCard
                        key={job.id}
                        job={job}
                        index={idx}
                        isSelected={activeJob?.id === job.id}
                        appliedInfo={appliedJobs[job.id]}
                        onSelect={() => handleSelectJob(job.id)}
                        variant="matched"
                      />
                    ))}
                  </div>
                </section>

                {/* SECTION 2: MISSING SKILL JOBS */}
                {missingSkillJobs.length > 0 && (
                  <section className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] saas-card overflow-hidden">
                    <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-xs font-bold uppercase tracking-wide text-[#191919] dark:text-[#E9ECEF]">
                          Missing Skill Jobs
                        </h2>
                        <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                          Add the missing skills below to raise your match score
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-[6px] bg-[#B24020]/10 text-[#B24020] text-[11px] font-bold">
                        {missingSkillJobs.length}
                      </span>
                    </div>

                    <div className="divide-y divide-[#E2E8F0] dark:divide-[#2D3238]">
                      {missingSkillJobs.map((job, idx) => (
                        <JobDriveCard
                          key={job.id}
                          job={job}
                          index={idx}
                          isSelected={activeJob?.id === job.id}
                          appliedInfo={appliedJobs[job.id]}
                          onSelect={() => handleSelectJob(job.id)}
                          variant="missing"
                        />
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>

          {/* Right Column: Superset-Style Drive Details */}
          <div className="hidden lg:block lg:col-span-7 bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] saas-card sticky top-20 max-h-[calc(100vh-110px)] overflow-y-auto">
            {activeJob ? (
              <div key={activeJob.id} className="animate-fade-slide">
                <JobDetailContent
                  job={activeJob}
                  match={activeMatch}
                  studentCgpa={student.cgpa}
                  isSaved={savedJobIds.includes(activeJob.id)}
                  appliedInfo={appliedJobs[activeJob.id]}
                  onToggleSave={() => toggleSaveJob(activeJob.id)}
                  onOpenApply={() => setApplyModalJob(activeJob)}
                  onGoTrack={() => setViewTab('track')}
                  onAddSkill={handleQuickAddSkill}
                  onPracticeMissing={() => navigate('/practice')}
                />
              </div>
            ) : (
              <div className="p-10 text-center text-sm text-[#65676B]">
                Select a placement drive to view eligibility and apply.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile Full-Screen Drive Detail */}
      {mobileDetailOpen && activeJob && viewTab !== 'track' && (
        <div className="lg:hidden fixed inset-0 z-40 bg-white dark:bg-[#1B1F23] overflow-y-auto pb-20">
          <div className="sticky top-0 z-10 h-14 px-4 bg-white dark:bg-[#1B1F23] border-b border-[#E0DFDC] dark:border-[#2D3238] flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileDetailOpen(false)}
              className="p-1.5 rounded-full hover:bg-[#F4F2EE] dark:hover:bg-[#252A30]"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <span className="text-sm font-semibold truncate">{activeJob.title}</span>
          </div>
          <JobDetailContent
            job={activeJob}
            match={activeMatch}
            studentCgpa={student.cgpa}
            isSaved={savedJobIds.includes(activeJob.id)}
            appliedInfo={appliedJobs[activeJob.id]}
            onToggleSave={() => toggleSaveJob(activeJob.id)}
            onOpenApply={() => setApplyModalJob(activeJob)}
            onGoTrack={() => {
              setMobileDetailOpen(false);
              setViewTab('track');
            }}
            onAddSkill={handleQuickAddSkill}
            onPracticeMissing={() => navigate('/practice')}
          />
        </div>
      )}

      {/* Superset-Style Direct In-Portal Application Modal */}
      {applyModalJob && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Apply to placement drive"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] shadow-2xl max-w-md w-full p-5 space-y-4 animate-modal-in">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-mono-code text-[#0A66C2] dark:text-[#378FE9] font-semibold">
                  {applyModalJob.driveCode}
                </div>
                <h2 className="text-base font-bold mt-0.5">
                  Apply for {applyModalJob.title}
                </h2>
                <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                  {applyModalJob.company} • {applyModalJob.location} • {applyModalJob.salary}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApplyModalJob(null)}
                aria-label="Close modal"
                className="p-1 rounded-full hover:bg-[#F4F2EE] dark:hover:bg-[#252A30]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitApplication} className="space-y-4">
              <div className="p-3 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/50 dark:bg-[#111315] space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-5 h-5 text-[#0A66C2]" />
                    <div>
                      <div className="text-xs font-semibold">ATS_Resume.pdf</div>
                      <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                        Verified JobReady Profile & Resume
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-[#057642]">Attached</span>
                </div>
                <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6] pt-1.5 border-t border-[#E0DFDC] dark:border-[#2D3238]">
                  Applicant: <span className="font-medium text-[#191919] dark:text-[#E9ECEF]">{student.name}</span>
                  {student.cgpa ? ` • CGPA ${student.cgpa}` : ''}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">
                  Note for hiring panel (optional)
                </label>
                <textarea
                  rows={3}
                  value={applyNote}
                  onChange={(e) => setApplyNote(e.target.value)}
                  placeholder="Mention relevant project work, notice period, or availability..."
                  className="w-full px-3 py-2 text-xs rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-white dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2]"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setApplyModalJob(null)}
                  className="px-4 py-2 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold hover:bg-[#004182]"
                >
                  Confirm & Submit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function JobDriveCard({ job, index = 0, isSelected, appliedInfo, onSelect, variant }) {
  const { match } = job;
  return (
    <button
      type="button"
      onClick={onSelect}
      style={{ animationDelay: `${index * 45}ms` }}
      className={`w-full text-left p-4 transition-all duration-200 flex items-start gap-3 border-l-[3px] animate-fade-slide group ${
        isSelected
          ? 'bg-[#0A66C2]/[0.06] dark:bg-[#378FE9]/[0.09] border-l-[#0A66C2]'
          : 'border-l-transparent hover:bg-[#F8FAFC] dark:hover:bg-[#252A30]/50'
      }`}
    >
      <div
        className="w-10 h-10 rounded-[8px] text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs transition-transform duration-200 group-hover:scale-105"
        style={{ backgroundColor: job.companyColor }}
      >
        {job.companyInitials}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#E9ECEF] truncate group-hover:text-[#0A66C2] transition-colors">
            {job.title}
          </h3>
          <span
            className={`px-2 py-0.5 rounded-[4px] text-[10px] font-bold shrink-0 ${
              variant === 'matched'
                ? 'bg-[#057642]/10 text-[#057642]'
                : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
            }`}
          >
            {match.percent}% match
          </span>
        </div>

        <div className="text-xs font-medium text-[#65676B] dark:text-[#9AA0A6] mt-0.5">
          {job.company} • {job.location}
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
          <span className="font-medium text-[#0F172A] dark:text-[#E9ECEF]">{job.salary}</span>
          <span>•</span>
          <span>{job.remote}</span>
          {job.deadline && (
            <>
              <span>•</span>
              <span>Due {job.deadline}</span>
            </>
          )}
        </div>

        {/* Animated Skill Match Progress Bar */}
        <div className="mt-2.5 h-1 w-full rounded-full bg-[#E2E8F0] dark:bg-[#2D3238] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ease-out ${
              variant === 'matched' ? 'bg-[#057642]' : 'bg-amber-500'
            }`}
            style={{ width: `${match.percent}%` }}
          />
        </div>

        {variant === 'missing' && match.missing.length > 0 ? (
          <div className="mt-2 flex flex-wrap items-center gap-1">
            <span className="text-[10px] font-semibold text-[#B24020] mr-0.5">Missing:</span>
            {match.missing.slice(0, 3).map((sk) => (
              <span
                key={sk}
                className="px-1.5 py-0.5 rounded bg-[#B24020]/10 text-[#B24020] text-[10px] font-medium"
              >
                {sk}
              </span>
            ))}
            {match.missing.length > 3 && (
              <span className="text-[10px] text-[#65676B]">
                +{match.missing.length - 3} more
              </span>
            )}
          </div>
        ) : (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[#057642] font-medium">
              {match.matched.length}/{job.requiredSkills.length} skills matched
            </span>
            {appliedInfo && (
              <span className="px-2 py-0.5 rounded bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9] text-[10px] font-semibold">
                {appliedInfo.status}
              </span>
            )}
          </div>
        )}
      </div>
    </button>
  );
}

function JobDetailContent({
  job,
  match,
  studentCgpa,
  isSaved,
  appliedInfo,
  onToggleSave,
  onOpenApply,
  onGoTrack,
  onAddSkill,
  onPracticeMissing,
}) {
  const stages = job.hiringStages || [
    'Applied',
    'Shortlisted',
    'Online Assessment',
    'Technical Interview',
    'Offer',
  ];

  const numericCgpa = parseFloat(String(studentCgpa || '').replace(/[^0-9.]/g, ''));
  const hasCgpa = Number.isFinite(numericCgpa) && numericCgpa > 0;
  const meetsCgpa = !hasCgpa || !job.minCgpa || numericCgpa >= job.minCgpa;

  return (
    <div className="p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex items-start gap-4">
        <div
          className="w-12 h-12 rounded-[8px] text-white font-bold text-sm flex items-center justify-center shrink-0"
          style={{ backgroundColor: job.companyColor }}
        >
          {job.companyInitials}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono-code font-semibold text-[#0A66C2] dark:text-[#378FE9]">
              {job.driveCode || 'JR-DRIVE'}
            </span>
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#057642]/10 text-[#057642] text-[10px] font-semibold">
              <span className="relative flex h-2 w-2">
                <span className="animate-beacon absolute inline-flex h-full w-full rounded-full bg-[#057642]" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#057642]" />
              </span>
              Open on JobReady
            </span>
          </div>
          <h2 className="text-lg font-bold leading-snug mt-0.5">{job.title}</h2>
          <div className="text-xs font-medium text-[#191919] dark:text-[#E9ECEF] mt-0.5 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-[#65676B]" />
            <span>{job.company}</span>
            <span className="text-[#65676B]">•</span>
            <MapPin className="w-3.5 h-3.5 text-[#65676B]" />
            <span>{job.location}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs text-[#65676B] dark:text-[#9AA0A6]">
            <span className="font-semibold text-[#191919] dark:text-[#E9ECEF] flex items-center gap-1">
              <IndianRupee className="w-3.5 h-3.5 text-[#65676B]" />
              {job.salary}
            </span>
            <span>{job.jobType} ({job.remote})</span>
            {job.deadline && (
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                Deadline: {job.deadline}
              </span>
            )}
            <span className="flex items-center gap-1">
              <Users className="w-3.5 h-3.5" />
              {job.applicants} applied
            </span>
          </div>
        </div>
      </div>

      {/* Superset Eligibility Strip + Apply Actions */}
      <div className="p-3.5 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <ShieldCheck
              className={`w-4 h-4 shrink-0 ${meetsCgpa ? 'text-[#057642]' : 'text-[#B24020]'}`}
            />
            <span className="font-semibold text-[#191919] dark:text-[#E9ECEF]">
              {meetsCgpa ? 'Eligible for this drive' : `Requires Min ${job.minCgpa} CGPA`}
            </span>
          </div>
          <span className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
            {job.eligibility || 'All eligible registered candidates'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {appliedInfo ? (
            <>
              <div className="px-3.5 py-2 rounded-[6px] bg-[#057642]/10 border border-[#057642]/30 text-[#057642] text-xs font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                Applied • {appliedInfo.status}
              </div>
              <button
                type="button"
                onClick={onGoTrack}
                className="px-4 py-2 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold hover:bg-[#004182] flex items-center gap-1"
              >
                Track in Superset Tracker
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenApply}
              className="px-5 py-2 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold hover:bg-[#004182] transition-colors"
            >
              Apply on JobReady
            </button>
          )}

          <button
            type="button"
            onClick={onToggleSave}
            className={`px-3.5 py-2 rounded-[6px] border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              isSaved
                ? 'border-[#0A66C2] text-[#0A66C2] bg-[#0A66C2]/5'
                : 'border-[#E0DFDC] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23] text-[#191919] dark:text-[#E9ECEF] hover:border-[#191919]'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
            {isSaved ? 'Saved' : 'Save drive'}
          </button>
        </div>
      </div>

      {/* Skill Match & Missing Skill Action */}
      <div className="p-4 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold">Skill Fit Breakdown</h3>
            <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
              Computed against required skills for this placement drive
            </p>
          </div>
          <div
            className={`px-2.5 py-1 rounded-[6px] text-xs font-bold ${
              match.percent >= 65
                ? 'bg-[#057642]/10 text-[#057642]'
                : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
            }`}
          >
            {match.percent}% skill match
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <div className="font-semibold text-[#057642] mb-1.5">
              Matched skills ({match.matched.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {match.matched.length === 0 ? (
                <span className="text-[#65676B]">No matched skills yet</span>
              ) : (
                match.matched.map((s) => (
                  <span
                    key={s}
                    className="px-2 py-0.5 rounded-[6px] bg-[#057642]/10 text-[#057642] font-medium"
                  >
                    {s}
                  </span>
                ))
              )}
            </div>
          </div>

          <div>
            <div className="font-semibold text-[#B24020] mb-1.5">
              Missing skills ({match.missing.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {match.missing.length === 0 ? (
                <span className="text-[#057642] font-medium">All required skills matched</span>
              ) : (
                match.missing.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => onAddSkill(s)}
                    title={`Click to add ${s} to your profile`}
                    className="px-2 py-0.5 rounded-[6px] bg-[#B24020]/10 text-[#B24020] font-medium inline-flex items-center gap-1 hover:bg-[#B24020]/20"
                  >
                    <span>{s}</span>
                    <Plus className="w-3 h-3" />
                  </button>
                ))
              )}
            </div>
            {match.missing.length > 0 && (
              <button
                type="button"
                onClick={onPracticeMissing}
                className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#0A66C2] dark:text-[#378FE9] hover:underline"
              >
                <BookOpen className="w-3 h-3" />
                Practice to bridge missing skills
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Superset Hiring Workflow */}
      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Hiring Workflow</h3>
        <div className="flex flex-wrap items-center gap-1.5">
          {stages.map((stage, idx) => (
            <React.Fragment key={stage}>
              <span className="px-2.5 py-1 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/50 dark:bg-[#111315] text-[11px] font-medium">
                {idx + 1}. {stage}
              </span>
              {idx < stages.length - 1 && (
                <ChevronRight className="w-3.5 h-3.5 text-[#65676B]" />
              )}
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* About & Responsibilities */}
      <div className="space-y-2">
        <h3 className="text-sm font-semibold">About the role</h3>
        <p className="text-xs sm:text-sm text-[#191919] dark:text-[#E9ECEF] leading-relaxed">
          {job.about}
        </p>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Key Responsibilities</h3>
        <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-[#191919] dark:text-[#E9ECEF]">
          {job.responsibilities.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
