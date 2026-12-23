import React, { useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
  Lightbulb,
  Tag,
  ExternalLink,
  Wrench,
  Undo2,
  Loader2,
  Plus,
  Coins,
} from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { TextShimmer } from '@/components/ui/text-shimmer';

const SKILLFLOW_URL = 'https://www.skillflowlearning.in/';
export const MAX_AI_FIXES_PER_VERSION = 5;

export default function AtsScoreCard({
  report,
  tokenLog = null,
  fixingIssueId = null,
  isScanning = false,
  onRescan,
  fixCount = 0,
  lastFixDelta = null, // { before, after, label }
  canUndo = false,
  onUndoFix,
  onFixIssue,
  onAddCertificate,
  onAddProjectFromFix,
}) {
  const prefersReducedMotion = useReducedMotion();
  const [metricDrafts, setMetricDrafts] = useState({});
  const [certDraft, setCertDraft] = useState('');
  const [projDraft, setProjDraft] = useState({ title: '', techStack: '', description: '' });
  const [openContentForm, setOpenContentForm] = useState(null); // 'certificate' | 'project' | null

  if (!report) {
    return (
      <div className="p-5 text-center space-y-2 border border-dashed border-[#E0DFDC] dark:border-[#2D3238] rounded-[10px] animate-fade-slide">
        <TrendingUp className="w-7 h-7 text-[#65676B] mx-auto" />
        <div className="text-xs font-semibold">No ATS report yet</div>
        <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
          Fill all required details in the intake form and click &quot;Generate ATS Resume&quot; to get your 100-point ATS breakdown.
        </p>
      </div>
    );
  }

  const score = report.score ?? 0;
  const isStrong = score >= 80;
  const isMid = score >= 65 && score < 80;
  const issues = report.issues || [];
  const remainingFixes = Math.max(0, MAX_AI_FIXES_PER_VERSION - fixCount);

  const badgeClass = isStrong
    ? 'bg-[#057642]/10 text-[#057642] border-[#057642]/30'
    : isMid
      ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
      : 'bg-[#B24020]/10 text-[#B24020] border-[#B24020]/30';

  const barColor = isStrong
    ? 'bg-[#057642]'
    : isMid
      ? 'bg-amber-500'
      : 'bg-[#B24020]';

  const breakdownEntries = Object.entries(report.breakdown || {});
  const totalTokensUsed =
    (tokenLog?.importTokens || 0) +
    (tokenLog?.generateTokens || 0) +
    (tokenLog?.fixTokens || 0);

  const strokeColor = isStrong ? '#057642' : isMid ? '#D97706' : '#B24020';
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-3"
    >
      {(fixingIssueId || isScanning) && (
        <div className="px-3.5 py-2.5 rounded-xl border border-blue-200 bg-blue-50/70 flex items-center gap-2 text-xs">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 shrink-0" />
          <TextShimmer className="text-xs font-semibold [--base-color:#94a3b8] [--base-gradient-color:#2563eb]">
            {isScanning
              ? 'Scanning resume structure & keyword density...'
              : 'Applying AI ATS optimization & re-scoring...'}
          </TextShimmer>
        </div>
      )}
      {/* Main Score Header with Circular Gauge */}
      <div className="p-4 rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="relative w-16 h-16 shrink-0">
              <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                <circle
                  cx="32"
                  cy="32"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  className="text-[#E0DFDC] dark:text-[#2D3238]"
                  strokeWidth="5"
                />
                <motion.circle
                  cx="32"
                  cy="32"
                  r={radius}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  initial={
                    prefersReducedMotion
                      ? { strokeDashoffset: dashOffset }
                      : { strokeDashoffset: circumference }
                  }
                  animate={{ strokeDashoffset: dashOffset }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { duration: 0.9, ease: [0.22, 1, 0.36, 1] }
                  }
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center text-sm font-bold tracking-tight">
                {score}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-medium text-[#65676B] dark:text-[#9AA0A6]">
                ATS Compatibility Score
              </div>
              <div className="flex items-baseline gap-2 mt-0.5 flex-wrap">
                <span className="text-lg font-bold tracking-tight">{score} / 100</span>
                {report.improved && report.initialScore < score && (
                  <span className="px-2 py-0.5 rounded-[4px] bg-[#057642]/10 text-[#057642] text-[10px] font-semibold">
                    +{score - report.initialScore} pts
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onRescan && (
              <motion.button
                type="button"
                whileHover={prefersReducedMotion ? undefined : { scale: 1.02 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                disabled={isScanning}
                onClick={onRescan}
                className="px-3 py-1 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-[11px] font-semibold cursor-pointer disabled:opacity-60"
              >
                {isScanning ? 'Scanning...' : 'Re-Scan Resume'}
              </motion.button>
            )}
            <span
              className={`px-2.5 py-1 rounded-[6px] border text-xs font-semibold inline-flex items-center gap-1 shrink-0 ${badgeClass}`}
            >
              {isStrong ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Strong Fit
                </>
              ) : (
                <>
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {isMid ? 'Can improve' : 'Needs fixes'}
                </>
              )}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
          {typeof report.wordCount === 'number' && (
            <span>
              Length:{' '}
              <span className="font-medium text-[#191919] dark:text-[#E9ECEF]">
                {report.wordCount} words
              </span>{' '}
              (1-page target: 180–520)
            </span>
          )}
          {totalTokensUsed > 0 && (
            <span className="inline-flex items-center gap-1" title="LLM tokens logged for this resume">
              <Coins className="w-3 h-3" />
              {totalTokensUsed.toLocaleString()} tokens
            </span>
          )}
        </div>
      </div>

      {/* Last Fix Before / After + Undo Banner */}
      {lastFixDelta && (
        <div className="p-3 rounded-[8px] border border-[#057642]/30 bg-[#057642]/[0.07] flex items-center justify-between gap-2 animate-fade-slide">
          <div className="text-xs">
            <span className="font-semibold text-[#057642]">
              Score updated: {lastFixDelta.before} → {lastFixDelta.after}
            </span>
            <span className="text-[#65676B] dark:text-[#9AA0A6] ml-1.5">
              ({lastFixDelta.label})
            </span>
          </div>
          {canUndo && (
            <button
              type="button"
              onClick={onUndoFix}
              className="px-2.5 py-1 rounded-full bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] text-[11px] font-semibold inline-flex items-center gap-1 hover:border-[#191919] shrink-0"
            >
              <Undo2 className="w-3 h-3" />
              Undo
            </button>
          )}
        </div>
      )}

      {/* Breakdown Bars */}
      <div className="p-4 rounded-[10px] border border-[#E0DFDC] dark:border-[#2D3238] space-y-2.5">
        <div className="text-xs font-semibold">Score Breakdown</div>
        {breakdownEntries.map(([key, item]) => {
          const pct = item.max > 0 ? Math.round((item.score / item.max) * 100) : 0;
          return (
            <div key={key} className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#191919] dark:text-[#E9ECEF] font-medium">
                  {item.label || key}
                </span>
                <span className="font-semibold text-[#65676B] dark:text-[#9AA0A6]">
                  {item.score}/{item.max}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#F4F2EE] dark:bg-[#252A30] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0A66C2] transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* 80+ Clean State: short "Looks good" + optional minor tips, NO promo */}
      {isStrong ? (
        <div className="p-4 rounded-[10px] border border-[#057642]/30 bg-[#057642]/[0.05] space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#057642]">
            <CheckCircle2 className="w-4 h-4" />
            <span>Looks good — ready for applications</span>
          </div>
          {report.tips?.length > 0 && (
            <ul className="space-y-1">
              {report.tips.slice(0, 3).map((tip, idx) => (
                <li key={idx} className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                  • {tip}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        /* "Fix This" Checklist when score < 80 */
        <div className="p-4 rounded-[10px] border border-[#E0DFDC] dark:border-[#2D3238] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Wrench className="w-3.5 h-3.5 text-[#0A66C2]" />
              <span>Fix This Checklist</span>
            </div>
            <span className="text-[10px] text-[#65676B]">
              {remainingFixes}/{MAX_AI_FIXES_PER_VERSION} AI fixes left
            </span>
          </div>

          {issues.length === 0 ? (
            <p className="text-[11px] text-[#65676B]">No major issues detected.</p>
          ) : (
            <div className="space-y-2.5">
              {issues.map((issue, idx) => {
                const isFixingThis = fixingIssueId === issue.id;
                const metricVal = metricDrafts[issue.id] || '';

                return (
                  <div
                    key={issue.id}
                    style={{ animationDelay: `${idx * 50}ms` }}
                    className="p-3 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315] space-y-2 animate-fade-slide hover:border-[#0A66C2]/50 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="text-xs font-semibold text-[#191919] dark:text-[#E9ECEF]">
                          {issue.title}
                        </div>
                        <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6] leading-snug">
                          {issue.detail}
                        </p>
                      </div>

                      {/* Deterministic or direct wording Fix button */}
                      {issue.fixableWithAI && !issue.requiresUserMetric && (
                        <button
                          type="button"
                          disabled={
                            Boolean(fixingIssueId) ||
                            (issue.kind !== 'deterministic' && remainingFixes <= 0)
                          }
                          onClick={() => onFixIssue?.(issue, '')}
                          className="px-3 py-1 rounded-full bg-[#0A66C2] hover:bg-[#004182] disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                        >
                          {isFixingThis ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin" />
                              Fixing...
                            </>
                          ) : (
                            'Fix'
                          )}
                        </button>
                      )}
                    </div>

                    {/* Real metric input when measurable results are missing */}
                    {issue.requiresUserMetric && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <input
                          type="text"
                          value={metricVal}
                          onChange={(e) =>
                            setMetricDrafts((prev) => ({
                              ...prev,
                              [issue.id]: e.target.value,
                            }))
                          }
                          placeholder={issue.metricPlaceholder || 'Enter your real number (e.g. 200 users, 30% faster)'}
                          className="flex-1 px-2.5 py-1.5 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23]"
                        />
                        <button
                          type="button"
                          disabled={
                            !metricVal.trim() ||
                            Boolean(fixingIssueId) ||
                            remainingFixes <= 0
                          }
                          onClick={() => onFixIssue?.(issue, metricVal.trim())}
                          className="px-3 py-1.5 rounded-full bg-[#0A66C2] hover:bg-[#004182] disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 shrink-0"
                        >
                          {isFixingThis ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin" />
                              Applying...
                            </>
                          ) : (
                            'Apply & Fix'
                          )}
                        </button>
                      </div>
                    )}

                    {/* Missing real content: Add project / certificate input + optional SkillFlow link ONLY here */}
                    {issue.kind === 'content' && (
                      <div className="space-y-2 pt-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenContentForm((cur) =>
                                cur === issue.contentType ? null : issue.contentType
                              )
                            }
                            className="px-2.5 py-1 rounded-full border border-[#0A66C2] text-[#0A66C2] dark:text-[#378FE9] text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-[#0A66C2]/10"
                          >
                            <Plus className="w-3 h-3" />
                            {issue.contentType === 'certificate'
                              ? 'Add certificate'
                              : 'Add project'}
                          </button>

                          <a
                            href={SKILLFLOW_URL}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] text-[#65676B] hover:text-[#0A66C2] inline-flex items-center gap-1 underline"
                          >
                            <span>Build a real {issue.contentType} with SkillFlow Learning</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>

                        {openContentForm === 'certificate' &&
                          issue.contentType === 'certificate' && (
                            <div className="flex gap-2 pt-1">
                              <input
                                type="text"
                                value={certDraft}
                                onChange={(e) => setCertDraft(e.target.value)}
                                placeholder="Certificate name & issuer (e.g. AWS Cloud Practitioner - 2025)"
                                className="flex-1 px-2.5 py-1.5 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23]"
                              />
                              <button
                                type="button"
                                disabled={!certDraft.trim()}
                                onClick={() => {
                                  onAddCertificate?.(certDraft.trim());
                                  setCertDraft('');
                                  setOpenContentForm(null);
                                }}
                                className="px-3 py-1.5 rounded-full bg-[#057642] text-white text-[11px] font-semibold disabled:opacity-50"
                              >
                                Save
                              </button>
                            </div>
                          )}

                        {openContentForm === 'project' &&
                          issue.contentType === 'project' && (
                            <div className="space-y-1.5 pt-1">
                              <input
                                type="text"
                                value={projDraft.title}
                                onChange={(e) =>
                                  setProjDraft((p) => ({ ...p, title: e.target.value }))
                                }
                                placeholder="Real project title"
                                className="w-full px-2.5 py-1.5 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23]"
                              />
                              <input
                                type="text"
                                value={projDraft.techStack}
                                onChange={(e) =>
                                  setProjDraft((p) => ({ ...p, techStack: e.target.value }))
                                }
                                placeholder="Tech stack used"
                                className="w-full px-2.5 py-1.5 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23]"
                              />
                              <textarea
                                rows={2}
                                value={projDraft.description}
                                onChange={(e) =>
                                  setProjDraft((p) => ({ ...p, description: e.target.value }))
                                }
                                placeholder="What you built & measurable outcome..."
                                className="w-full px-2.5 py-1.5 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23]"
                              />
                              <button
                                type="button"
                                disabled={!projDraft.title.trim() || !projDraft.description.trim()}
                                onClick={() => {
                                  onAddProjectFromFix?.(projDraft);
                                  setProjDraft({ title: '', techStack: '', description: '' });
                                  setOpenContentForm(null);
                                }}
                                className="px-3 py-1.5 rounded-full bg-[#057642] text-white text-[11px] font-semibold disabled:opacity-50"
                              >
                                Add to Resume
                              </button>
                            </div>
                          )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Matched & Missing Skills / Keywords */}
      {report.matchedSkills?.length > 0 && (
        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Matched Skills</span>
          </div>
          <motion.div
            initial="hidden"
            animate="show"
            variants={{
              hidden: {},
              show: { transition: { staggerChildren: prefersReducedMotion ? 0 : 0.04 } },
            }}
            className="flex flex-wrap gap-1.5"
          >
            {report.matchedSkills.map((sk) => (
              <motion.span
                key={sk}
                variants={{
                  hidden: prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6, scale: 0.94 },
                  show: { opacity: 1, y: 0, scale: 1 },
                }}
                transition={{ duration: 0.2 }}
                className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-medium"
              >
                ✓ {sk}
              </motion.span>
            ))}
          </motion.div>
        </div>
      )}

      {/* Missing Keywords */}
      <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <Tag className="w-3.5 h-3.5 text-[#0A66C2]" />
          <span>Missing Keywords</span>
        </div>
        {report.missingKeywords?.length > 0 ? (
          <motion.div
            initial="hidden"
            animate="show"
            variants={{
              hidden: {},
              show: {
                transition: { staggerChildren: prefersReducedMotion ? 0 : 0.045 },
              },
            }}
            className="flex flex-wrap gap-1.5"
          >
            {report.missingKeywords.map((kw) => (
              <motion.span
                key={kw}
                variants={{
                  hidden: prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6, scale: 0.94 },
                  show: { opacity: 1, y: 0, scale: 1 },
                }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-medium"
              >
                + {kw}
              </motion.span>
            ))}
          </motion.div>
        ) : (
          <p className="text-[11px] text-[#057642]">
            All key target role keywords are covered in your resume.
          </p>
        )}
      </div>

      {/* Minor Tips when < 80 */}
      {!isStrong && report.tips?.length > 0 && (
        <div className="p-4 rounded-[10px] border border-[#E0DFDC] dark:border-[#2D3238] space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
            <span>Actionable Tips</span>
          </div>
          <ul className="space-y-1.5">
            {report.tips.slice(0, 5).map((tip, idx) => (
              <li
                key={idx}
                className="text-[11px] text-[#65676B] dark:text-[#9AA0A6] leading-snug flex items-start gap-2"
              >
                <span className="font-semibold text-[#0A66C2] shrink-0">{idx + 1}.</span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </motion.div>
  );
}
