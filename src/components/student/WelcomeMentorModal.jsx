import React, { useEffect, useState } from 'react';
import { Sparkles, Bot } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import RocketLaunchButton from '../ui/RocketLaunchButton.jsx';

const FULL_MESSAGE =
  "Are you all okay, beta? I'm your AI mentor. I'll give my 100% to help you reach your dream job.";

const CONFETTI_DOTS = [
  { left: '8%', delay: '0s', color: '#0A66C2' },
  { left: '19%', delay: '0.35s', color: '#057642' },
  { left: '31%', delay: '0.15s', color: '#F59E0B' },
  { left: '48%', delay: '0.5s', color: '#0A66C2' },
  { left: '63%', delay: '0.2s', color: '#057642' },
  { left: '77%', delay: '0.45s', color: '#EC4899' },
  { left: '90%', delay: '0.1s', color: '#0A66C2' },
];

export default function WelcomeMentorModal({ open, studentName = '', aimRole = '', onDismiss }) {
  const [typedLength, setTypedLength] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setTypedLength(FULL_MESSAGE.length);
      return;
    }

    setTypedLength(0);
    const id = setInterval(() => {
      setTypedLength((prev) => {
        if (prev >= FULL_MESSAGE.length) {
          clearInterval(id);
          return prev;
        }
        return prev + 2;
      });
    }, 24);
    return () => clearInterval(id);
  }, [open]);

  const handleStart = async () => {
    setSubmitting(true);
    try {
      await onDismiss?.();
    } finally {
      setSubmitting(false);
    }
  };

  const displayedText = FULL_MESSAGE.slice(0, typedLength);
  const isTypingDone = typedLength >= FULL_MESSAGE.length;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Welcome from your AI Mentor"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[4px] flex items-center justify-center p-4"
        >
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 400, damping: 30 }
            }
            className="relative bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[16px] w-full max-w-md shadow-2xl overflow-visible"
          >
        {/* Subtle Confetti Ribbon */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-32 overflow-hidden rounded-t-[16px]">
          {CONFETTI_DOTS.map((dot, idx) => (
            <span
              key={idx}
              className="jr-confetti-piece absolute top-0 w-2 h-2 rounded-xs"
              style={{
                left: dot.left,
                animationDelay: dot.delay,
                backgroundColor: dot.color,
              }}
            />
          ))}
        </div>

        <div className="relative p-6 sm:p-7 text-center space-y-5">
          {/* Animated Mentor Avatar */}
          <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-[#0A66C2] to-[#004182] text-white flex items-center justify-center shadow-lg jr-mentor-float">
            <Bot className="w-8 h-8" />
          </div>

          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9] text-[11px] font-semibold">
              <Sparkles className="w-3 h-3" />
              <span>Your Personal AI Mentor</span>
            </div>
            {studentName && (
              <h2 className="text-base font-bold text-[#191919] dark:text-[#E9ECEF] pt-1">
                Welcome, {studentName}!
              </h2>
            )}
            {aimRole && (
              <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                Aiming for <strong className="text-[#191919] dark:text-[#E9ECEF]">{aimRole}</strong>
              </p>
            )}
          </div>

          {/* Typed Mentor Greeting */}
          <div className="p-4 rounded-[12px] bg-[#F3F5F8] dark:bg-[#252A30] border border-[#E2E8F0] dark:border-[#2D3238] text-sm leading-relaxed text-[#191919] dark:text-[#E9ECEF] min-h-[84px] flex items-center justify-center">
            <p>
              &ldquo;{displayedText}&rdquo;
              {!isTypingDone && (
                <span className="inline-block w-0.5 h-4 bg-[#0A66C2] ml-0.5 align-middle animate-pulse" />
              )}
            </p>
          </div>

          <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
            Every week we&apos;ll track your real progress step by step with honest guidance tailored to your profile.
          </p>

          <RocketLaunchButton
            label="Go Ready for Job"
            launchingLabel="Opening your dashboard..."
            disabled={submitting}
            onClick={handleStart}
            className="w-full pt-1"
          />
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
