import React, { useState, useEffect, useCallback } from 'react';
import {
  MapPin,
  Briefcase,
  ExternalLink,
  CheckCircle2,
  Sparkles,
  AlertCircle,
  X,
  Calendar,
  Building2,
  RefreshCw,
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
        Admin curated
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-full bg-[#057642]/10 text-[#057642] border border-[#057642]/25 text-[10px] font-semibold">
      Live Adzuna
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
  } = useApp();

  const prefRoles = studentDashboard?.profile?.preferredRoles || [];
  const prefLocations = studentDashboard?.profile?.preferredLocations || [];

  const [activeTab, setActiveTab] = useState('ai'); // 'ai' | 'batch1' | 'batch2' | 'applied'
  const [aiLoading, setAiLoading] = useState(false);
  const [aiCuratedJobs, setAiCuratedJobs] = useState([]);
  const [curationMessage, setCurationMessage] = useState('');
  const [curationMeta, setCurationMeta] = useState({ cached: false, tokensUsed: 0 });

  const [applyModalJob, setApplyModalJob] = useState(null);
  const [applyNote, setApplyNote] = useState('');
  const [applying, setApplying] = useState(false);

  const loadAiCuratedJobs = useCallback(
    async (override = null) => {
      const qRole = override?.role || prefRoles[0] || student.targetRole || 'Software Developer';
      const qLocation = override?.location || prefLocations[0] || student.location || 'India';
      setAiLoading(true);
      setCurationMessage('');
      try {
        const data = await apiFetch('/api/jobs/search', {
          method: 'POST',
          body: JSON.stringify({
            role: qRole,
            skills: student.skills || [],
            location: qLocation,
          }),
        });
        setAiCuratedJobs(Array.isArray(data.jobs) ? data.jobs : []);
        setCurationMessage(data.statusMessage || '');
        setCurationMeta({ cached: Boolean(data.cached), tokensUsed: data.tokensUsed || 0 });
      } catch (err) {
        setAiCuratedJobs([]);
        setCurationMessage(err?.message || 'Showing curated admin & sample openings for your profile.');
      } finally {
        setAiLoading(false);
      }
    },
    [prefRoles, prefLocations, student.targetRole, student.location, student.skills]
  );

  useEffect(() => {
    refreshStudentData();
  }, [refreshStudentData]);

  useEffect(() => {
    loadAiCuratedJobs();
  }, [prefRoles[0], prefLocations[0], student.targetRole]);

  const handleConfirmApply = async (e) => {
    e.preventDefault();
    if (!applyModalJob) return;
    setApplying(true);
    try {
      await applyToJob(applyModalJob, applyNote);
      setApplyModalJob(null);
      setApplyNote('');
    } finally {
      setApplying(false);
    }
  };

  const batch1Posts = batchJobsData?.batch1 || [];
  const batch2Posts = batchJobsData?.batch2 || [];
  const sampleDemoJob = batchJobsData?.sampleJob || batch1Posts.find((j) => j.source === 'demo') || {
    id: 'job-batch1-demo',
    title: 'Junior Software Engineer (Demo Drive)',
    company: 'SkillFlow Partner Labs',
    location: 'Bengaluru, India',
    salary: 'INR 6.0 - 8.0 LPA',
    description: 'Sample job (demo) card while live listings load or when Adzuna is unavailable.',
    requiredSkills: ['JavaScript', 'React', 'Node.js', 'SQL'],
    source: 'demo',
  };

  const renderJobCard = (job) => {
    const existingApp = appliedJobs[job.id];
    const isApplied = Boolean(existingApp);

    return (
      <div
        key={job.id}
        className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-4 space-y-3"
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
                className="px-3 py-1.5 rounded-[6px] border border-[#0A66C2] text-[#0A66C2] dark:text-[#378FE9] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#0A66C2]/5"
              >
                <span>Open Listing</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <button
              type="button"
              onClick={() => setApplyModalJob(job)}
              className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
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
          <div className="p-2.5 rounded-[6px] bg-[#057642]/[0.06] border border-[#057642]/20 text-xs text-[#057642]">
            <Sparkles className="w-3.5 h-3.5 inline mr-1.5" />
            <strong>Why this matches you:</strong> {job.whyMatches}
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
      {/* Header & Batch Tabs */}
      <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-bold">AI &amp; Admin Curated Jobs</h1>
          <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
            Jobs matched by AI to your resume &amp; dream roles + Admin placement batch drives
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-[#F3F5F8] dark:bg-[#252A30] p-1 rounded-[8px]">
          <button
            type="button"
            onClick={() => setActiveTab('ai')}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold cursor-pointer ${
              activeTab === 'ai'
                ? 'bg-white dark:bg-[#1B1F23] text-[#0A66C2] dark:text-[#378FE9] shadow-xs'
                : 'text-[#65676B] dark:text-[#9AA0A6]'
            }`}
          >
            AI Matched ({aiCuratedJobs.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('batch1')}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold cursor-pointer ${
              activeTab === 'batch1'
                ? 'bg-white dark:bg-[#1B1F23] text-[#0A66C2] dark:text-[#378FE9] shadow-xs'
                : 'text-[#65676B] dark:text-[#9AA0A6]'
            }`}
          >
            Admin Batch 1 ({batch1Posts.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('batch2')}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold cursor-pointer ${
              activeTab === 'batch2'
                ? 'bg-white dark:bg-[#1B1F23] text-[#0A66C2] dark:text-[#378FE9] shadow-xs'
                : 'text-[#65676B] dark:text-[#9AA0A6]'
            }`}
          >
            Admin Batch 2 ({batch2Posts.length})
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

      {/* Job Preferences (Role 1, Role 2, Location 1, Location 2 + 12h curation) */}
      <JobPreferencesCard
        initialRoles={prefRoles}
        initialLocations={prefLocations}
        requestedAt={studentDashboard?.profile?.jobSearchRequestedAt}
        defaultRole={student.targetRole}
        defaultCity={student.location}
        onSaved={refreshStudentData}
        onSearchNow={(opts) => {
          setActiveTab('ai');
          loadAiCuratedJobs(opts);
        }}
      />

      {/* AI + ADMIN CURATED JOBS TAB (No manual job search bar) */}
      {activeTab === 'ai' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#65676B] dark:text-[#9AA0A6]">
              Curated automatically from your Dream Roles, Preferred Locations, and Admin Batch Drives.
            </span>
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => loadAiCuratedJobs()}
              className="px-3 py-1.5 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#0A66C2] cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${aiLoading ? 'animate-spin' : ''}`} />
              <span>{aiLoading ? 'Refreshing...' : 'Refresh AI Matches'}</span>
            </button>
          </div>

          {aiLoading && (
            <div className="space-y-3">
              {renderJobCard(sampleDemoJob)}
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-4 space-y-2.5 animate-pulse"
                >
                  <div className="h-4 w-1/3 bg-[#E2E8F0] dark:bg-[#2D3238] rounded" />
                  <div className="h-3 w-1/2 bg-[#E2E8F0] dark:bg-[#2D3238] rounded" />
                  <div className="h-3 w-full bg-[#E2E8F0] dark:bg-[#2D3238] rounded" />
                </div>
              ))}
            </div>
          )}

          {!aiLoading && curationMessage && (
            <div className="p-3.5 rounded-[8px] border border-[#0A66C2]/25 bg-[#0A66C2]/[0.04] text-xs text-[#191919] dark:text-[#E9ECEF] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0A66C2] shrink-0" />
              <span>{curationMessage}</span>
            </div>
          )}

          {!aiLoading && aiCuratedJobs.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-[#65676B] dark:text-[#9AA0A6]">
                <span className="font-semibold text-[#191919] dark:text-[#E9ECEF]">
                  AI Matched Listings ({aiCuratedJobs.length})
                </span>
                <span>
                  {curationMeta.cached ? 'Cached AI matches' : `Ranked with ${curationMeta.tokensUsed} tokens`}
                </span>
              </div>
              {aiCuratedJobs.map(renderJobCard)}
            </div>
          )}

          {!aiLoading && aiCuratedJobs.length === 0 && (
            <div className="space-y-3">
              <div className="text-xs font-semibold text-[#65676B] dark:text-[#9AA0A6]">
                Admin &amp; AI Sample Openings for Your Batch
              </div>
              {batch1Posts.map(renderJobCard)}
            </div>
          )}
        </div>
      )}

      {/* ADMIN BATCH 1 TAB */}
      {activeTab === 'batch1' && (
        <div className="space-y-3">
          <div className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
            Admin-managed Batch 1 (Nov) placement drives
          </div>
          {batch1Posts.map(renderJobCard)}
        </div>
      )}

      {/* BATCH 2 TAB */}
      {activeTab === 'batch2' && (
        <div className="space-y-3">
          {batch2Posts.length === 0 ? (
            <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-10 text-center space-y-2">
              <Calendar className="w-8 h-8 text-[#0A66C2] mx-auto" />
              <div className="text-sm font-semibold">Jobs will be posted in Dec</div>
              <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                Placement admins will publish Batch 2 drives here once open. Check Batch 1 in the meantime.
              </p>
            </div>
          ) : (
            batch2Posts.map(renderJobCard)
          )}
        </div>
      )}

      {/* APPLIED TAB */}
      {activeTab === 'applied' && (
        <div className="space-y-3">
          {Object.keys(appliedJobs).length === 0 ? (
            <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-10 text-center space-y-2">
              <Briefcase className="w-8 h-8 text-[#65676B] mx-auto" />
              <div className="text-sm font-semibold">No applications saved yet</div>
              <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                Apply to a live Adzuna job, an admin drive, or the sample demo job to track it here.
              </p>
            </div>
          ) : (
            Object.entries(appliedJobs).map(([jobId, app]) => (
              <div
                key={jobId}
                className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-4 flex flex-wrap items-center justify-between gap-2"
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
            className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] w-full max-w-md p-5 space-y-4 shadow-2xl"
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
              <div className="p-2.5 rounded-[6px] bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300">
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
                className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setApplyModalJob(null)}
                className="px-3.5 py-2 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={applying}
                className="px-4 py-2 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold cursor-pointer"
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
