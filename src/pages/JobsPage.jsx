import React, { useState, useEffect, useCallback } from 'react';
import {
  MapPin,
  Briefcase,
  ExternalLink,
  CheckCircle2,
  Sparkles,
  AlertCircle,
  X,
  Building2,
  RefreshCw,
  Crown,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { apiFetch } from '../services/apiClient.js';
import JobPreferencesCard from '../components/student/JobPreferencesCard.jsx';

function JobBadge({ source }) {
  if (source === 'demo') {
    return (
      <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-[10px] font-semibold">
        Sample job (demo)
      </span>
    );
  }
  if (source === 'ai_sample') {
    return (
      <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 text-[10px] font-semibold">
        AI-generated sample
      </span>
    );
  }
  if (source === 'admin') {
    return (
      <span className="px-2 py-0.5 rounded-full bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9] border border-[#0A66C2]/25 text-[10px] font-semibold">
        Admin pick
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-full bg-[#057642]/10 text-[#057642] border border-[#057642]/25 text-[10px] font-semibold">
      Recommended match
    </span>
  );
}

export default function JobsPage() {
  const {
    student,
    studentDashboard,
    batchJobsData,
    appliedJobs,
    applyToJob,
    refreshStudentData,
    jobApplyQuota,
    planId,
    openUpgradeModal,
  } = useApp();

  const prefRoles = studentDashboard?.profile?.preferredRoles || [];
  const prefLocations = studentDashboard?.profile?.preferredLocations || [];
  const aimRole = studentDashboard?.aimProfile?.aimRole || prefRoles[0] || student.targetRole || '';

  const [activeTab, setActiveTab] = useState('recommended'); // 'recommended' | 'admin' | 'applied'
  const [roleTypeFilter, setRoleTypeFilter] = useState('all'); // 'all' | 'internship' | 'fulltime'
  const [aiLoading, setAiLoading] = useState(false);
  const [recommendedJobs, setRecommendedJobs] = useState([]);
  const [statusReason, setStatusReason] = useState('');
  const [curationMeta, setCurationMeta] = useState({ cached: false, tokensUsed: 0 });

  const [applyModalJob, setApplyModalJob] = useState(null);
  const [applyNote, setApplyNote] = useState('');
  const [applying, setApplying] = useState(false);

  const loadRecommendedJobs = useCallback(
    async (override = null) => {
      const qRole = override?.role || aimRole || 'Software Developer';
      const qLocation = override?.location || prefLocations[0] || student.location || 'India';
      setAiLoading(true);
      setStatusReason('');
      try {
        const data = await apiFetch('/api/jobs/search', {
          method: 'POST',
          body: JSON.stringify({
            role: qRole,
            skills: student.skills || [],
            location: qLocation,
          }),
        });
        setRecommendedJobs(Array.isArray(data.jobs) ? data.jobs : []);
        if (data.reasonCode === 'not_configured' || data.configured === false) {
          setStatusReason("Job search isn't configured on this server yet.");
        } else if ((data.jobs || []).length === 0) {
          setStatusReason(
            data.statusMessage || 'No matches yet — try a broader role or city.'
          );
        } else {
          setStatusReason('');
        }
        setCurationMeta({ cached: Boolean(data.cached), tokensUsed: data.tokensUsed || 0 });
      } catch (err) {
        setRecommendedJobs([]);
        setStatusReason(err?.message || 'Could not load job recommendations right now.');
      } finally {
        setAiLoading(false);
      }
    },
    [aimRole, prefLocations, student.location, student.skills]
  );

  useEffect(() => {
    refreshStudentData();
  }, [refreshStudentData]);

  useEffect(() => {
    loadRecommendedJobs();
  }, [aimRole, prefLocations[0], student.location]);

  const handleConfirmApply = async (e) => {
    e.preventDefault();
    if (!applyModalJob) return;
    setApplying(true);
    try {
      await applyToJob(applyModalJob, applyNote);
      setApplyModalJob(null);
      setApplyNote('');
    } catch (err) {
      if (err?.status === 403 || err?.data?.jobLimitReached) {
        setApplyModalJob(null);
        openUpgradeModal('jobs_locked', 'pro_400');
      }
    } finally {
      setApplying(false);
    }
  };

  const matchesRoleType = (job) => {
    if (roleTypeFilter === 'all') return true;
    const text = `${job?.title || ''} ${job?.jobType || ''} ${job?.description || ''}`.toLowerCase();
    const isIntern = /\bintern\b|\binternship\b/.test(text);
    return roleTypeFilter === 'internship' ? isIntern : !isIntern;
  };

  const filteredRecommendedJobs = recommendedJobs.filter(matchesRoleType);
  const adminPicks = (batchJobsData?.adminPicks || []).filter(matchesRoleType);
  const sampleDemoJob = batchJobsData?.sampleJob || (batchJobsData?.adminPicks || []).find((j) => j.source === 'demo') || null;

  const renderJobCard = (job) => {
    if (!job) return null;
    const existingApp = appliedJobs[job.id];
    const isApplied = Boolean(existingApp);

    return (
      <div
        key={job.id}
        className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] p-4 space-y-3"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-[#191919] dark:text-[#E9ECEF]">{job.title}</h3>
              <JobBadge source={job.source} />
              {typeof job.matchScore === 'number' && (
                <span className="px-2 py-0.5 rounded-full bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9] text-[10px] font-bold">
                  {job.matchScore}% match
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#65676B] dark:text-[#9AA0A6]">
              <span className="inline-flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5" />
                {job.company}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" />
                {job.location}
              </span>
              {job.salary && <span>{job.salary}</span>}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {job.applyUrl && (
              <a
                href={job.applyUrl}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-[8px] border border-[#0A66C2] text-[#0A66C2] dark:text-[#378FE9] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#0A66C2]/5"
              >
                <span>Open Listing</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <button
              type="button"
              onClick={() => setApplyModalJob(job)}
              className={`px-3 py-1.5 rounded-[8px] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                isApplied
                  ? 'bg-[#057642]/10 text-[#057642] border border-[#057642]/30'
                  : 'bg-[#0A66C2] hover:bg-[#004182] text-white'
              }`}
            >
              {isApplied ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{existingApp.status === 'demo' ? 'Applied (demo)' : 'Applied'}</span>
                </>
              ) : (
                <span>Apply</span>
              )}
            </button>
          </div>
        </div>

        <p className="text-xs text-[#191919] dark:text-[#E9ECEF] leading-relaxed">
          {job.description}
        </p>

        {job.whyMatches && (
          <div className="p-2.5 rounded-[8px] bg-[#057642]/[0.06] border border-[#057642]/20 text-xs text-[#057642]">
            <Sparkles className="w-3.5 h-3.5 inline mr-1.5" />
            <strong>Why it matches you:</strong> {job.whyMatches}
          </div>
        )}

        {(job.missingSkills?.length > 0 || job.requiredSkills?.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {(job.requiredSkills || []).map((skill) => (
              <span
                key={skill}
                className="px-2 py-0.5 rounded-full bg-[#F3F5F8] dark:bg-[#252A30] text-[11px] font-medium"
              >
                {skill}
              </span>
            ))}
            {(job.missingSkills || []).map((skill) => (
              <span
                key={`miss-${skill}`}
                className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-800 dark:text-amber-300 text-[11px] font-medium"
              >
                Missing: {skill}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-5xl mx-auto px-4 lg:px-6 py-5 space-y-4">
      {/* Header & Tabs */}
      <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-bold">Jobs &amp; Internships</h1>
            <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
              Live AI-ranked openings &amp; internships matched to your aim role + curated admin picks
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-[#F3F5F8] dark:bg-[#252A30] p-1 rounded-[8px]">
            <button
              type="button"
              onClick={() => setActiveTab('recommended')}
              className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold cursor-pointer ${
                activeTab === 'recommended'
                  ? 'bg-white dark:bg-[#1B1F23] text-[#0A66C2] dark:text-[#378FE9] shadow-xs'
                  : 'text-[#65676B] dark:text-[#9AA0A6]'
              }`}
            >
              Recommended ({filteredRecommendedJobs.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold cursor-pointer ${
                activeTab === 'admin'
                  ? 'bg-white dark:bg-[#1B1F23] text-[#0A66C2] dark:text-[#378FE9] shadow-xs'
                  : 'text-[#65676B] dark:text-[#9AA0A6]'
              }`}
            >
              Admin picks ({adminPicks.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('applied')}
              className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold cursor-pointer ${
                activeTab === 'applied'
                  ? 'bg-white dark:bg-[#1B1F23] text-[#057642] shadow-xs'
                  : 'text-[#65676B] dark:text-[#9AA0A6]'
              }`}
            >
              Applied ({Object.keys(appliedJobs).length})
            </button>
          </div>
        </div>

        {/* Monthly Application Quota + Internship Filter */}
        <div className="pt-2.5 border-t border-[#E2E8F0] dark:border-[#2D3238] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: 'All Types' },
              { id: 'internship', label: 'Internships' },
              { id: 'fulltime', label: 'Full-time Roles' },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setRoleTypeFilter(pill.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                  roleTypeFilter === pill.id
                    ? 'bg-[#191919] text-white border-[#191919] dark:bg-[#E9ECEF] dark:text-[#191919]'
                    : 'border-[#E0DFDC] dark:border-[#2D3238] text-[#65676B] dark:text-[#9AA0A6]'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-[#F3F5F8] dark:bg-[#252A30] text-[11px] font-semibold text-[#191919] dark:text-[#E9ECEF]">
              Applications left this month: {jobApplyQuota?.remaining ?? 2}/{jobApplyQuota?.limit ?? 2}
            </span>
            {planId !== 'pro_400' && (
              <button
                type="button"
                onClick={() => openUpgradeModal('jobs_locked', 'pro_400')}
                className="px-3 py-1 rounded-full bg-[#0A66C2] hover:bg-[#004182] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Crown className="w-3 h-3 text-amber-300" />
                <span>Unlock 25 Jobs &amp; Internships (₹400/mo)</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Compact Preferences (asked once, inline edit) */}
      <JobPreferencesCard
        initialRoles={prefRoles}
        initialLocations={prefLocations}
        defaultRole={aimRole}
        defaultCity={student.location}
        onSaved={refreshStudentData}
        onSearchNow={(opts) => {
          setActiveTab('recommended');
          loadRecommendedJobs(opts);
        }}
      />

      {/* RECOMMENDED FOR YOU TAB */}
      {activeTab === 'recommended' && (
        <div className="space-y-4">
          {aiLoading && (
            <div className="space-y-3">
              {sampleDemoJob && renderJobCard(sampleDemoJob)}
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] p-4 space-y-2.5 animate-pulse"
                >
                  <div className="h-4 w-1/3 bg-[#E2E8F0] dark:bg-[#2D3238] rounded" />
                  <div className="h-3 w-1/2 bg-[#E2E8F0] dark:bg-[#2D3238] rounded" />
                  <div className="h-3 w-full bg-[#E2E8F0] dark:bg-[#2D3238] rounded" />
                </div>
              ))}
            </div>
          )}

          {!aiLoading && statusReason && (
            <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-semibold text-[#191919] dark:text-[#E9ECEF]">
                    {statusReason}
                  </div>
                  <div className="text-[#65676B] dark:text-[#9AA0A6]">
                    Check the <strong>Admin picks</strong> tab for curated drives in the meantime.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => loadRecommendedJobs()}
                className="px-3.5 py-2 rounded-[8px] bg-[#0A66C2] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {!aiLoading && filteredRecommendedJobs.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-[#65676B] dark:text-[#9AA0A6]">
                <span className="font-semibold text-[#191919] dark:text-[#E9ECEF]">
                  Live Matches ({filteredRecommendedJobs.length})
                </span>
                <div className="flex items-center gap-3">
                  <span>
                    {curationMeta.cached ? 'Cached matches' : `Ranked with ${curationMeta.tokensUsed} tokens`}
                  </span>
                  <button
                    type="button"
                    onClick={() => loadRecommendedJobs()}
                    className="text-[#0A66C2] font-semibold inline-flex items-center gap-1 cursor-pointer hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Refresh
                  </button>
                </div>
              </div>
              {filteredRecommendedJobs.map(renderJobCard)}
            </div>
          )}

          {!aiLoading && filteredRecommendedJobs.length === 0 && sampleDemoJob && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#65676B] dark:text-[#9AA0A6]">
                Sample Job (try Apply)
              </div>
              {renderJobCard(sampleDemoJob)}
            </div>
          )}
        </div>
      )}

      {/* ADMIN PICKS TAB */}
      {activeTab === 'admin' && (
        <div className="space-y-3">
          {adminPicks.length === 0 ? (
            <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] p-10 text-center space-y-2">
              <Briefcase className="w-8 h-8 text-[#65676B] mx-auto" />
              <div className="text-sm font-semibold">No admin picks posted yet</div>
              <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                Curated drives published by your placement team will appear here.
              </p>
            </div>
          ) : (
            adminPicks.map(renderJobCard)
          )}
        </div>
      )}

      {/* APPLIED TAB */}
      {activeTab === 'applied' && (
        <div className="space-y-3">
          {Object.keys(appliedJobs).length === 0 ? (
            <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] p-10 text-center space-y-2">
              <Briefcase className="w-8 h-8 text-[#65676B] mx-auto" />
              <div className="text-sm font-semibold">No applications saved yet</div>
              <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                Apply to a recommended job or an admin pick to track it here.
              </p>
            </div>
          ) : (
            Object.entries(appliedJobs).map(([jobId, app]) => (
              <div
                key={jobId}
                className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] p-4 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <div className="text-sm font-bold">{app.jobTitle || jobId}</div>
                  <div className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                    {app.company} • Applied {app.appliedAt}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                    app.status === 'demo'
                      ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300'
                      : 'bg-[#057642]/10 text-[#057642]'
                  }`}
                >
                  Status: {app.status}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Apply Modal */}
      {applyModalJob && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmApply}
            className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] w-full max-w-md p-5 space-y-4 shadow-2xl animate-modal-in"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold">{applyModalJob.title}</h2>
                <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                  {applyModalJob.company} • {applyModalJob.location}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApplyModalJob(null)}
                className="p-1 text-[#65676B] hover:text-[#191919]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {applyModalJob.source === 'demo' && (
              <div className="p-2.5 rounded-[8px] bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300">
                This is a sample demo job. Submitting saves an application with status{' '}
                <strong>demo</strong>.
              </div>
            )}

            <div>
              <label className="block text-xs font-medium mb-1">Optional note / cover line</label>
              <textarea
                rows={3}
                value={applyNote}
                onChange={(e) => setApplyNote(e.target.value)}
                placeholder="Share a quick note about your fit..."
                className="w-full px-3 py-2 text-xs rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setApplyModalJob(null)}
                className="px-3.5 py-2 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={applying}
                className="px-4 py-2 rounded-[8px] bg-[#0A66C2] text-white text-xs font-semibold cursor-pointer"
              >
                {applying ? 'Saving...' : 'Confirm Application'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
