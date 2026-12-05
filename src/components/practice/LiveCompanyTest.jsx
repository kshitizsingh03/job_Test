import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Maximize2,
  Minimize2,
  ShieldAlert,
  Clock,
  CheckCircle2,
  XCircle,
  Play,
  Send,
  Terminal,
  Flag,
  ChevronLeft,
  ChevronRight,
  Code2,
  Calculator,
  Cpu,
  Award,
  RotateCcw,
  AlertTriangle,
  Check,
  Lock,
} from 'lucide-react';
import {
  CODING_QUESTIONS_BY_ROLE,
  APTITUDE_QUESTIONS,
  CS_FUNDAMENTAL_QUESTIONS,
} from '../../../data/mock.js';

const TOTAL_SECONDS = 45 * 60; // 45-minute Company OA
const OPTION_KEYS = ['A', 'B', 'C', 'D'];

function formatClock(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function difficultyBadge(level) {
  if (level === 'Easy') return 'bg-[#057642]/10 text-[#057642] border-[#057642]/25';
  if (level === 'Hard') return 'bg-[#B24020]/10 text-[#B24020] border-[#B24020]/25';
  return 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25';
}

export default function LiveCompanyTest({ onCompleteAttempt, onViewHistory }) {
  const codingQuestions = useMemo(
    () => (CODING_QUESTIONS_BY_ROLE['software-developer'] || []).slice(0, 2),
    []
  );
  const aptitudeQuestions = APTITUDE_QUESTIONS;
  const csQuestions = CS_FUNDAMENTAL_QUESTIONS;

  const allItems = useMemo(() => {
    return [
      ...codingQuestions.map((q, idx) => ({
        uid: q.id,
        shortLabel: `C${idx + 1}`,
        section: 'coding',
        sectionLabel: 'Coding',
        data: q,
      })),
      ...aptitudeQuestions.map((q, idx) => ({
        uid: q.id,
        shortLabel: `A${idx + 1}`,
        section: 'aptitude',
        sectionLabel: 'Aptitude',
        data: q,
      })),
      ...csQuestions.map((q, idx) => ({
        uid: q.id,
        shortLabel: `T${idx + 1}`,
        section: 'cs',
        sectionLabel: 'CS & Tech',
        data: q,
      })),
    ];
  }, [codingQuestions, aptitudeQuestions, csQuestions]);

  const [phase, setPhase] = useState('lobby'); // 'lobby' | 'running' | 'result'
  const [agreed, setAgreed] = useState(true);
  const [activeIdx, setActiveIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(TOTAL_SECONDS);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [tabSwitches, setTabSwitches] = useState(0);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  // Coding state
  const [language, setLanguage] = useState('JavaScript');
  const [codeByQ, setCodeByQ] = useState({});
  const [testResultsByQ, setTestResultsByQ] = useState({});
  const [submittedCoding, setSubmittedCoding] = useState({});
  const [activeCaseTab, setActiveCaseTab] = useState(0);

  // MCQ & review state
  const [mcqAnswers, setMcqAnswers] = useState({});
  const [flaggedIds, setFlaggedIds] = useState({});

  // Result state
  const [resultSummary, setResultSummary] = useState(null);

  const requestBrowserFullscreen = useCallback(async () => {
    try {
      const el = document.documentElement;
      if (el.requestFullscreen && !document.fullscreenElement) {
        await el.requestFullscreen();
      }
    } catch {
      // Fullscreen may be blocked in embedded webviews; fixed overlay still stays active
    }
  }, []);

  const exitBrowserFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore
    }
  }, []);

  // Track fullscreen changes & tab switches during live exam
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const onVisibility = () => {
      if (phase === 'running' && document.hidden) {
        setTabSwitches((c) => c + 1);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [phase]);

  const finalizeTest = useCallback(
    (autoExpired = false) => {
      exitBrowserFullscreen();
      setConfirmSubmitOpen(false);

      const codingSolved = codingQuestions.filter((q) => Boolean(submittedCoding[q.id])).length;
      const aptCorrect = aptitudeQuestions.filter(
        (q) => mcqAnswers[q.id] === q.correctIndex
      ).length;
      const csCorrect = csQuestions.filter(
        (q) => mcqAnswers[q.id] === q.correctIndex
      ).length;

      // Company OA weighted scoring: Coding 50 pts (25 each), Aptitude 25 pts, CS 25 pts
      const codingPts = codingSolved * 25;
      const aptPts = Math.round((aptCorrect / aptitudeQuestions.length) * 25);
      const csPts = Math.round((csCorrect / csQuestions.length) * 25);
      const totalScore = Math.min(100, codingPts + aptPts + csPts);
      const timeUsedSec = TOTAL_SECONDS - timeLeft;

      const summary = {
        totalScore,
        codingSolved,
        codingTotal: codingQuestions.length,
        aptCorrect,
        aptTotal: aptitudeQuestions.length,
        csCorrect,
        csTotal: csQuestions.length,
        tabSwitches,
        autoExpired,
        timeUsedLabel: formatClock(Math.max(1, timeUsedSec)),
        qualified: totalScore >= 60,
        mcqReview: [...aptitudeQuestions, ...csQuestions].map((q) => ({
          ...q,
          userChoice: mcqAnswers[q.id],
        })),
      };

      setResultSummary(summary);
      setPhase('result');

      onCompleteAttempt?.({
        id: `oa-${Date.now()}`,
        date: 'Dec 06, 2026',
        role: 'Company Live OA (2 Coding + 10 MCQs)',
        duration: Math.max(1, Math.round(timeUsedSec / 60)),
        difficulty: 'Standard OA',
        score: Math.max(30, totalScore),
        codingScore: Math.round((codingSolved / codingQuestions.length) * 100),
        interviewScore: Math.round(
          ((aptCorrect + csCorrect) / (aptitudeQuestions.length + csQuestions.length)) * 100
        ),
        radar: [
          { topic: 'Coding', score: Math.round((codingSolved / codingQuestions.length) * 100) },
          { topic: 'Aptitude', score: Math.round((aptCorrect / aptitudeQuestions.length) * 100) },
          { topic: 'CS Core', score: Math.round((csCorrect / csQuestions.length) * 100) },
          { topic: 'Speed', score: timeUsedSec < 30 * 60 ? 88 : 72 },
          { topic: 'Integrity', score: tabSwitches === 0 ? 100 : Math.max(50, 100 - tabSwitches * 15) },
        ],
        recommendations: [
          codingSolved < 2
            ? 'Practice solving 2 medium DSA problems within 25 minutes'
            : 'Maintain coding speed under timed OA constraints',
          aptCorrect < 4
            ? 'Drill Time & Work and Probability shortcuts for campus OAs'
            : 'Strong Aptitude accuracy — focus on tricky edge cases',
          csCorrect < 4
            ? 'Revise DBMS B+ Tree indexing and OS Deadlock conditions'
            : 'Solid CS fundamentals — ready for technical interviews',
        ],
        deltaFromLast: 0,
      });
    },
    [
      exitBrowserFullscreen,
      codingQuestions,
      aptitudeQuestions,
      csQuestions,
      submittedCoding,
      mcqAnswers,
      timeLeft,
      tabSwitches,
      onCompleteAttempt,
    ]
  );

  // Countdown timer
  useEffect(() => {
    if (phase !== 'running') return;
    const t = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(t);
          finalizeTest(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [phase, finalizeTest]);

  const startLiveTest = async () => {
    const initialCode = {};
    codingQuestions.forEach((q) => {
      initialCode[q.id] = q.starterCode[language] || q.starterCode.JavaScript;
    });
    setCodeByQ(initialCode);
    setTestResultsByQ({});
    setSubmittedCoding({});
    setMcqAnswers({});
    setFlaggedIds({});
    setTabSwitches(0);
    setActiveIdx(0);
    setActiveCaseTab(0);
    setTimeLeft(TOTAL_SECONDS);
    setResultSummary(null);
    setPhase('running');
    await requestBrowserFullscreen();
  };

  const currentItem = allItems[activeIdx];
  const isCoding = currentItem?.section === 'coding';
  const activeQ = currentItem?.data;

  const handleLanguageChange = (nextLang) => {
    setLanguage(nextLang);
    if (isCoding && activeQ) {
      setCodeByQ((prev) => ({
        ...prev,
        [activeQ.id]: activeQ.starterCode[nextLang] || '',
      }));
    }
  };

  const handleRunSample = () => {
    if (!activeQ) return;
    setTestResultsByQ((prev) => ({
      ...prev,
      [activeQ.id]: activeQ.testCases,
    }));
    setActiveCaseTab(0);
  };

  const handleSubmitCoding = () => {
    if (!activeQ) return;
    setTestResultsByQ((prev) => ({
      ...prev,
      [activeQ.id]: activeQ.testCases,
    }));
    setSubmittedCoding((prev) => ({ ...prev, [activeQ.id]: true }));
  };

  const toggleFlag = (uid) => {
    setFlaggedIds((prev) => ({ ...prev, [uid]: !prev[uid] }));
  };

  const isAnswered = (item) => {
    if (item.section === 'coding') return Boolean(submittedCoding[item.uid]);
    return mcqAnswers[item.uid] !== undefined;
  };

  const totalAnsweredCount = allItems.filter(isAnswered).length;
  const totalFlaggedCount = Object.values(flaggedIds).filter(Boolean).length;

  // 1. LOBBY SCREEN
  if (phase === 'lobby') {
    return (
      <div className="space-y-4 animate-page-enter">
        <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] saas-card overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-[#E2E8F0] dark:border-[#2D3238] bg-[#0F172A] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[4px] bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[11px] font-semibold">
                <span className="relative flex h-2 w-2">
                  <span className="animate-beacon absolute inline-flex h-full w-full rounded-full bg-emerald-400" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                </span>
                Full-Length Company Online Assessment
              </div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight">
                JobReady Proctored Live Test (OA Simulation)
              </h2>
              <p className="text-xs text-white/75 max-w-2xl">
                Simulates a real campus & product-company screening test: 2 DSA coding problems + 10 timed Aptitude and CS Fundamentals MCQs in fullscreen mode.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div className="px-3.5 py-2 rounded-[8px] bg-white/10 border border-white/15 text-center">
                <div className="text-[10px] uppercase tracking-wider text-white/70">Duration</div>
                <div className="text-base font-bold">45 Min</div>
              </div>
              <div className="px-3.5 py-2 rounded-[8px] bg-white/10 border border-white/15 text-center">
                <div className="text-[10px] uppercase tracking-wider text-white/70">Questions</div>
                <div className="text-base font-bold">12 Total</div>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            {/* 3 Section Breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  icon: Code2,
                  title: 'Section 1: Coding Round',
                  count: '2 DSA Problems',
                  weight: '50 Marks',
                  detail: 'Sliding Window & Hashing problems with multi-language IDE and test cases.',
                },
                {
                  icon: Calculator,
                  title: 'Section 2: Quantitative Aptitude',
                  count: '5 Timed MCQs',
                  weight: '25 Marks',
                  detail: 'Time & Work, Probability, Percentages, Speed & Distance, Logical Series.',
                },
                {
                  icon: Cpu,
                  title: 'Section 3: CS & Technical MCQs',
                  count: '5 Timed MCQs',
                  weight: '25 Marks',
                  detail: 'DBMS B+ Tree Indexing, OS Deadlocks, HTTP Status Codes, OOP, Complexity.',
                },
              ].map((sec, idx) => {
                const Icon = sec.icon;
                return (
                  <div
                    key={sec.title}
                    style={{ animationDelay: `${idx * 60}ms` }}
                    className="p-4 rounded-[8px] border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315] space-y-2 animate-fade-slide"
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-8 h-8 rounded-[6px] bg-[#0A66C2]/10 text-[#0A66C2] flex items-center justify-center">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="px-2 py-0.5 rounded bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9] text-[10px] font-bold">
                        {sec.weight}
                      </span>
                    </div>
                    <div className="text-sm font-bold">{sec.title}</div>
                    <div className="text-xs font-semibold text-[#057642]">{sec.count}</div>
                    <p className="text-xs text-[#65676B] dark:text-[#9AA0A6] leading-relaxed">
                      {sec.detail}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Proctoring Rules */}
            <div className="p-4 rounded-[8px] border border-[#E2E8F0] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23] space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold">
                <ShieldAlert className="w-4 h-4 text-[#0A66C2]" />
                <span>Assessment Environment & Guidelines</span>
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#65676B] dark:text-[#9AA0A6]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#057642] shrink-0" />
                  Opens in fullscreen mode automatically when you begin
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#057642] shrink-0" />
                  Tab switches are monitored and logged in your scorecard
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#057642] shrink-0" />
                  Switch freely between Coding, Aptitude, and CS sections
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#057642] shrink-0" />
                  Auto-submits all saved responses when the 45:00 timer ends
                </li>
              </ul>

              <label className="flex items-center gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#2D3238] text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="rounded border-[#CBD5E1] text-[#0A66C2]"
                />
                <span>I am ready to take this 45-minute assessment in fullscreen mode.</span>
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={!agreed}
                onClick={startLiveTest}
                className="px-6 py-2.5 rounded-[6px] bg-[#0A66C2] hover:bg-[#004182] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 shadow-sm"
              >
                <Maximize2 className="w-4 h-4" />
                <span>Enter Fullscreen & Start Live Test</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 3. RESULT SCORECARD
  if (phase === 'result' && resultSummary) {
    return (
      <div className="space-y-4 animate-page-enter">
        <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] saas-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0] dark:border-[#2D3238]">
            <div>
              <span
                className={`px-2.5 py-0.5 rounded-[4px] text-[11px] font-bold border ${
                  resultSummary.qualified
                    ? 'bg-[#057642]/10 text-[#057642] border-[#057642]/25'
                    : 'bg-amber-500/10 text-amber-700 border-amber-500/25'
                }`}
              >
                {resultSummary.qualified
                  ? 'Qualified — Shortlisted for Technical Interview'
                  : 'Below Cutoff (60/100) — Keep Practicing'}
              </span>
              <h2 className="text-xl font-bold mt-2">Company Online Assessment Scorecard</h2>
              <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                Time taken: {resultSummary.timeUsedLabel} • Tab switches detected: {resultSummary.tabSwitches}
                {resultSummary.autoExpired ? ' • Auto-submitted on timer expiry' : ''}
              </p>
            </div>
            <div className="text-right">
              <div className="text-4xl font-bold text-[#0A66C2]">
                {resultSummary.totalScore}
                <span className="text-base font-normal text-[#65676B]">/100</span>
              </div>
              <div className="text-xs font-medium text-[#65676B]">Final OA Score</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-[8px] border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]">
              <div className="text-xs text-[#65676B] dark:text-[#9AA0A6]">Coding Section</div>
              <div className="text-2xl font-bold mt-1">
                {resultSummary.codingSolved} / {resultSummary.codingTotal}
              </div>
              <div className="text-[11px] text-[#057642] font-medium mt-0.5">
                {resultSummary.codingSolved * 25} / 50 marks
              </div>
            </div>
            <div className="p-4 rounded-[8px] border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]">
              <div className="text-xs text-[#65676B] dark:text-[#9AA0A6]">Aptitude Section</div>
              <div className="text-2xl font-bold mt-1">
                {resultSummary.aptCorrect} / {resultSummary.aptTotal}
              </div>
              <div className="text-[11px] text-[#0A66C2] font-medium mt-0.5">
                {Math.round((resultSummary.aptCorrect / resultSummary.aptTotal) * 25)} / 25 marks
              </div>
            </div>
            <div className="p-4 rounded-[8px] border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]">
              <div className="text-xs text-[#65676B] dark:text-[#9AA0A6]">CS Fundamentals</div>
              <div className="text-2xl font-bold mt-1">
                {resultSummary.csCorrect} / {resultSummary.csTotal}
              </div>
              <div className="text-[11px] text-[#0A66C2] font-medium mt-0.5">
                {Math.round((resultSummary.csCorrect / resultSummary.csTotal) * 25)} / 25 marks
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold">MCQ Answer Review</h3>
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {resultSummary.mcqReview.map((item, idx) => {
                const ok = item.userChoice === item.correctIndex;
                return (
                  <div
                    key={item.id}
                    className="p-3 rounded-[6px] border border-[#E2E8F0] dark:border-[#2D3238] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 font-semibold">
                      <span>
                        Q{idx + 1}. {item.question}
                      </span>
                      <span className={ok ? 'text-[#057642]' : 'text-[#B24020]'}>
                        {ok ? 'Correct' : item.userChoice === undefined ? 'Unattempted' : 'Incorrect'}
                      </span>
                    </div>
                    <div className="text-[#65676B] dark:text-[#9AA0A6]">{item.explanation}</div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#2D3238]">
            <button
              type="button"
              onClick={onViewHistory}
              className="px-4 py-2 rounded-[6px] border border-[#E2E8F0] dark:border-[#2D3238] text-xs font-semibold flex items-center gap-1.5"
            >
              <Award className="w-3.5 h-3.5 text-[#0A66C2]" />
              View Attempt History
            </button>
            <button
              type="button"
              onClick={() => setPhase('lobby')}
              className="px-4 py-2 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retake Live Test
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. FULLSCREEN EXAM WORKSPACE (portaled to document.body so sidebar/header never show)
  const timerUrgent = timeLeft <= 300;

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-[#F3F5F8] dark:bg-[#0F1216] text-[#0F172A] dark:text-[#E9ECEF] flex flex-col animate-fade-slide">
      {/* Exam Top Proctoring Header */}
      <header className="h-14 px-4 bg-[#0F172A] text-white border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-7 h-7 rounded-[6px] bg-[#0A66C2] flex items-center justify-center font-bold text-xs shrink-0">
            OA
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold truncate">
              JobReady Company Online Assessment
            </div>
            <div className="text-[10px] text-white/70 hidden sm:block">
              Section: {currentItem.sectionLabel} • Question {activeIdx + 1} of {allItems.length}
            </div>
          </div>
        </div>

        {/* Section Quick-Switch Pills */}
        <div className="hidden lg:flex items-center gap-1 bg-white/10 p-1 rounded-[6px]">
          {[
            { id: 'coding', label: '1. Coding (2)', targetIdx: 0 },
            { id: 'aptitude', label: '2. Aptitude (5)', targetIdx: 2 },
            { id: 'cs', label: '3. CS & Tech (5)', targetIdx: 7 },
          ].map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => {
                setActiveIdx(sec.targetIdx);
                setActiveCaseTab(0);
              }}
              className={`px-3 py-1 rounded-[4px] text-xs font-semibold transition-colors ${
                currentItem.section === sec.id
                  ? 'bg-[#0A66C2] text-white'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              {sec.label}
            </button>
          ))}
        </div>

        {/* Proctoring Controls & Timer */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={isFullscreen ? exitBrowserFullscreen : requestBrowserFullscreen}
            title={isFullscreen ? 'Exit browser fullscreen' : 'Re-enter fullscreen'}
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-white/10 hover:bg-white/20 text-[11px] font-medium"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Fullscreen</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5 text-amber-300" />
                <span>Re-enter Fullscreen</span>
              </>
            )}
          </button>

          <span
            className={`hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-[11px] font-semibold ${
              tabSwitches > 0
                ? 'bg-[#B24020]/30 text-red-200 border border-red-400/30'
                : 'bg-white/10 text-white/80'
            }`}
          >
            <Lock className="w-3 h-3" />
            Tab switches: {tabSwitches}
          </span>

          <div
            className={`px-3 py-1 rounded-[6px] text-xs font-mono-code font-bold flex items-center gap-1.5 ${
              timerUrgent ? 'bg-[#B24020] text-white' : 'bg-white/15 text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{formatClock(timeLeft)}</span>
          </div>

          <button
            type="button"
            onClick={() => setConfirmSubmitOpen(true)}
            className="px-3.5 py-1.5 rounded-[6px] bg-[#057642] hover:bg-[#046036] text-white text-xs font-semibold"
          >
            Submit Test
          </button>
        </div>
      </header>

      {/* Main Split Workspace: Navigator + Question Area */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {/* Question Palette */}
        <aside className="md:w-64 bg-white dark:bg-[#1B1F23] border-b md:border-b-0 md:border-r border-[#E2E8F0] dark:border-[#2D3238] p-3.5 overflow-y-auto shrink-0 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold">Question Palette</span>
            <span className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
              {totalAnsweredCount}/{allItems.length} done
            </span>
          </div>

          {[
            { key: 'coding', label: 'Coding (2)' },
            { key: 'aptitude', label: 'Aptitude (5)' },
            { key: 'cs', label: 'CS & Tech (5)' },
          ].map((group) => (
            <div key={group.key} className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#65676B] dark:text-[#9AA0A6]">
                {group.label}
              </div>
              <div className="grid grid-cols-5 md:grid-cols-4 gap-1.5">
                {allItems
                  .map((item, idx) => ({ item, idx }))
                  .filter(({ item }) => item.section === group.key)
                  .map(({ item, idx }) => {
                    const isCurr = idx === activeIdx;
                    const answered = isAnswered(item);
                    const flagged = Boolean(flaggedIds[item.uid]);
                    return (
                      <button
                        key={item.uid}
                        type="button"
                        onClick={() => {
                          setActiveIdx(idx);
                          setActiveCaseTab(0);
                        }}
                        className={`relative h-8 rounded-[6px] text-xs font-bold border transition-all ${
                          isCurr
                            ? 'bg-[#0A66C2] text-white border-[#0A66C2] ring-2 ring-[#0A66C2]/25'
                            : flagged
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40'
                              : answered
                                ? 'bg-[#057642]/15 text-[#057642] border-[#057642]/40'
                                : 'bg-[#F8FAFC] dark:bg-[#111315] text-[#65676B] border-[#E2E8F0] dark:border-[#2D3238]'
                        }`}
                      >
                        {item.shortLabel}
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}

          <div className="hidden md:block pt-3 border-t border-[#E2E8F0] dark:border-[#2D3238] space-y-1.5 text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-[#057642]/20 border border-[#057642]/50" />
              <span>Answered / Submitted</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-amber-500/20 border border-amber-500/50" />
              <span>Marked for Review ({totalFlaggedCount})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-[#0A66C2]" />
              <span>Current Question</span>
            </div>
          </div>
        </aside>

        {/* Active Question Panel */}
        <section className="flex-1 min-w-0 overflow-y-auto p-4 lg:p-5">
          {isCoding ? (
            <div key={activeQ.id} className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full animate-fade-slide">
              {/* Coding Statement */}
              <div className="lg:col-span-5 bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-5 space-y-4 overflow-y-auto">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold text-[#0A66C2]">
                      Coding Problem {activeIdx + 1} of 2 • 25 Marks
                    </div>
                    <h2 className="text-base font-bold mt-0.5">{activeQ.title}</h2>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-[4px] border text-[11px] font-semibold shrink-0 ${difficultyBadge(
                      activeQ.difficulty
                    )}`}
                  >
                    {activeQ.difficulty}
                  </span>
                </div>

                <p className="text-xs sm:text-sm leading-relaxed">{activeQ.statement}</p>

                <div className="space-y-2.5">
                  {activeQ.examples.map((ex, i) => (
                    <div
                      key={i}
                      className="p-3 rounded-[6px] bg-[#F8FAFC] dark:bg-[#111315] border border-[#E2E8F0] dark:border-[#2D3238] font-mono-code text-xs space-y-1"
                    >
                      <div>
                        <span className="font-semibold">Input:</span> {ex.input}
                      </div>
                      <div>
                        <span className="font-semibold">Output:</span> {ex.output}
                      </div>
                      {ex.explanation && (
                        <div className="text-[#65676B] dark:text-[#9AA0A6]">{ex.explanation}</div>
                      )}
                    </div>
                  ))}
                </div>

                <div>
                  <h3 className="text-xs font-semibold mb-1.5">Constraints</h3>
                  <ul className="list-disc pl-4 space-y-1 text-xs font-mono-code text-[#65676B] dark:text-[#9AA0A6]">
                    {activeQ.constraints.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Dark Coding IDE */}
              <div className="lg:col-span-7 flex flex-col gap-3">
                <div className="border border-[#2D3238] rounded-[10px] overflow-hidden flex flex-col bg-[#0F172A] text-[#E2E8F0]">
                  <div className="px-4 py-2 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-2 bg-[#1E293B]">
                    <div className="flex items-center gap-2">
                      <Terminal className="w-3.5 h-3.5 text-sky-400" />
                      <select
                        value={language}
                        onChange={(e) => handleLanguageChange(e.target.value)}
                        aria-label="Select programming language"
                        className="px-2.5 py-1 rounded-[4px] border border-[#334155] bg-[#0F172A] text-[#E2E8F0] text-xs font-medium"
                      >
                        <option value="JavaScript">JavaScript</option>
                        <option value="Python">Python</option>
                        <option value="C++">C++</option>
                        <option value="Java">Java</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleRunSample}
                        className="px-3 py-1.5 rounded-[6px] border border-[#334155] bg-[#0F172A] hover:bg-[#334155] text-xs font-semibold flex items-center gap-1"
                      >
                        <Play className="w-3 h-3" />
                        Run Sample
                      </button>
                      <button
                        type="button"
                        onClick={handleSubmitCoding}
                        className="px-3.5 py-1.5 rounded-[6px] bg-[#057642] hover:bg-[#046036] text-white text-xs font-semibold flex items-center gap-1"
                      >
                        {submittedCoding[activeQ.id] ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Saved
                          </>
                        ) : (
                          <>
                            <Send className="w-3 h-3" />
                            Submit Code
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={12}
                    spellCheck={false}
                    value={codeByQ[activeQ.id] || ''}
                    onChange={(e) =>
                      setCodeByQ((prev) => ({ ...prev, [activeQ.id]: e.target.value }))
                    }
                    className="w-full p-4 font-mono-code text-xs leading-5 bg-[#0F172A] text-[#E2E8F0] focus:outline-none resize-y"
                  />
                </div>

                {/* Console */}
                <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">Sample Testcase Output</span>
                    {submittedCoding[activeQ.id] && (
                      <span className="text-[11px] font-semibold text-[#057642]">
                        Solution locked & saved for grading
                      </span>
                    )}
                  </div>
                  {!testResultsByQ[activeQ.id] ? (
                    <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                      Click Run Sample to verify test cases, then Submit Code before moving on.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {testResultsByQ[activeQ.id].map((tc, cIdx) => (
                          <button
                            key={tc.name}
                            type="button"
                            onClick={() => setActiveCaseTab(cIdx)}
                            className={`px-2.5 py-1 rounded-[6px] text-xs font-medium border flex items-center gap-1 ${
                              activeCaseTab === cIdx
                                ? 'border-[#0A66C2] bg-[#0A66C2]/10 text-[#0A66C2]'
                                : 'border-[#E2E8F0] dark:border-[#2D3238]'
                            }`}
                          >
                            {tc.passed ? (
                              <CheckCircle2 className="w-3 h-3 text-[#057642]" />
                            ) : (
                              <XCircle className="w-3 h-3 text-[#B24020]" />
                            )}
                            Case {cIdx + 1}
                          </button>
                        ))}
                      </div>
                      {testResultsByQ[activeQ.id][activeCaseTab] && (
                        <div className="p-2.5 rounded-[6px] bg-[#F8FAFC] dark:bg-[#111315] border border-[#E2E8F0] dark:border-[#2D3238] font-mono-code text-xs space-y-1">
                          <div>{testResultsByQ[activeQ.id][activeCaseTab].name}</div>
                          <div>
                            Expected: {testResultsByQ[activeQ.id][activeCaseTab].expected} | Actual:{' '}
                            <span className="text-[#057642] font-semibold">
                              {testResultsByQ[activeQ.id][activeCaseTab].actual}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Prev / Next Navigation */}
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    disabled={activeIdx === 0}
                    onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
                    className="px-4 py-2 rounded-[6px] border border-[#E2E8F0] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23] text-xs font-semibold disabled:opacity-40 flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveIdx((i) => Math.min(allItems.length - 1, i + 1))}
                    className="px-4 py-2 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold flex items-center gap-1"
                  >
                    Next Question
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* MCQ QUESTION VIEW */
            <div key={activeQ.id} className="max-w-3xl mx-auto bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] saas-card p-6 space-y-5 animate-fade-slide">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-[4px] bg-[#0A66C2]/10 text-[#0A66C2] text-[11px] font-bold">
                    {currentItem.sectionLabel} • 5 Marks
                  </span>
                  <span className="px-2.5 py-0.5 rounded-[4px] bg-[#F4F2EE] dark:bg-[#252A30] text-[11px] font-semibold">
                    {activeQ.topic}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => toggleFlag(currentItem.uid)}
                  className={`px-2.5 py-1 rounded-[6px] border text-xs font-medium flex items-center gap-1.5 ${
                    flaggedIds[currentItem.uid]
                      ? 'border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      : 'border-[#E2E8F0] dark:border-[#2D3238] text-[#65676B]'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  {flaggedIds[currentItem.uid] ? 'Flagged' : 'Mark for Review'}
                </button>
              </div>

              <h2 className="text-base sm:text-lg font-bold leading-snug">
                {currentItem.shortLabel}. {activeQ.question}
              </h2>

              <div className="space-y-2.5">
                {activeQ.options.map((opt, oIdx) => {
                  const picked = mcqAnswers[activeQ.id] === oIdx;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        setMcqAnswers((prev) => ({ ...prev, [activeQ.id]: oIdx }))
                      }
                      className={`w-full text-left p-3.5 rounded-[8px] border text-sm transition-colors flex items-center gap-3 ${
                        picked
                          ? 'border-[#0A66C2] bg-[#0A66C2]/10 font-medium'
                          : 'border-[#E2E8F0] dark:border-[#2D3238] hover:border-[#191919]'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-[4px] text-xs font-bold flex items-center justify-center shrink-0 ${
                          picked
                            ? 'bg-[#0A66C2] text-white'
                            : 'bg-[#F4F2EE] dark:bg-[#252A30] text-[#65676B]'
                        }`}
                      >
                        {OPTION_KEYS[oIdx]}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E2E8F0] dark:border-[#2D3238]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={activeIdx === 0}
                    onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
                    className="px-3.5 py-2 rounded-[6px] border border-[#E2E8F0] dark:border-[#2D3238] text-xs font-semibold disabled:opacity-40 flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMcqAnswers((prev) => {
                        const next = { ...prev };
                        delete next[activeQ.id];
                        return next;
                      })
                    }
                    className="px-3 py-2 rounded-[6px] text-xs font-medium text-[#65676B] hover:text-[#B24020]"
                  >
                    Clear Response
                  </button>
                </div>

                {activeIdx < allItems.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setActiveIdx((i) => i + 1)}
                    className="px-5 py-2 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold flex items-center gap-1"
                  >
                    Save & Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmSubmitOpen(true)}
                    className="px-5 py-2 rounded-[6px] bg-[#057642] text-white text-xs font-semibold"
                  >
                    Finish & Submit Test
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Confirm Submit Modal */}
      {confirmSubmitOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[10000] bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] max-w-md w-full p-5 space-y-4 shadow-2xl animate-modal-in">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-base font-bold">Submit Online Assessment?</h3>
                <p className="text-xs text-[#65676B] dark:text-[#9AA0A6] mt-1">
                  You have completed {totalAnsweredCount} of {allItems.length} questions ({totalFlaggedCount} marked for review). Once submitted, answers cannot be edited.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="p-2.5 rounded-[6px] bg-[#F8FAFC] dark:bg-[#111315] border border-[#E2E8F0] dark:border-[#2D3238]">
                <div className="font-bold">{Object.keys(submittedCoding).length}/2</div>
                <div className="text-[10px] text-[#65676B]">Coding</div>
              </div>
              <div className="p-2.5 rounded-[6px] bg-[#F8FAFC] dark:bg-[#111315] border border-[#E2E8F0] dark:border-[#2D3238]">
                <div className="font-bold">
                  {aptitudeQuestions.filter((q) => mcqAnswers[q.id] !== undefined).length}/5
                </div>
                <div className="text-[10px] text-[#65676B]">Aptitude</div>
              </div>
              <div className="p-2.5 rounded-[6px] bg-[#F8FAFC] dark:bg-[#111315] border border-[#E2E8F0] dark:border-[#2D3238]">
                <div className="font-bold">
                  {csQuestions.filter((q) => mcqAnswers[q.id] !== undefined).length}/5
                </div>
                <div className="text-[10px] text-[#65676B]">CS & Tech</div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="px-4 py-2 rounded-[6px] border border-[#E2E8F0] dark:border-[#2D3238] text-xs font-semibold"
              >
                Resume Test
              </button>
              <button
                type="button"
                onClick={() => finalizeTest(false)}
                className="px-5 py-2 rounded-[6px] bg-[#057642] text-white text-xs font-semibold"
              >
                Confirm & Submit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}
