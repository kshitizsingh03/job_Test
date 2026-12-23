import React, { useState, useEffect } from 'react';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  ArrowRight,
  Wrench,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import JobPreferencesCard from './JobPreferencesCard.jsx';

export default function ResumeAnalysisModal({
  open,
  analysis,
  defaultCity = '',
  onClose,
  onFixDetails,
  onPreferencesSaved,
}) {
  const [step, setStep] = useState('review'); // 'review' | 'preferences'
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open || !analysis) return;
    setStep(analysis.hasGaps ? 'review' : 'preferences');
  }, [open, analysis]);

  const {
    atsScore = 0,
    hasGaps = false,
    personalizedFit = '',
    projectReview = null,
    suggestedRoles = [],
    skillsHave = [],
    missingSkills = [],
    whatToDo = [],
    aiSuggestions = [],
  } = analysis || {};

  return (
    <AnimatePresence>
      {open && analysis && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Resume AI Analysis"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[4px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 420, damping: 32 }
            }
            className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[14px] w-full max-w-2xl shadow-2xl overflow-hidden my-auto"
          >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#2D3238] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                atsScore >= 80
                  ? 'bg-[#057642]/15 text-[#057642]'
                  : atsScore >= 65
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'bg-[#B24020]/15 text-[#B24020]'
              }`}
            >
              ATS Score: {atsScore}/100
            </span>
            <h2 className="text-sm font-bold text-[#191919] dark:text-[#E9ECEF]">
              {step === 'review' && hasGaps
                ? 'What You Need To Do'
                : 'Dream Job Roles & Locations'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 text-[#65676B] hover:text-[#191919] dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* AI Suggestions Strip */}
          {(personalizedFit || aiSuggestions.length > 0 || skillsHave.length > 0) && (
            <div className="p-3.5 rounded-[8px] border border-[#0A66C2]/25 bg-[#0A66C2]/[0.04] space-y-2.5">
              <div className="text-xs font-semibold text-[#0A66C2] dark:text-[#378FE9] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Personalized AI Review for Your Resume</span>
              </div>
              {personalizedFit && (
                <p className="text-xs text-[#191919] dark:text-[#E9ECEF] leading-relaxed font-medium">
                  {personalizedFit}
                </p>
              )}
              {skillsHave.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {skillsHave.slice(0, 8).map((sk) => (
                    <span
                      key={sk}
                      className="px-2 py-0.5 rounded-full bg-[#057642]/12 text-[#057642] text-[10px] font-semibold"
                    >
                      ✓ {sk}
                    </span>
                  ))}
                </div>
              )}
              {aiSuggestions.length > 0 && (
                <ul className="space-y-1 text-xs text-[#191919] dark:text-[#E9ECEF]">
                  {aiSuggestions.map((tip, i) => (
                    <li key={i}>• {tip}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Project Quality & Real-World Project Audit */}
          {projectReview && (
            <div
              className={`p-3.5 rounded-[8px] border space-y-2 ${
                projectReview.status === 'strong'
                  ? 'border-[#057642]/30 bg-[#057642]/[0.05]'
                  : 'border-amber-500/35 bg-amber-500/[0.06]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-xs font-bold ${
                    projectReview.status === 'strong'
                      ? 'text-[#057642]'
                      : 'text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {projectReview.headline}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/70 dark:bg-black/20">
                  {projectReview.status === 'strong'
                    ? 'Strong Projects'
                    : projectReview.status === 'missing'
                      ? 'No Projects Yet'
                      : 'Improvements Recommended'}
                </span>
              </div>
              <p className="text-xs text-[#191919] dark:text-[#E9ECEF] leading-relaxed">
                {projectReview.feedback}
              </p>
              {Array.isArray(projectReview.suggestedRealWorldProjects) &&
                projectReview.suggestedRealWorldProjects.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-semibold text-[#65676B] dark:text-[#9AA0A6]">
                      AI Mentor Recommended Real-World Projects for You:
                    </div>
                    {projectReview.suggestedRealWorldProjects.map((proj, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-[6px] bg-white/80 dark:bg-[#111315]/70 border border-[#E2E8F0] dark:border-[#2D3238] text-xs space-y-0.5"
                      >
                        <div className="font-semibold text-[#191919] dark:text-[#E9ECEF]">
                          {proj.title}
                        </div>
                        <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                          {proj.problemStatement}
                        </div>
                        {proj.stack && (
                          <div className="text-[10px] font-medium text-[#0A66C2]">
                            Stack: {proj.stack}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
            </div>
          )}

          {/* Step 1: Gaps & What You Need To Do */}
          {step === 'review' && hasGaps && (
            <div className="space-y-4">
              <div className="p-4 rounded-[8px] border border-amber-500/35 bg-amber-500/[0.06] space-y-3">
                <div className="flex items-start gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {atsScore < 80
                      ? 'Your resume has gaps keeping your ATS score below 80. Here is what you need to do:'
                      : 'We detected skill gaps for your target roles:'}
                  </span>
                </div>

                {missingSkills.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold text-[#65676B] dark:text-[#9AA0A6] mb-1.5">
                      Missing Skills Detected:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {missingSkills.map((sk) => (
                        <span
                          key={sk}
                          className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[11px] font-semibold"
                        >
                          {sk}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {whatToDo.length > 0 && (
                  <ul className="space-y-1.5 text-xs text-[#191919] dark:text-[#E9ECEF]">
                    {whatToDo.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="font-bold text-amber-700 dark:text-amber-300">
                          {idx + 1}.
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose?.();
                    onFixDetails?.();
                  }}
                  className="px-4 py-2 rounded-[8px] border border-[#0A66C2] text-[#0A66C2] dark:text-[#378FE9] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#0A66C2]/5 cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>Update &amp; Fix Resume Now</span>
                </button>

                <button
                  type="button"
                  onClick={() => setStep('preferences')}
                  className="px-4 py-2 rounded-[8px] bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Continue to 2 Dream Roles &amp; Locations</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Step 2: All Good -> Ask 2 Dream Job Roles & 2 Preferred Locations */}
          {step === 'preferences' && (
            <div className="space-y-3">
              {!hasGaps && (
                <div className="p-3 rounded-[8px] bg-[#057642]/10 border border-[#057642]/25 text-xs text-[#057642] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Great resume! No major missing skills or ATS blockers found. Pick your 2 dream job roles and 2 preferred locations next.
                  </span>
                </div>
              )}

              <JobPreferencesCard
                compact
                initialRoles={suggestedRoles}
                defaultRole={suggestedRoles[0] || ''}
                defaultCity={defaultCity}
                onSaved={async (res) => {
                  await onPreferencesSaved?.(res, true);
                }}
                onSearchNow={async (opts) => {
                  await onPreferencesSaved?.(opts, true);
                  onClose?.();
                }}
              />
            </div>
          )}
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
