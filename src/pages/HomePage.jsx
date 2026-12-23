import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUpRight,
  CheckCircle2,
  FileText,
  Flame,
  Github,
  Briefcase,
  Target,
  Code2,
  ScanLine,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import AtsScoreCard from '../components/resume/AtsScoreCard.jsx';
import GapReportCard from '../components/student/GapReportCard.jsx';
import WeeklyProgressCard from '../components/student/WeeklyProgressCard.jsx';
import IndustryDemandsCard from '../components/student/IndustryDemandsCard.jsx';
import StudyGuideAndProgramCard from '../components/student/StudyGuideAndProgramCard.jsx';
import { StaggerReveal } from '../components/ui/page-transition.tsx';

function NumberTicker({ target = 0, suffix = '', durationMs = 800 }) {
  const prefersReducedMotion = useReducedMotion();
  const [val, setVal] = useState(prefersReducedMotion ? target : 0);

  useEffect(() => {
    const clean = Number(target) || 0;
    if (prefersReducedMotion) {
      setVal(clean);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min(1, Math.max(0, (now - start) / durationMs));
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(eased * clean));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs, prefersReducedMotion]);

  return (
    <span className="tabular-nums">
      {val}
      {suffix}
    </span>
  );
}

const DEFAULT_ATS_REPORT = {
  score: 74,
  initialScore: 68,
  improved: true,
  wordCount: 382,
  breakdown: {
    'Keyword Match': { score: 22, max: 30 },
    'Impact & Metrics': { score: 17, max: 25 },
    'Structure & Sections': { score: 20, max: 25 },
    'Formatting & Clarity': { score: 15, max: 20 },
  },
  matchedSkills: ['React', 'Tailwind CSS', 'JavaScript', 'Git'],
  missingKeywords: ['TypeScript', 'PostgreSQL', 'System Design'],
  issues: [],
  tips: [
    'Add 2 quantified metrics (latency %, users served) inside your top project bullets.',
    'Include TypeScript and PostgreSQL in your Technical Skills section where truthful.',
    'Link your live deployed demo URLs beside each GitHub repository.',
  ],
};

