import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Rocket, Sparkles } from 'lucide-react';

const SPARK_VECTORS = [
  { x: -34, y: 36, size: 6, color: '#F59E0B', delay: 0.02 },
  { x: 32, y: 34, size: 6, color: '#38BDF8', delay: 0.05 },
  { x: -20, y: 48, size: 5, color: '#FB7185', delay: 0.08 },
  { x: 22, y: 46, size: 5, color: '#FBBF24', delay: 0.04 },
  { x: -46, y: 22, size: 4, color: '#60A5FA', delay: 0.09 },
  { x: 44, y: 24, size: 4, color: '#F59E0B', delay: 0.07 },
  { x: -10, y: 58, size: 7, color: '#F97316', delay: 0.03 },
  { x: 10, y: 56, size: 7, color: '#38BDF8', delay: 0.06 },
];

/**
 * Animated starting CTA button that morphs into an upright rocket,
 * ignites thruster sparks, and blasts off before triggering navigation/launch.
 */
export default function RocketLaunchButton({
  label = 'Go Ready for Job',
  launchingLabel = 'Launching...',
  disabled = false,
  type = 'button',
  onBeforeLaunch,
  onClick,
  className = '',
}) {
  const prefersReduced = useReducedMotion();
  const [phase, setPhase] = useState('idle'); // 'idle' | 'igniting' | 'launching'
  const timersRef = useRef([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const triggerLaunch = async () => {
    if (disabled || phase !== 'idle') return;
    if (typeof onBeforeLaunch === 'function') {
      const ok = onBeforeLaunch();
      if (ok === false) return;
    }

    if (prefersReduced) {
      setPhase('launching');
      try {
        await onClick?.();
      } finally {
        setPhase('idle');
      }
      return;
    }

    setPhase('igniting');

    const t1 = setTimeout(() => {
      setPhase('launching');
    }, 240);

    const t2 = setTimeout(async () => {
      try {
        await onClick?.();
      } finally {
        setPhase('idle');
      }
    }, 820);

    timersRef.current = [t1, t2];
  };

  const isBusy = phase !== 'idle';

  return (
    <div className={`relative flex items-center justify-center overflow-visible ${className}`}>
      {/* Expanding launchpad shockwave ring */}
      <AnimatePresence>
        {isBusy && (
          <motion.span
            key="pad-ring"
            aria-hidden="true"
            initial={{ scale: 0.7, opacity: 0.75 }}
            animate={{ scale: 2.3, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute w-14 h-14 rounded-full border-2 border-[#38BDF8]"
          />
        )}
      </AnimatePresence>

      {/* Main button morphing from full pill -> circular thruster pad */}
      <motion.button
        type={type}
        disabled={disabled || isBusy}
        onClick={triggerLaunch}
        layout
        initial={false}
        animate={
          phase === 'idle'
            ? { width: '100%', borderRadius: 12, scale: 1 }
            : phase === 'igniting'
              ? {
                  width: 56,
                  borderRadius: 999,
                  x: [0, -2, 2, -2, 2, 0],
                  scale: 0.96,
                }
              : { width: 56, borderRadius: 999, x: 0, scale: 0.9 }
        }
        transition={{
          width: { type: 'spring', stiffness: 320, damping: 24 },
          borderRadius: { duration: 0.2 },
          x: { duration: 0.22 },
        }}
        whileHover={phase === 'idle' && !disabled ? { y: -1, scale: 1.01 } : undefined}
        whileTap={phase === 'idle' && !disabled ? { scale: 0.98 } : undefined}
        className="group relative h-12 px-5 bg-gradient-to-r from-[#0A66C2] via-[#1373D6] to-[#004182] text-white text-sm font-semibold shadow-[0_6px_20px_-4px_rgba(10,102,194,0.48)] hover:shadow-[0_10px_28px_-4px_rgba(10,102,194,0.62)] disabled:cursor-default inline-flex items-center justify-center gap-2.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A66C2]"
      >
        {/* Idle glossy sheen sweep */}
        {phase === 'idle' && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-[12px]"
          >
            <span className="absolute inset-y-0 -left-full w-1/2 bg-gradient-to-r from-transparent via-white/25 to-transparent skew-x-[-20deg] transition-transform duration-700 group-hover:translate-x-[320%]" />
          </span>
        )}

        {/* Idle Text + Tilted Rocket */}
        <AnimatePresence mode="popLayout" initial={false}>
          {phase === 'idle' && (
            <motion.span
              key="idle-content"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.72 }}
              transition={{ duration: 0.16 }}
              className="relative z-10 inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-sky-200" />
              <span>{label}</span>
              <span className="inline-flex items-center justify-center transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                <Rocket className="w-4 h-4" />
              </span>
            </motion.span>
          )}
        </AnimatePresence>

        {/* Active Launchpad Thruster Core when rocket lifts off */}
        {isBusy && (
          <motion.span
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: [0.6, 1, 0.4], scale: [0.9, 1.15, 0.85] }}
            transition={{ duration: 0.45, repeat: Infinity }}
            className="w-5 h-5 rounded-full bg-gradient-to-t from-orange-500 via-amber-300 to-white shadow-[0_0_16px_4px_rgba(251,146,60,0.75)]"
          />
        )}
      </motion.button>

      {/* Soaring Rocket Layer (escapes button & modal bounds) */}
      <AnimatePresence>
        {isBusy && (
          <motion.div
            key="rocket-ship"
            aria-hidden="true"
            initial={{ y: 0, scale: 1, opacity: 1 }}
            animate={
              phase === 'igniting'
                ? { y: 4, scale: 1.18, opacity: 1 }
                : { y: -380, scale: [1.18, 1.35, 1.15], opacity: [1, 1, 0] }
            }
            transition={
              phase === 'igniting'
                ? { duration: 0.22, ease: 'easeOut' }
                : { duration: 0.62, ease: [0.32, 0, 0.18, 1] }
            }
            className="pointer-events-none absolute z-50 flex flex-col items-center justify-center"
          >
            {/* Glowing Rocket Body (-45deg rotates lucide Rocket straight upright) */}
            <div className="relative flex items-center justify-center">
              <span className="absolute -inset-2 rounded-full bg-sky-400/35 blur-md" />
              <Rocket className="relative w-7 h-7 -rotate-45 text-white drop-shadow-[0_2px_10px_rgba(56,189,248,0.95)] fill-sky-100" />
            </div>

            {/* Thruster Exhaust Flame Cone straight down */}
            <motion.div
              initial={{ scaleY: 0.6, opacity: 0.85 }}
              animate={{ scaleY: [0.9, 1.55, 1.1], opacity: [0.9, 1, 0.85] }}
              transition={{ duration: 0.14, repeat: Infinity }}
              className="origin-top -mt-0.5 w-2.5 h-9 rounded-b-full bg-gradient-to-b from-white via-amber-400 to-orange-600/0 blur-[0.5px]"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Exhaust Sparks */}
      <AnimatePresence>
        {isBusy &&
          SPARK_VECTORS.map((s, idx) => (
            <motion.span
              key={`spark-${idx}`}
              aria-hidden="true"
              initial={{ x: 0, y: 0, scale: 0.6, opacity: 1 }}
              animate={{ x: s.x, y: s.y, scale: 0, opacity: 0 }}
              transition={{ duration: 0.55, delay: s.delay, ease: 'easeOut' }}
              style={{ width: s.size, height: s.size, backgroundColor: s.color }}
              className="pointer-events-none absolute z-40 rounded-full shadow-sm"
            />
          ))}
      </AnimatePresence>

      {/* Subtle launch status caption */}
      <AnimatePresence>
        {phase === 'launching' && (
          <motion.span
            key="launch-caption"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute -bottom-6 text-[11px] font-semibold text-[#0A66C2] dark:text-[#38BDF8]"
          >
            {launchingLabel}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}
