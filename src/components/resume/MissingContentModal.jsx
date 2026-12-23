import React, { useState } from 'react';
import {
  X,
  AlertTriangle,
  Award,
  FolderGit2,
  LayoutDashboard,
  GraduationCap,
  CheckCircle2,
  ExternalLink,
  ArrowLeft,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ParticleButton } from '@/components/ui/particle-button';

const SKILLFLOW_URL = 'https://www.skillflowlearning.in/';

export default function MissingContentModal({
  open,
  atsScore = 0,
  missingProject = false,
  missingCertificate = false,
  onClose,
  onGoToDashboard,
}) {
  const [view, setView] = useState('summary'); // 'summary' | 'program'
  const prefersReducedMotion = useReducedMotion();

  const handleClose = () => {
    setView('summary');
    onClose?.();
  };

  const isVisible = Boolean(open && (missingProject || missingCertificate));

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Missing Resume Projects or Certificates"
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
            className="bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[14px] max-w-lg w-full overflow-hidden my-auto shadow-2xl"
          >
        {/* Header */}
        <div className="relative px-5 py-4 bg-[#0F172A] text-white border-b border-white/10">
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close popup"
            className="absolute top-3.5 right-3.5 p-1.5 rounded-full bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-semibold mb-2">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>ATS Score: {atsScore}/100</span>
          </div>

          <h2 className="text-base sm:text-lg font-bold tracking-tight pr-8">
            {view === 'summary'
              ? 'Boost Your Resume: Missing Items Detected'
              : 'About SkillFlow Program & Certificates'}
          </h2>
          <p className="text-xs text-white/75 mt-1">
            {view === 'summary'
              ? 'Your resume and ATS score are ready, but adding real proof-of-work can raise your shortlist rate.'
              : 'Build real portfolio projects and earn verified certificates to fill these gaps.'}
          </p>
        </div>

        {/* Body */}
        {view === 'summary' ? (
          <div className="p-5 space-y-4">
            <div className="space-y-2.5">
              {missingProject && (
                <div className="p-3 rounded-[8px] border border-amber-500/30 bg-amber-500/[0.06] flex items-start gap-3">
                  <div className="w-8 h-8 rounded-[6px] bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <FolderGit2 className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#191919] dark:text-[#E9ECEF]">
                      Missing Project(s)
                    </div>
                    <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6] mt-0.5 leading-relaxed">
                      2+ real projects are recommended for freshers. Adding another project strengthens your ATS score and technical proof-of-work.
                    </p>
                  </div>
                </div>
              )}

              {missingCertificate && (
                <div className="p-3 rounded-[8px] border border-[#0A66C2]/30 bg-[#0A66C2]/[0.05] flex items-start gap-3">
                  <div className="w-8 h-8 rounded-[6px] bg-[#0A66C2]/15 text-[#0A66C2] dark:text-[#378FE9] flex items-center justify-center shrink-0">
                    <Award className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#191919] dark:text-[#E9ECEF]">
                      Missing Certificate
                    </div>
                    <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6] mt-0.5 leading-relaxed">
                      No certifications are listed on your resume yet. A verified technical credential helps recruiters trust your skills faster.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Two Required Options: Go to Dashboard & About Program and Certificate */}
            <div className="pt-2 border-t border-[#E0DFDC] dark:border-[#2D3238] flex flex-col sm:flex-row gap-2.5">
              <ParticleButton
                type="button"
                variant="outline"
                successDuration={400}
                showIcon={false}
                onSuccess={() => {
                  handleClose();
                  onGoToDashboard?.();
                }}
                className="flex-1 h-9 rounded-[8px] border-[#E0DFDC] dark:border-[#2D3238] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LayoutDashboard className="w-3.5 h-3.5 text-[#0A66C2]" />
                <span>Go to Dashboard</span>
              </ParticleButton>

              <ParticleButton
                type="button"
                variant="default"
                successDuration={400}
                showIcon={false}
                onSuccess={() => setView('program')}
                className="flex-1 h-9 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>About Program &amp; Certificate</span>
              </ParticleButton>
            </div>

            <div className="text-center">
              <button
                type="button"
                onClick={handleClose}
                className="text-[11px] text-[#65676B] dark:text-[#9AA0A6] hover:text-[#191919] dark:hover:text-[#E9ECEF] underline cursor-pointer"
              >
                Continue to ATS Score &amp; Resume Preview
              </button>
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-4 animate-fade-slide">
            <div className="space-y-3">
              <div className="p-3.5 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315] space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#191919] dark:text-[#E9ECEF]">
                  <GraduationCap className="w-4 h-4 text-[#0A66C2]" />
                  <span>JobReady 30-Day Placement Program</span>
                </div>
                <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6] leading-relaxed">
                  Guided industry projects, timed coding &amp; aptitude drills, and live mentor resume reviews built to make freshers shortlist-ready.
                </p>
                <ul className="space-y-1 pt-1">
                  <li className="flex items-start gap-1.5 text-[11px] text-[#191919] dark:text-[#E9ECEF]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#057642] shrink-0 mt-0.5" />
                    <span>Hands-on capstone projects with measurable metrics for your resume</span>
                  </li>
                  <li className="flex items-start gap-1.5 text-[11px] text-[#191919] dark:text-[#E9ECEF]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#057642] shrink-0 mt-0.5" />
                    <span>Company-specific mock tests and AI interview feedback</span>
                  </li>
                </ul>
              </div>

              <div className="p-3.5 rounded-[8px] border border-[#057642]/30 bg-[#057642]/[0.05] space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#057642]">
                  <Award className="w-4 h-4" />
                  <span>Verified Program Certificate</span>
                </div>
                <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6] leading-relaxed">
                  Earn an industry-recognized SkillFlow Learning certificate upon completing your track and project evaluations — ready to add directly to your resume&apos;s Certifications section.
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-[#E0DFDC] dark:border-[#2D3238] flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setView('summary')}
                className="px-3 py-1.5 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-medium inline-flex items-center gap-1 hover:border-[#191919] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    onGoToDashboard?.();
                  }}
                  className="px-3 py-1.5 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-semibold inline-flex items-center gap-1 hover:border-[#0A66C2] cursor-pointer"
                >
                  <LayoutDashboard className="w-3.5 h-3.5 text-[#0A66C2]" />
                  Go to Dashboard
                </button>
                <a
                  href={SKILLFLOW_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-1.5 rounded-[6px] bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <span>Explore Program</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