export default function HomePage() {
  const {
    student,
    studentDashboard,
    refreshStudentData,
    appliedJobs,
    entitlements,
    openUpgradeModal,
  } = useApp();

  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();

  const liveAppliedCount = Object.keys(appliedJobs || {}).length;
  const displayApplied = liveAppliedCount > 0 ? liveAppliedCount : 9;
  const displayReadiness = Number(studentDashboard?.weeklyProgress?.percent ?? 68) || 68;
  const displayAts = Number(studentDashboard?.atsScore ?? 74) || 74;
  const displayStreak = Number(studentDashboard?.weeklyProgress?.streakDays ?? 12) || 12;

  const [atsReport, setAtsReport] = useState(DEFAULT_ATS_REPORT);
  const [scanningAts, setScanningAts] = useState(false);

  const handleRescan = () => {
    if (scanningAts) return;
    setScanningAts(true);
    setTimeout(() => {
      setAtsReport((prev) => {
        const nextScore = prev.score >= 82 ? 74 : prev.score + 4;
        return {
          ...prev,
          initialScore: prev.score,
          score: nextScore,
          improved: nextScore > prev.score,
        };
      });
      setScanningAts(false);
    }, 1500);
  };

  const telemetry = [
    {
      label: 'Overall Readiness',
      value: displayReadiness,
      suffix: '%',
      sub: 'On track for placement',
      accent: 'text-blue-600',
      bar: displayReadiness,
      barClass: 'bg-blue-600',
    },
    {
      label: 'ATS Score',
      value: atsReport.score || displayAts,
      suffix: '/100',
      sub: 'Above fresher median',
      accent: 'text-emerald-700',
      bar: atsReport.score || displayAts,
      barClass: 'bg-emerald-600',
    },
    {
      label: 'Daily Streak',
      value: displayStreak,
      suffix: ' Days',
      sub: 'Keep momentum alive',
      accent: 'text-amber-700',
      bar: Math.min(100, displayStreak * 6),
      barClass: 'bg-amber-500',
    },
    {
      label: 'Applications Sent',
      value: displayApplied,
      suffix: '',
      sub: 'Active pipeline',
      accent: 'text-slate-900',
      bar: Math.min(100, displayApplied * 8),
      barClass: 'bg-slate-900',
    },
  ];

  const trackerCards = [
    {
      key: 'profile',
      title: 'Profile & GitHub Links',
      status: '100% — Done',
      tone: 'done',
      detail: 'Links verified & recruiter-ready',
      icon: Github,
      route: '/profile',
    },
    {
      key: 'resume',
      title: 'Master Resume PDF',
      status: 'Uploaded — Done',
      tone: 'done',
      detail: 'v2 synced for instant tailoring',
      icon: FileText,
      route: '/resume',
    },
    {
      key: 'ats',
      title: 'ATS Score Check',
      status: `${atsReport.score}/100 — Improve`,
      tone: 'gap',
      detail: '3 target keywords remaining',
      icon: ScanLine,
      route: '/resume',
    },
    {
      key: 'track',
      title: 'Target Track: SDE / Frontend Intern',
      status: 'Set',
      tone: 'blue',
      detail: 'Bengaluru · Hyderabad · Remote',
      icon: Target,
      route: '/jobs',
    },
    {
      key: 'dsa',
      title: 'Daily DSA & Mock Practice',
      status: '3/5 tasks — Next',
      tone: 'gap',
      detail: '2 timed problems left today',
      icon: Code2,
      route: '/practice',
    },
    {
      key: 'apps',
      title: 'Active Job Applications',
      status: `${displayApplied} Applied`,
      tone: 'done',
      detail: 'Live pipeline & match scores',
      icon: Briefcase,
      route: '/jobs',
    },
  ];

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-4 lg:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5">
      {/* HERO & TELEMETRY ROW (Avero AI Agent badge + Linear Light crisp card) */}
      <motion.section
        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-4 sm:space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-mono">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-600" />
              </span>
              <span>AI CAREER AGENT · ONLINE</span>
            </div>
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900">
              Welcome back{student.name && student.name !== 'Student' ? `, ${student.name}` : ''}
            </h1>
            <p className="text-xs text-slate-600">
              Track your readiness, ATS compatibility, daily streak, and active internship pipeline.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <motion.button
              type="button"
              whileHover={prefersReducedMotion ? undefined : { scale: 1.02 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
              onClick={handleRescan}
              disabled={scanningAts}
              className="flex-1 sm:flex-initial justify-center px-3 py-2 sm:py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <ScanLine className="w-3.5 h-3.5 text-blue-600" />
              <span>{scanningAts ? 'Scanning...' : 'Re-Scan Resume'}</span>
            </motion.button>
            <motion.button
              type="button"
              whileHover={prefersReducedMotion ? undefined : { scale: 1.02 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
              onClick={() => navigate('/jobs')}
              className="flex-1 sm:flex-initial justify-center px-3.5 py-2 sm:py-1.5 rounded-lg obsidian-btn-primary text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Browse Jobs</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </motion.button>
          </div>
        </div>

        {/* 4 Telemetry Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          {telemetry.map((m, i) => (
            <motion.div
              key={m.label}
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: prefersReducedMotion ? 0 : i * 0.05 }}
              className="p-3 sm:p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5 sm:space-y-2"
            >
              <div className="text-[11px] font-medium text-slate-500">{m.label}</div>
              <div className={`text-xl sm:text-2xl font-semibold tracking-tight font-mono ${m.accent}`}>
                <NumberTicker target={m.value} suffix={m.suffix} />
              </div>
              <div className="h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                <motion.div
                  initial={prefersReducedMotion ? { scaleX: m.bar / 100 } : { scaleX: 0 }}
                  animate={{ scaleX: Math.min(1, m.bar / 100) }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.75, ease: [0.22, 1, 0.36, 1] }}
                  style={{ transformOrigin: 'left' }}
                  className={`h-full rounded-full ${m.barClass}`}
                />
              </div>
              <div className="text-[11px] text-slate-500">{m.sub}</div>
            </motion.div>
          ))}
        </div>

        {/* Segmented Overall Readiness Bar */}
        <div className="pt-1 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-600">
            <span className="font-medium">Segmented Placement Readiness</span>
            <span className="font-mono text-slate-900 font-semibold tabular-nums">
              {displayReadiness}% / 100%
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5 h-2">
            {[
              { label: 'Profile', filled: true },
              { label: 'Resume', filled: true },
              { label: 'ATS', filled: true },
              { label: 'Practice', filled: displayReadiness >= 65 },
              { label: 'Offers', filled: displayReadiness >= 90 },
            ].map((seg, idx) => (
              <div
                key={seg.label}
                title={seg.label}
                className="rounded-full bg-slate-200 overflow-hidden"
              >
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: seg.filled ? 1 : 0.35 }}
                  transition={{
                    duration: prefersReducedMotion ? 0 : 0.5,
                    delay: prefersReducedMotion ? 0 : idx * 0.08,
                  }}
                  style={{ transformOrigin: 'left' }}
                  className={`h-full rounded-full ${
                    seg.filled ? 'bg-blue-600' : 'bg-slate-300'
                  }`}
                />
              </div>
            ))}
          </div>
        </div>
      </motion.section>

      {/* 6-CARD INTERACTIVE STUDENT TRACKER GRID */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Student Tracker
          </h2>
          <span className="text-[11px] font-mono text-slate-500">
            Press <kbd className="obsidian-kbd mx-0.5">J</kbd> Jobs ·{' '}
            <kbd className="obsidian-kbd mx-0.5">R</kbd> Resume
          </span>
        </div>

        <motion.div
          initial="hidden"
          animate="show"
          variants={{
            hidden: {},
            show: {
              transition: { staggerChildren: prefersReducedMotion ? 0 : 0.06 },
            },
          }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
        >
          {trackerCards.map((card) => {
            const Icon = card.icon;
            const badgeStyle =
              card.tone === 'done'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : card.tone === 'blue'
                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200';
            return (
              <motion.button
                key={card.key}
                type="button"
                variants={{
                  hidden: prefersReducedMotion
                    ? { opacity: 1 }
                    : { opacity: 0, y: 12, scale: 0.98 },
                  show: { opacity: 1, y: 0, scale: 1 },
                }}
                whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => navigate(card.route)}
                className="obsidian-card rounded-xl p-4 text-left flex flex-col gap-3 cursor-pointer group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 group-hover:bg-blue-50 group-hover:border-blue-200 group-hover:text-blue-600 transition-colors">
                    <Icon className="w-4 h-4" />
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium font-mono inline-flex items-center gap-1 ${badgeStyle}`}
                  >
                    {card.tone === 'done' && <CheckCircle2 className="w-3 h-3" />}
                    {card.status}
                  </span>
                </div>

                <div>
                  <div className="text-[13px] font-semibold text-slate-900 flex items-center justify-between gap-2">
                    <span>{card.title}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">{card.detail}</p>
                </div>
              </motion.button>
            );
          })}
        </motion.div>
      </section>

      {/* INTERACTIVE ATS SCORE & QUICK ACTIONS */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7">
          <AtsScoreCard
            report={atsReport}
            isScanning={scanningAts}
            onRescan={handleRescan}
          />
        </div>

        <div className="lg:col-span-5 space-y-3">
          <div className="obsidian-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <Flame className="w-4 h-4 text-amber-600" />
                <span>Quick Actions</span>
              </div>
              <span className="obsidian-kbd">⌘K</span>
            </div>
            <div className="space-y-1.5">
              {[
                { label: 'Scan & Optimize Master Resume', route: '/resume', kbd: 'R' },
                { label: `Review ${displayApplied} Active Applications`, route: '/jobs', kbd: 'J' },
                { label: 'Complete 2 Remaining DSA Tasks', route: '/practice', kbd: 'P' },
                { label: 'Ask AI Career Mentor', route: '/assistant', kbd: 'A' },
              ].map((qa) => (
                <button
                  key={qa.label}
                  type="button"
                  onClick={() => navigate(qa.route)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 hover:border-slate-300 hover:bg-slate-100 text-xs text-slate-700 hover:text-slate-900 transition-colors cursor-pointer"
                >
                  <span>{qa.label}</span>
                  <kbd className="obsidian-kbd">{qa.kbd}</kbd>
                </button>
              ))}
            </div>
          </div>

          <StaggerReveal index={1}>
            <WeeklyProgressCard
              weeklyProgress={studentDashboard?.weeklyProgress}
              weeklyReportUnlocked={Boolean(entitlements?.weeklyReport)}
              onUpdated={refreshStudentData}
              onUpgrade={openUpgradeModal}
            />
          </StaggerReveal>
        </div>
      </section>

      <div className="space-y-3">
        <StaggerReveal index={0}>
          <GapReportCard
            aimProfile={studentDashboard?.aimProfile}
            gapReport={studentDashboard?.gapReport}
            onUpdated={refreshStudentData}
          />
        </StaggerReveal>
        <StaggerReveal index={1}>
          <IndustryDemandsCard
            demands={studentDashboard?.industryDemands || []}
            unlocked={Boolean(entitlements?.newDemandsAndRoles)}
            onUpgrade={openUpgradeModal}
          />
        </StaggerReveal>
        <StaggerReveal index={2}>
          <StudyGuideAndProgramCard
            studyGuide={studentDashboard?.studyGuide}
            bestProgram={studentDashboard?.bestProgramSuggestion}
            latestTest={studentDashboard?.latestTest}
            unlocked={Boolean(entitlements?.studyGuide)}
            onUpdated={refreshStudentData}
            onUpgrade={openUpgradeModal}
          />
        </StaggerReveal>
      </div>
    </div>
  );
}
