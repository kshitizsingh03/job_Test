import React, { useState } from 'react';
import {
  Target,
  RefreshCw,
  Edit3,
  CheckCircle2,
  AlertTriangle,
  BookOpen,
  Lightbulb,
  FileWarning,
  Loader2,
  Sparkles,
  ExternalLink,
  X,
} from 'lucide-react';
import { apiFetch } from '../../services/apiClient.js';

function PriorityBadge({ priority = 'medium' }) {
  const p = String(priority).toLowerCase();
  if (p === 'high') {
    return (
      <span className="px-2 py-0.5 rounded-full bg-[#B24020]/12 text-[#B24020] text-[10px] font-bold uppercase">
        High
      </span>
    );
  }
  if (p === 'low') {
    return (
      <span className="px-2 py-0.5 rounded-full bg-[#0A66C2]/10 text-[#0A66C2] text-[10px] font-bold uppercase">
        Low
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-bold uppercase">
      Medium
    </span>
  );
}

export default function GapReportCard({ aimProfile, gapReport, onUpdated }) {
  const [refreshing, setRefreshing] = useState(false);
  const [changeOpen, setChangeOpen] = useState(false);
  const [nextAim, setNextAim] = useState(aimProfile?.aimRole || gapReport?.aimRole || '');
  const [suggestedChips, setSuggestedChips] = useState([]);
  const [chipsLoading, setChipsLoading] = useState(false);
  const [error, setError] = useState('');

  const activeAim = aimProfile?.aimRole || gapReport?.aimRole || 'Not set yet';
  const readiness = gapReport?.readinessScore ?? 0;

  const openChangeModal = async () => {
    setNextAim(activeAim === 'Not set yet' ? '' : activeAim);
    setError('');
    setChangeOpen(true);
    setChipsLoading(true);
    try {
      const res = await apiFetch('/api/student/aim-suggestions', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setSuggestedChips(res.suggestedRoles || []);
    } catch {
      setSuggestedChips([]);
    } finally {
      setChipsLoading(false);
    }
  };

  const handleRegenerate = async (customAim = null, bypassCache = true) => {
    const chosenAim = String(customAim ?? activeAim).trim();
    if (!chosenAim || chosenAim === 'Not set yet') return;
    setError('');
    setRefreshing(true);
    try {
      await apiFetch('/api/student/gap-report/refresh', {
        method: 'POST',
        body: JSON.stringify({
          aimRole: chosenAim,
          bypassCache,
        }),
      });
      setChangeOpen(false);
      await onUpdated?.();
    } catch (err) {
      setError(err?.message || 'Could not refresh your gap report right now.');
    } finally {
      setRefreshing(false);
    }
  };

  if (!gapReport) {
    return (
      <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Target className="w-5 h-5 text-[#0A66C2]" />
            <h2 className="text-sm font-bold">Your Aim &amp; AI Gap Report</h2>
          </div>
          <button
            type="button"
            onClick={openChangeModal}
            className="px-3 py-1.5 rounded-[8px] bg-[#0A66C2] text-white text-xs font-semibold cursor-pointer"
          >
            Set Aim &amp; Analyze
          </button>
        </div>
        <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
          Choose your dream role to generate your honest readiness score, missing skills, project ideas, and 4-week action plan.
        </p>
      </div>
    );
  }

  const missingSkills = gapReport.missingSkills || [];
  const strengths = gapReport.strengths || [];
  const missingExp = gapReport.missingExperienceOrProjects || {};
  const resumeImprovements = gapReport.resumeImprovements || [];
  const skillFlow = gapReport.skillFlowSuggestion;

  return (
    <section className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#E2E8F0] dark:border-[#2D3238]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Target className="w-4 h-4 text-[#0A66C2]" />
            <span className="text-xs font-semibold uppercase tracking-wider text-[#65676B] dark:text-[#9AA0A6]">
              Aim Role
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9] text-xs font-bold">
              {activeAim}
            </span>
          </div>
          <div className="flex items-baseline gap-2 pt-1">
            <span className="text-2xl font-bold text-[#191919] dark:text-[#E9ECEF]">
              {readiness}/100
            </span>
            <span className="px-2 py-0.5 rounded bg-[#F3F5F8] dark:bg-[#252A30] text-[10px] font-semibold text-[#65676B] dark:text-[#9AA0A6]">
              AI estimate
            </span>
          </div>
          <p className="text-xs text-[#65676B] dark:text-[#9AA0A6] leading-relaxed max-w-2xl">
            {gapReport.readinessExplanation}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openChangeModal}
            disabled={refreshing}
            className="px-3 py-1.5 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#0A66C2] cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Change aim</span>
          </button>
          <button
            type="button"
            onClick={() => handleRegenerate(activeAim, true)}
            disabled={refreshing}
            className="px-3 py-1.5 rounded-[8px] bg-[#0A66C2] hover:bg-[#004182] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {refreshing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>{refreshing ? 'Refreshing...' : 'Refresh report'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-[8px] bg-[#B24020]/10 border border-[#B24020]/30 text-xs text-[#B24020]">
          {error}
        </div>
      )}

      {/* Strengths */}
      {strengths.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-xs font-bold text-[#057642] flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            <span>What Already Fits Your Aim</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {strengths.map((st, idx) => (
              <span
                key={idx}
                className="px-2.5 py-1 rounded-[6px] bg-[#057642]/10 text-[#057642] text-xs font-medium"
              >
                ✓ {st}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Missing Skills */}
      <div className="space-y-2">
        <div className="text-xs font-bold text-[#191919] dark:text-[#E9ECEF] flex items-center gap-1.5">
          <AlertTriangle className="w-4 h-4 text-amber-600" />
          <span>Missing Skills &amp; How to Learn Them</span>
        </div>
        {missingSkills.length === 0 ? (
          <div className="p-3 rounded-[8px] bg-[#057642]/[0.06] text-xs text-[#057642]">
            No major skill gaps flagged for {activeAim}. Keep sharpening your projects and interview prep.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {missingSkills.map((ms, idx) => (
              <div
                key={idx}
                className="p-3 rounded-[8px] border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#191919] dark:text-[#E9ECEF]">
                    {ms.skill}
                  </span>
                  <PriorityBadge priority={ms.priority} />
                </div>
                {ms.whyMatters && (
                  <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">{ms.whyMatters}</p>
                )}
                {ms.howToLearn && (
                  <p className="text-[11px] text-[#0A66C2] dark:text-[#378FE9] font-medium">
                    Learn: {ms.howToLearn}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Missing Projects / Certifications / Experience */}
      {(missingExp.summary || (missingExp.projectIdeas || []).length > 0) && (
        <div className="p-3.5 rounded-[10px] border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] space-y-2.5">
          <div className="text-xs font-bold flex items-center gap-1.5">
            <Lightbulb className="w-4 h-4 text-[#0A66C2]" />
            <span>Projects, Certifications &amp; Experience Gaps</span>
          </div>
          {missingExp.summary && (
            <p className="text-xs text-[#191919] dark:text-[#E9ECEF]">{missingExp.summary}</p>
          )}
          {(missingExp.projectIdeas || []).length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {missingExp.projectIdeas.map((proj, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-[8px] bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] space-y-1"
                >
                  <div className="text-xs font-bold">{proj.title}</div>
                  <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                    {proj.description}
                  </p>
                  {(proj.tools || []).length > 0 && (
                    <div className="text-[10px] font-semibold text-[#0A66C2]">
                      Tools: {proj.tools.join(', ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {(missingExp.missingCertifications || []).length > 0 && (
            <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
              <strong>Helpful certifications:</strong> {missingExp.missingCertifications.join(', ')}
            </div>
          )}
        </div>
      )}

      {/* Resume Improvements (only when resume uploaded/built) */}
      {resumeImprovements.length > 0 && (
        <div className="p-3.5 rounded-[10px] border border-amber-500/30 bg-amber-500/[0.05] space-y-1.5">
          <div className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
            <FileWarning className="w-4 h-4" />
            <span>Resume Improvements (ATS Checks)</span>
          </div>
          <ul className="space-y-1 text-xs text-[#191919] dark:text-[#E9ECEF]">
            {resumeImprovements.map((item, idx) => (
              <li key={idx}>• {item}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Single soft SkillFlow course recommendation only when a real gap fits */}
      {skillFlow?.recommended && skillFlow?.reason && (
        <div className="p-4 rounded-[10px] border border-[#0A66C2]/25 bg-[#0A66C2]/[0.04] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#0A66C2] shrink-0" />
              <span className="text-xs font-bold text-[#191919] dark:text-[#E9ECEF]">
                Recommended SkillFlow Course
                {skillFlow.courseTitle ? `: ${skillFlow.courseTitle}` : ''}
              </span>
            </div>
            {skillFlow.courseTitle && (
              <span className="px-2 py-0.5 rounded-full bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9] text-[10px] font-semibold">
                Matches your gaps
              </span>
            )}
          </div>

          <p className="text-xs text-[#191919] dark:text-[#E9ECEF] leading-relaxed">
            {skillFlow.reason}
          </p>

          {Array.isArray(skillFlow.coveredGaps) && skillFlow.coveredGaps.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[#65676B] dark:text-[#9AA0A6]">
                Covers:
              </span>
              {skillFlow.coveredGaps.map((gap) => (
                <span
                  key={gap}
                  className="px-2 py-0.5 rounded-full bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] text-[11px] font-medium text-[#191919] dark:text-[#E9ECEF]"
                >
                  {gap}
                </span>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
              {skillFlow.highlights ||
                'Mentor-led hybrid classes • Real-world projects • Verifiable certificate'}
            </span>
            <a
              href={skillFlow.url || 'https://www.skillflowlearning.in/'}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-semibold transition-colors shrink-0"
            >
              <span>Explore {skillFlow.courseTitle || 'SkillFlow Learning'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      )}

      {/* Change Aim Modal */}
      {changeOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Change Aim Job"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleRegenerate(nextAim, true);
            }}
            className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] w-full max-w-md p-5 space-y-4 shadow-2xl animate-modal-in"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#0A66C2]" />
                <span>Change Aim Job</span>
              </h3>
              <button
                type="button"
                onClick={() => setChangeOpen(false)}
                className="p-1 text-[#65676B] hover:text-[#191919] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {chipsLoading ? (
              <div className="text-xs text-[#65676B] flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Loading AI suggestions...
              </div>
            ) : (
              suggestedChips.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {suggestedChips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setNextAim(chip)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer ${
                        nextAim.toLowerCase() === chip.toLowerCase()
                          ? 'bg-[#0A66C2] text-white border-[#0A66C2]'
                          : 'border-[#E0DFDC] dark:border-[#2D3238] hover:border-[#0A66C2]'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )
            )}

            <div>
              <label className="block text-xs font-semibold mb-1">Dream Role *</label>
              <input
                type="text"
                required
                value={nextAim}
                onChange={(e) => setNextAim(e.target.value)}
                placeholder="e.g. Full Stack Developer"
                className="w-full px-3 py-2 text-xs rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setChangeOpen(false)}
                className="px-3.5 py-2 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={refreshing || !nextAim.trim()}
                className="px-4 py-2 rounded-[8px] bg-[#0A66C2] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {refreshing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Update Aim &amp; Regenerate</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
