import React, { useState, useEffect } from 'react';
import {
  Play,
  Send,
  Clock,
  CheckCircle2,
  XCircle,
  Mic,
  MicOff,
  ArrowRight,
  TrendingUp,
  RotateCcw,
  AlertTriangle,
  Code2,
  Calculator,
  Cpu,
  Target,
  Terminal,
  Award,
  Check,
  ChevronRight,
  Crown,
  Lock,
  Sparkles,
} from 'lucide-react';
import {
  PRACTICE_TRACKS,
  CODING_QUESTIONS_BY_ROLE,
  INTERVIEW_QUESTIONS_BY_ROLE,
  APTITUDE_QUESTIONS,
  CS_FUNDAMENTAL_QUESTIONS,
} from '../../data/mock.js';
import { useApp } from '../context/AppContext.jsx';
import LiveCompanyTest from '../components/practice/LiveCompanyTest.jsx';
import MockInterviewArena from '../components/practice/MockInterviewArena.jsx';
import CareerAimAndTestCard from '../components/student/CareerAimAndTestCard.jsx';

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function difficultyBadgeClass(level) {
  if (level === 'Easy') return 'bg-[#057642]/10 text-[#057642] border-[#057642]/25';
  if (level === 'Hard') return 'bg-[#B24020]/10 text-[#B24020] border-[#B24020]/25';
  return 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25';
}

function RadarChart({ data }) {
  const size = 220;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 75;
  const n = data.length;

  const getPoint = (idx, pct) => {
    const angle = (Math.PI * 2 * idx) / n - Math.PI / 2;
    const r = (radius * pct) / 100;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  };

  const rings = [25, 50, 75, 100];
  const polygonPoints = data
    .map((d, i) => getPoint(i, d.score).join(','))
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="w-full max-w-[240px] mx-auto overflow-visible"
      role="img"
      aria-label="Topic strength radar chart"
    >
      {rings.map((ring) => (
        <polygon
          key={ring}
          points={data.map((_, i) => getPoint(i, ring).join(',')).join(' ')}
          fill="none"
          stroke="currentColor"
          className="text-[#E0DFDC] dark:text-[#2D3238]"
          strokeWidth="1"
        />
      ))}
      {data.map((_, i) => {
        const [x, y] = getPoint(i, 100);
        return (
          <line
            key={i}
            x1={cx}
            y1={cy}
            x2={x}
            y2={y}
            stroke="currentColor"
            className="text-[#E0DFDC] dark:text-[#2D3238]"
            strokeWidth="1"
          />
        );
      })}
      <polygon
        points={polygonPoints}
        fill="#0A66C2"
        fillOpacity="0.18"
        stroke="#0A66C2"
        strokeWidth="2"
      />
      {data.map((d, i) => {
        const [x, y] = getPoint(i, d.score);
        const [lx, ly] = getPoint(i, 122);
        return (
          <g key={d.topic}>
            <circle cx={x} cy={y} r="3.5" fill="#0A66C2" />
            <text
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="middle"
              className="fill-[#65676B] dark:fill-[#9AA0A6] text-[9px] font-medium"
            >
              {d.topic}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function TrendLineChart({ history }) {
  if (!history.length) return null;
  const width = 520;
  const height = 150;
  const padX = 36;
  const padY = 20;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const points = history.map((h, i) => {
    const x =
      history.length === 1
        ? padX + innerW / 2
        : padX + (i / (history.length - 1)) * innerW;
    const y = padY + innerH - ((h.score - 30) / 70) * innerH;
    return { x, y, ...h };
  });

  const polyline = points.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-36"
      role="img"
      aria-label="Readiness trend line"
    >
      {[40, 60, 80, 100].map((val) => {
        const y = padY + innerH - ((val - 30) / 70) * innerH;
        return (
          <g key={val}>
            <line
              x1={padX}
              y1={y}
              x2={width - padX}
              y2={y}
              stroke="currentColor"
              className="text-[#E0DFDC] dark:text-[#2D3238]"
              strokeDasharray="3 3"
            />
            <text
              x={padX - 8}
              y={y}
              textAnchor="end"
              dominantBaseline="middle"
              className="fill-[#65676B] text-[10px]"
            >
              {val}
            </text>
          </g>
        );
      })}
      <polyline fill="none" stroke="#0A66C2" strokeWidth="2.5" points={polyline} />
      {points.map((p) => (
        <g key={p.id}>
          <circle cx={p.x} cy={p.y} r="4.5" fill="#0A66C2" stroke="#fff" strokeWidth="1.5" />
          <text
            x={p.x}
            y={height - 4}
            textAnchor="middle"
            className="fill-[#65676B] text-[9px]"
          >
            {p.date.replace(', 2026', '')}
          </text>
        </g>
      ))}
    </svg>
  );
}

const TRACK_ICONS = {
  coding: Code2,
  aptitude: Calculator,
  cs: Cpu,
};

const OPTION_KEYS = ['A', 'B', 'C', 'D'];

export default function PracticePage() {
  const {
    student,
    studentDashboard,
    refreshStudentData,
    atsScore,
    practiceHistory,
    addPracticeAttempt,
    addPlanActions,
    addToast,
    entitlements,
    openUpgradeModal,
  } = useApp();

  const [topTab, setTopTab] = useState('practice'); // 'practice' | 'history'
  const [step, setStep] = useState(1); // 1: setup, 2: coding/mcq, 3: interview (coding only), 4: result

  // Step 1: Setup
  const [selectedTrack, setSelectedTrack] = useState('coding');
  const [duration, setDuration] = useState(30);
  const [difficulty, setDifficulty] = useState('Medium');

  // Step 2A: Coding Round
  const codingQuestions = CODING_QUESTIONS_BY_ROLE['software-developer'];
  const [activeQIndex, setActiveQIndex] = useState(0);
  const [activeCaseTab, setActiveCaseTab] = useState(0);
  const [language, setLanguage] = useState('JavaScript');
  const [codeByQ, setCodeByQ] = useState({});
  const [testResultsByQ, setTestResultsByQ] = useState({});
  const [submittedByQ, setSubmittedByQ] = useState({});
  const [totalTimeLeft, setTotalTimeLeft] = useState(30 * 60);
  const [qTimeSpent, setQTimeSpent] = useState([0, 0, 0]);
  const [autoSubmitMsg, setAutoSubmitMsg] = useState('');

  // Step 2B: MCQ Round (Aptitude / CS Fundamentals)
  const mcqQuestions =
    selectedTrack === 'aptitude' ? APTITUDE_QUESTIONS : CS_FUNDAMENTAL_QUESTIONS;
  const [mcqIndex, setMcqIndex] = useState(0);
  const [mcqSelected, setMcqSelected] = useState({});

  // Step 3: Interview Round (after Coding)
  const interviewQuestions = INTERVIEW_QUESTIONS_BY_ROLE['software-developer'];
  const [activeIQIndex, setActiveIQIndex] = useState(0);
  const [answerTimer, setAnswerTimer] = useState(120);
  const [interviewAnswers, setInterviewAnswers] = useState({});
  const [isRecording, setIsRecording] = useState(false);

  // Step 4: Result
  const [latestResult, setLatestResult] = useState(null);

  // Timer for Step 2 (Coding or MCQ)
  useEffect(() => {
    if (step !== 2) return;
    const timer = setInterval(() => {
      setTotalTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          if (selectedTrack === 'coding') {
            setAutoSubmitMsg('Time expired — coding round auto-submitted.');
            setStep(3);
            setActiveIQIndex(0);
            setAnswerTimer(120);
          } else {
            finishMcqAndScore('Time expired — assessment auto-submitted.');
          }
          return 0;
        }
        return prev - 1;
      });
      if (selectedTrack === 'coding') {
        setQTimeSpent((prev) =>
          prev.map((t, idx) => (idx === activeQIndex ? t + 1 : t))
        );
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [step, activeQIndex, selectedTrack]);

  // Interview 2-minute answer ring timer
  useEffect(() => {
    if (step !== 3) return;
    const timer = setInterval(() => {
      setAnswerTimer((prev) => {
        if (prev <= 1) {
          if (activeIQIndex < interviewQuestions.length - 1) {
            setAutoSubmitMsg('2-minute timer ended — moved to next question.');
            setActiveIQIndex((i) => i + 1);
            return 120;
          } else {
            finishCodingInterviewAndScore(
              '2-minute timer ended — interview round auto-submitted.'
            );
            return 0;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [step, activeIQIndex, interviewQuestions.length]);

  const startPractice = () => {
    setTotalTimeLeft(duration * 60);
    setAutoSubmitMsg('');
    if (selectedTrack === 'coding') {
      const initialCode = {};
      codingQuestions.forEach((q) => {
        initialCode[q.id] = q.starterCode[language] || q.starterCode.JavaScript;
      });
      setCodeByQ(initialCode);
      setTestResultsByQ({});
      setSubmittedByQ({});
      setActiveQIndex(0);
      setActiveCaseTab(0);
      setQTimeSpent([0, 0, 0]);
      setInterviewAnswers({});
    } else {
      setMcqIndex(0);
      setMcqSelected({});
    }
    setStep(2);
  };

  const activeQ = codingQuestions[activeQIndex];

  const handleLanguageChange = (nextLang) => {
    setLanguage(nextLang);
    setCodeByQ((prev) => ({
      ...prev,
      [activeQ.id]: activeQ.starterCode[nextLang] || '',
    }));
  };

  const handleRunCode = () => {
    setTestResultsByQ((prev) => ({
      ...prev,
      [activeQ.id]: activeQ.testCases,
    }));
    setActiveCaseTab(0);
  };

  const handleSubmitCode = () => {
    setTestResultsByQ((prev) => ({
      ...prev,
      [activeQ.id]: activeQ.testCases,
    }));
    setSubmittedByQ((prev) => ({ ...prev, [activeQ.id]: true }));
    addToast(`Solution submitted for ${activeQ.title}`);
  };

  const proceedToInterview = () => {
    setAutoSubmitMsg('');
    setActiveIQIndex(0);
    setAnswerTimer(120);
    setIsRecording(false);
    setStep(3);
  };

  const finishMcqAndScore = (expiredMsg = '') => {
    if (expiredMsg) setAutoSubmitMsg(expiredMsg);
    let correct = 0;
    mcqQuestions.forEach((q) => {
      if (mcqSelected[q.id] === q.correctIndex) correct++;
    });
    const pct = Math.round((correct / mcqQuestions.length) * 100);
    const trackObj = PRACTICE_TRACKS.find((t) => t.id === selectedTrack);
    const prevAttempt = practiceHistory[practiceHistory.length - 1];

    const radar = mcqQuestions.map((q) => ({
      topic: q.topic,
      score: mcqSelected[q.id] === q.correctIndex ? 90 : 45,
    }));

    const recommendations =
      selectedTrack === 'aptitude'
        ? [
            'Practice 10 Probability & Permutation problems under 15 minutes',
            'Review Time & Work shortcut ratios for campus OA tests',
            'Retake Quantitative Aptitude set to cross 80% accuracy',
          ]
        : [
            'Review PostgreSQL B+ Tree indexing and query plans',
            'Revise OS Deadlock Coffman conditions and mutex locks',
            'Practice 5 REST status code & OOP design questions',
          ];

    const newAttempt = {
      id: `att-${Date.now()}`,
      date: 'Dec 06, 2026',
      role: trackObj.title,
      duration,
      difficulty,
      score: Math.max(40, pct),
      codingScore: pct,
      interviewScore: pct,
      radar,
      qTimeSpent: [45, 52, 38],
      recommendations,
      deltaFromLast: prevAttempt ? Math.max(40, pct) - prevAttempt.score : 0,
      mcqReview: mcqQuestions.map((q) => ({
        ...q,
        userChoice: mcqSelected[q.id],
      })),
    };

    setLatestResult(newAttempt);
    addPracticeAttempt(newAttempt);
    addPlanActions(recommendations);
    setStep(4);
  };

  const finishCodingInterviewAndScore = (expiredMessage = '') => {
    if (expiredMessage) setAutoSubmitMsg(expiredMessage);

    const solvedCount = Object.keys(submittedByQ).length;
    const codingScore = Math.min(95, 55 + solvedCount * 12);
    const answeredCount = Object.values(interviewAnswers).filter(
      (a) => a && a.trim().length > 10
    ).length;
    const interviewScore = Math.min(92, 54 + answeredCount * 7);
    const overall = Math.round((codingScore + interviewScore) / 2);

    const radar = [
      { topic: 'Arrays & Strings', score: Math.min(95, codingScore + 6) },
      { topic: 'Hash Maps', score: codingScore },
      { topic: 'Trees & Graphs', score: Math.max(48, codingScore - 14) },
      { topic: 'System Basics', score: interviewScore },
      { topic: 'Behavioral', score: Math.min(92, interviewScore + 5) },
    ];

    const recommendations = [
      'Solve 3 medium Trees & Graphs problems under 25 minutes',
      'Refine STAR story for Software Developer behavioral round',
      `Review edge-case handling in ${activeQ.title.replace(/^\d+\.\s*/, '')}`,
    ];

    const prevAttempt = practiceHistory[practiceHistory.length - 1];
    const newAttempt = {
      id: `att-${Date.now()}`,
      date: 'Dec 06, 2026',
      role: 'Coding & Technical Interview',
      duration,
      difficulty,
      score: overall,
      codingScore,
      interviewScore,
      radar,
      qTimeSpent,
      recommendations,
      deltaFromLast: prevAttempt ? overall - prevAttempt.score : 0,
    };

    setLatestResult(newAttempt);
    addPracticeAttempt(newAttempt);
    addPlanActions(recommendations);
    setStep(4);
  };

  const handleSubmitInterviewAnswer = () => {
    setIsRecording(false);
    if (activeIQIndex < interviewQuestions.length - 1) {
      setActiveIQIndex((i) => i + 1);
      setAnswerTimer(120);
      setAutoSubmitMsg('');
    } else {
      finishCodingInterviewAndScore();
    }
  };

  const timerColorClass =
    totalTimeLeft <= 60
      ? 'bg-[#B24020] text-white'
      : totalTimeLeft <= 300
        ? 'bg-amber-500 text-white'
        : 'bg-[#F4F2EE] dark:bg-[#252A30] text-[#191919] dark:text-[#E9ECEF]';

  const avgScore =
    practiceHistory.length > 0
      ? Math.round(
          practiceHistory.reduce((acc, item) => acc + item.score, 0) / practiceHistory.length
        )
      : 0;
  const latestHistoryScore =
    practiceHistory.length > 0 ? practiceHistory[practiceHistory.length - 1].score : 0;

  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-6 py-5 space-y-4">
      {(step === 1 || step === 4) && (
        <div className="bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-bold tracking-tight text-[#191919] dark:text-[#E9ECEF]">
              Practice Arena
            </h1>
            <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
              Timed coding assessments, aptitude drills, and structured interview prep
            </p>
          </div>
          <div className="flex items-center gap-1 bg-[#F4F2EE] dark:bg-[#252A30] p-1 rounded-[8px] w-full sm:w-auto max-w-full overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setTopTab('practice')}
              className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                topTab === 'practice'
                  ? 'bg-white dark:bg-[#1B1F23] text-[#191919] dark:text-[#E9ECEF] shadow-xs'
                  : 'text-[#65676B] dark:text-[#9AA0A6]'
              }`}
            >
              Assessment Tracks
            </button>
            <button
              type="button"
              onClick={() => setTopTab('live')}
              className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                topTab === 'live'
                  ? 'bg-white dark:bg-[#1B1F23] text-[#057642] shadow-xs'
                  : 'text-[#65676B] dark:text-[#9AA0A6]'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              Live Test (Company OA)
            </button>
            <button
              type="button"
              onClick={() => setTopTab('interview')}
              className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                topTab === 'interview'
                  ? 'bg-white dark:bg-[#1B1F23] text-[#0A66C2] dark:text-[#378FE9] shadow-xs'
                  : 'text-[#65676B] dark:text-[#9AA0A6]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              AI Mock Interview
            </button>
            <button
              type="button"
              onClick={() => setTopTab('history')}
              className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                topTab === 'history'
                  ? 'bg-white dark:bg-[#1B1F23] text-[#0A66C2] dark:text-[#378FE9] shadow-xs'
                  : 'text-[#65676B] dark:text-[#9AA0A6]'
              }`}
            >
              Attempt History ({practiceHistory.length})
            </button>
          </div>
        </div>
      )}

      {/* LIVE TEST (FULLSCREEN COMPANY OA) */}
      {topTab === 'live' && (step === 1 || step === 4) && (
        <LiveCompanyTest
          onCompleteAttempt={(attempt) => {
            addPracticeAttempt(attempt);
            if (attempt.recommendations) addPlanActions(attempt.recommendations);
            addToast(`Live Company OA completed — Score: ${attempt.score}/100`, {
              type: 'success',
            });
          }}
          onViewHistory={() => setTopTab('history')}
        />
      )}

      {/* AI MOCK INTERVIEW (PRO ₹400) */}
      {topTab === 'interview' && (step === 1 || step === 4) && (
        <MockInterviewArena
          defaultRole={studentDashboard?.profile?.careerAim || student.targetRole}
          onUpgrade={() => openUpgradeModal('mock_interview', 'pro_400')}
          onToast={addToast}
          onSessionCompleted={(session) => {
            if (typeof session.overallScore === 'number') {
              addPracticeAttempt({
                id: session.id,
                role: `AI Interview: ${session.targetRole}`,
                date: new Date().toISOString().slice(0, 10),
                duration: Math.max(1, Math.round((session.durationSeconds || 60) / 60)),
                difficulty: session.difficulty === 'strict' ? 'Hard' : session.difficulty === 'fresher' ? 'Easy' : 'Medium',
                codingScore: session.overallScore,
                score: session.overallScore,
              });
            }
          }}
        />
      )}

      {/* HISTORY TAB */}
      {topTab === 'history' && (step === 1 || step === 4) && (
        <div key="history-view" className="space-y-4 animate-page-enter">
          <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] saas-card p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-sm font-semibold">Readiness Progression</h2>
                <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                  Score progression across your timed mock assessments
                </p>
              </div>
              <TrendingUp className="w-5 h-5 text-[#0A66C2]" />
            </div>
            <TrendLineChart history={practiceHistory} />
          </div>

          <div className="bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E0DFDC] dark:border-[#2D3238] flex items-center justify-between">
              <span className="text-sm font-semibold">Completed Assessments</span>
              <span className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                {practiceHistory.length} sessions logged
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] dark:bg-[#16191D] text-[11px] uppercase tracking-wide text-[#65676B] dark:text-[#9AA0A6] border-b border-[#E0DFDC] dark:border-[#2D3238]">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Track</th>
                    <th className="px-4 py-2.5 font-semibold">Date</th>
                    <th className="px-4 py-2.5 font-semibold">Duration</th>
                    <th className="px-4 py-2.5 font-semibold">Difficulty</th>
                    <th className="px-4 py-2.5 font-semibold">Accuracy</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Overall</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E0DFDC] dark:divide-[#2D3238]">
                  {[...practiceHistory].reverse().map((att) => (
                    <tr key={att.id} className="hover:bg-[#F4F2EE]/40 dark:hover:bg-[#252A30]/40">
                      <td className="px-4 py-3 font-semibold text-[#191919] dark:text-[#E9ECEF]">
                        {att.role}
                      </td>
                      <td className="px-4 py-3 text-[#65676B] dark:text-[#9AA0A6]">{att.date}</td>
                      <td className="px-4 py-3 text-[#65676B] dark:text-[#9AA0A6]">{att.duration} min</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-[4px] border text-[11px] font-semibold ${difficultyBadgeClass(
                            att.difficulty
                          )}`}
                        >
                          {att.difficulty}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium">{att.codingScore}%</td>
                      <td className="px-4 py-3 text-right">
                        <span className="px-2.5 py-0.5 rounded-[4px] bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9] font-bold">
                          {att.score}/100
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* STEP 1: LEETCODE / INTERVIEWBIT STYLE PRACTICE DASHBOARD */}
      {topTab === 'practice' && step === 1 && (
        <div key="practice-setup" className="space-y-4 animate-page-enter">
          <CareerAimAndTestCard
            atsScore={atsScore ?? studentDashboard?.profile?.atsScore}
            careerAim={studentDashboard?.profile?.careerAim || student.targetRole}
            aimConfirmed={studentDashboard?.profile?.aimConfirmed}
            skillRoadmap={studentDashboard?.profile?.skillRoadmap}
            latestTest={studentDashboard?.latestTest}
            onStateUpdated={refreshStudentData}
          />

          {/* Targeted Practice for Your Weak Points (₹300+ Growth & Pro) */}
          {(() => {
            const gapWeak = (studentDashboard?.gapReport?.missingSkills || []).map((m) => ({
              topic: m.skill || m,
              hint: m.howToLearn || m.whyMatters || 'Core skill gap for your dream role',
              track: /sql|db|os|network|system|api|cloud|docker/i.test(String(m.skill || m))
                ? 'cs'
                : /aptitude|math|prob|quant/i.test(String(m.skill || m))
                  ? 'aptitude'
                  : 'coding',
            }));
            const testWeak = (studentDashboard?.latestTest?.weakTopics || []).map((t) => ({
              topic: t,
              hint: 'Flagged in your latest 10-MCQ Quick Test',
              track: /sql|os|db|network|oop|system/i.test(String(t)) ? 'cs' : 'coding',
            }));
            const combinedWeak = [...testWeak, ...gapWeak].slice(0, 4);
            const weakUnlocked = Boolean(entitlements?.weakPointPractice);

            return (
              <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold flex items-center gap-1.5">
                      <Target className="w-4 h-4 text-amber-600" />
                      <span>Practice for Your Weak Points</span>
                    </h2>
                    <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                      Targeted drills built from your dream-role gaps and test weak topics
                    </p>
                  </div>
                  {!weakUnlocked && (
                    <button
                      type="button"
                      onClick={() => openUpgradeModal('weak_point_practice', 'growth_300')}
                      className="px-3 py-1.5 rounded-full bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Crown className="w-3.5 h-3.5 text-amber-300" />
                      <span>Unlock in ₹300/mo</span>
                    </button>
                  )}
                </div>

                {!weakUnlocked ? (
                  <div className="p-3.5 rounded-[8px] border border-dashed border-[#CBD5E1] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 text-[#65676B] dark:text-[#9AA0A6]">
                      <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        {combinedWeak.length > 0
                          ? `Detected weak points: ${combinedWeak.map((w) => w.topic).join(', ')}. Upgrade to Growth Plan (₹300/mo) to practice them.`
                          : 'Upgrade to Growth Plan (₹300/mo) or JobReady Pro (₹400/mo) for targeted weak-point practice drills.'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openUpgradeModal('weak_point_practice', 'growth_300')}
                      className="px-3 py-1.5 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold cursor-pointer"
                    >
                      Upgrade Plan
                    </button>
                  </div>
                ) : combinedWeak.length === 0 ? (
                  <div className="p-3 rounded-[8px] bg-[#F8FAFC] dark:bg-[#16191D] text-xs text-[#65676B] dark:text-[#9AA0A6]">
                    Take the Quick Role Readiness Test above or set your dream role on Home to populate personalized weak-point drills.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {combinedWeak.map((item, idx) => (
                      <div
                        key={`${item.topic}-${idx}`}
                        className="p-3 rounded-[8px] border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#191919] dark:text-[#E9ECEF] truncate">
                            {item.topic}
                          </div>
                          <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6] truncate">
                            {item.hint}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTrack(item.track);
                            addToast(`Loaded ${item.track.toUpperCase()} drill for ${item.topic}`);
                            startPractice();
                          }}
                          className="px-3 py-1.5 rounded-[6px] bg-[#0A66C2] hover:bg-[#004182] text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                        >
                          Practice Drill
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
          {/* Performance Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] saas-card saas-card-interactive px-4 py-3 animate-fade-slide">
              <div className="text-[11px] font-medium text-[#65676B] dark:text-[#9AA0A6]">
                Sessions Completed
              </div>
              <div className="text-xl font-bold mt-0.5">{practiceHistory.length}</div>
            </div>
            <div style={{ animationDelay: '50ms' }} className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] saas-card saas-card-interactive px-4 py-3 animate-fade-slide">
              <div className="text-[11px] font-medium text-[#65676B] dark:text-[#9AA0A6]">
                Latest Score
              </div>
              <div className="text-xl font-bold mt-0.5 text-[#0A66C2] dark:text-[#378FE9]">
                {latestHistoryScore}/100
              </div>
            </div>
            <div style={{ animationDelay: '100ms' }} className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] saas-card saas-card-interactive px-4 py-3 animate-fade-slide">
              <div className="text-[11px] font-medium text-[#65676B] dark:text-[#9AA0A6]">
                Average Score
              </div>
              <div className="text-xl font-bold mt-0.5 text-[#057642]">{avgScore}/100</div>
            </div>
            <div style={{ animationDelay: '150ms' }} className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] saas-card saas-card-interactive px-4 py-3 animate-fade-slide">
              <div className="text-[11px] font-medium text-[#65676B] dark:text-[#9AA0A6]">
                Target Role
              </div>
              <div className="text-sm font-bold mt-1 truncate">
                {student.targetRole || 'Software Developer'}
              </div>
            </div>
          </div>

          {/* Fullscreen Live Company OA Banner */}
          <div className="bg-[#0F172A] text-white rounded-[10px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 saas-card animate-fade-slide">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-300">
                <Terminal className="w-3.5 h-3.5" />
                Proctored Fullscreen Simulation
              </div>
              <div className="text-sm sm:text-base font-bold">
                Live Test: Full Company Online Assessment (2 Coding + 10 MCQs)
              </div>
              <p className="text-xs text-white/75">
                45-minute full-screen exam with 2 DSA coding problems, 5 Aptitude MCQs, and 5 CS Fundamentals MCQs.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTopTab('live')}
              className="px-4 py-2 rounded-[6px] bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 self-start sm:self-auto"
            >
              <span>Open Live Test</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Track Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {PRACTICE_TRACKS.map((track, tIdx) => {
              const active = selectedTrack === track.id;
              const Icon = TRACK_ICONS[track.id] || Code2;
              return (
                <button
                  key={track.id}
                  type="button"
                  style={{ animationDelay: `${tIdx * 60}ms` }}
                  onClick={() => setSelectedTrack(track.id)}
                  className={`text-left p-4 rounded-[10px] border saas-card saas-card-interactive animate-fade-slide flex flex-col justify-between gap-3 bg-white dark:bg-[#1B1F23] ${
                    active
                      ? 'border-[#0A66C2] ring-2 ring-[#0A66C2]/15'
                      : 'border-[#E2E8F0] dark:border-[#2D3238] hover:border-[#65676B]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <div
                        className={`w-9 h-9 rounded-[6px] flex items-center justify-center ${
                          active
                            ? 'bg-[#0A66C2] text-white'
                            : 'bg-[#F4F2EE] dark:bg-[#252A30] text-[#0A66C2]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      {track.aiRecommended && (
                        <span className="px-2 py-0.5 rounded-[4px] bg-[#057642]/10 text-[#057642] text-[10px] font-semibold inline-flex items-center gap-1">
                          <Target className="w-3 h-3" />
                          Priority Track
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-[#191919] dark:text-[#E9ECEF]">
                      {track.title}
                    </div>
                    <div className="text-xs text-[#65676B] dark:text-[#9AA0A6] mt-1 leading-relaxed">
                      {track.subtitle}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-[#E0DFDC] dark:border-[#2D3238] flex items-center justify-between text-[11px]">
                    <span className="font-medium text-[#65676B] dark:text-[#9AA0A6]">
                      {track.questionCount}
                    </span>
                    <span
                      className={`font-semibold ${
                        active ? 'text-[#0A66C2] dark:text-[#378FE9]' : 'text-[#65676B]'
                      }`}
                    >
                      {active ? 'Selected' : 'Select'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* LeetCode-style Problem Set Preview + Session Config */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-8 bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wide text-[#191919] dark:text-[#E9ECEF]">
                    {selectedTrack === 'coding'
                      ? 'Problem Set in This Session'
                      : selectedTrack === 'aptitude'
                        ? 'Quantitative Topics Covered'
                        : 'CS Core Topics Covered'}
                  </h2>
                  <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                    {PRACTICE_TRACKS.find((t) => t.id === selectedTrack)?.aiReason}
                  </p>
                </div>
              </div>

              {selectedTrack === 'coding' ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E0DFDC] dark:border-[#2D3238] text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Problem</th>
                        <th className="px-4 py-2.5 font-semibold">Pattern</th>
                        <th className="px-4 py-2.5 font-semibold">Difficulty</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Cases</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E0DFDC] dark:divide-[#2D3238]">
                      {codingQuestions.map((q, idx) => (
                        <tr key={q.id}>
                          <td className="px-4 py-3 font-medium text-[#191919] dark:text-[#E9ECEF]">
                            {q.title}
                          </td>
                          <td className="px-4 py-3 text-[#65676B] dark:text-[#9AA0A6]">
                            {idx === 0
                              ? 'Sliding Window'
                              : idx === 1
                                ? 'Hash Map'
                                : 'Intervals / Sorting'}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`px-2 py-0.5 rounded-[4px] border text-[11px] font-semibold ${difficultyBadgeClass(
                                q.difficulty
                              )}`}
                            >
                              {q.difficulty}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right text-[#65676B] dark:text-[#9AA0A6]">
                            {q.testCases.length} tests
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="divide-y divide-[#E0DFDC] dark:divide-[#2D3238]">
                  {(selectedTrack === 'aptitude'
                    ? APTITUDE_QUESTIONS
                    : CS_FUNDAMENTAL_QUESTIONS
                  ).map((q, idx) => (
                    <div
                      key={q.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-5 h-5 rounded bg-[#F4F2EE] dark:bg-[#252A30] text-[11px] font-semibold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="font-semibold text-[#191919] dark:text-[#E9ECEF]">
                          {q.topic}
                        </span>
                        <span className="text-[#65676B] dark:text-[#9AA0A6] truncate">
                          — {q.aiReason}
                        </span>
                      </div>
                      <span className="text-[11px] text-[#65676B] shrink-0">MCQ</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Session Config Panel */}
            <div className="lg:col-span-4 bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] p-4 space-y-4">
              <div className="text-xs font-bold uppercase tracking-wide text-[#191919] dark:text-[#E9ECEF]">
                Session Configuration
              </div>

              <div>
                <label className="block text-xs font-medium text-[#65676B] dark:text-[#9AA0A6] mb-1.5">
                  Time Limit
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[15, 30, 45].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDuration(d)}
                      className={`py-2 rounded-[6px] text-xs font-semibold border transition-colors ${
                        duration === d
                          ? 'bg-[#191919] text-white border-[#191919] dark:bg-[#E9ECEF] dark:text-[#191919]'
                          : 'border-[#E0DFDC] dark:border-[#2D3238] text-[#65676B] hover:border-[#191919]'
                      }`}
                    >
                      {d} min
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#65676B] dark:text-[#9AA0A6] mb-1.5">
                  Target Difficulty
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {['Easy', 'Medium', 'Hard'].map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setDifficulty(lvl)}
                      className={`py-2 rounded-[6px] text-xs font-semibold border transition-colors ${
                        difficulty === lvl
                          ? 'bg-[#191919] text-white border-[#191919] dark:bg-[#E9ECEF] dark:text-[#191919]'
                          : 'border-[#E0DFDC] dark:border-[#2D3238] text-[#65676B] hover:border-[#191919]'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={startPractice}
                className="w-full py-2.5 px-4 rounded-[6px] bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <span>Start Timed Assessment</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2A: LEETCODE-STYLE SPLIT IDE CODING ROUND */}
      {topTab === 'practice' && step === 2 && selectedTrack === 'coding' && (
        <div key="coding-round" className="space-y-3 animate-page-enter">
          <div className="sticky top-14 z-10 bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {codingQuestions.map((q, idx) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    setActiveQIndex(idx);
                    setActiveCaseTab(0);
                  }}
                  className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold border inline-flex items-center gap-1.5 ${
                    activeQIndex === idx
                      ? 'bg-[#0A66C2] text-white border-[#0A66C2]'
                      : submittedByQ[q.id]
                        ? 'border-[#057642]/40 text-[#057642] bg-[#057642]/10'
                        : 'border-[#E0DFDC] dark:border-[#2D3238] text-[#65676B]'
                  }`}
                >
                  {submittedByQ[q.id] && <Check className="w-3 h-3" />}
                  <span>Problem {idx + 1}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden sm:block text-xs text-[#65676B] dark:text-[#9AA0A6]">
                Elapsed: {formatTime(qTimeSpent[activeQIndex] || 0)}
              </div>
              <div
                className={`px-3 py-1 rounded-[6px] text-xs font-bold flex items-center gap-1.5 ${timerColorClass}`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{formatTime(totalTimeLeft)}</span>
              </div>
              <button
                type="button"
                onClick={proceedToInterview}
                className="px-3.5 py-1.5 rounded-[6px] bg-[#191919] dark:bg-[#E9ECEF] text-white dark:text-[#191919] text-xs font-semibold flex items-center gap-1"
              >
                <span>Proceed to Interview</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Problem Description Pane */}
            <div key={activeQ.id} className="lg:col-span-5 bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] saas-card p-5 space-y-4 animate-fade-slide">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-bold leading-snug">{activeQ.title}</h2>
                <span
                  className={`px-2 py-0.5 rounded-[4px] border text-[11px] font-semibold shrink-0 ${difficultyBadgeClass(
                    activeQ.difficulty
                  )}`}
                >
                  {activeQ.difficulty}
                </span>
              </div>
              <p className="text-xs sm:text-sm leading-relaxed text-[#191919] dark:text-[#E9ECEF]">
                {activeQ.statement}
              </p>

              <div className="space-y-2.5">
                {activeQ.examples.map((ex, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-[6px] bg-[#F8FAFC] dark:bg-[#111315] border border-[#E0DFDC] dark:border-[#2D3238] font-mono-code text-xs space-y-1"
                  >
                    <div className="text-[10px] font-sans font-bold uppercase tracking-wide text-[#65676B] mb-1">
                      Example {i + 1}
                    </div>
                    <div>
                      <span className="font-semibold">Input:</span> {ex.input}
                    </div>
                    <div>
                      <span className="font-semibold">Output:</span> {ex.output}
                    </div>
                    {ex.explanation && (
                      <div className="text-[#65676B] dark:text-[#9AA0A6] pt-0.5">
                        Explanation: {ex.explanation}
                      </div>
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

            {/* Dark IDE Editor + Testcase Console */}
            <div className="lg:col-span-7 flex flex-col gap-3">
              <div className="border border-[#2D3238] rounded-[8px] overflow-hidden flex flex-col bg-[#0F172A] text-[#E2E8F0]">
                <div className="px-4 py-2 border-b border-[#1E293B] flex items-center justify-between bg-[#1E293B]">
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
                      onClick={handleRunCode}
                      className="px-3 py-1.5 rounded-[6px] border border-[#334155] bg-[#0F172A] hover:bg-[#334155] text-[#E2E8F0] text-xs font-semibold flex items-center gap-1"
                    >
                      <Play className="w-3 h-3" />
                      Run Tests
                    </button>
                    <button
                      type="button"
                      onClick={handleSubmitCode}
                      className="px-3.5 py-1.5 rounded-[6px] bg-[#057642] hover:bg-[#046036] text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <Send className="w-3 h-3" />
                      Submit
                    </button>
                  </div>
                </div>

                <textarea
                  rows={13}
                  spellCheck={false}
                  value={codeByQ[activeQ.id] || ''}
                  onChange={(e) =>
                    setCodeByQ((prev) => ({
                      ...prev,
                      [activeQ.id]: e.target.value,
                    }))
                  }
                  aria-label="Code editor"
                  className="w-full p-4 font-mono-code text-xs leading-5 bg-[#0F172A] text-[#E2E8F0] focus:outline-none resize-y"
                />
              </div>

              {/* Testcase Console */}
              <div className="bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Testcase Console</span>
                  {testResultsByQ[activeQ.id] && (
                    <span className="text-[11px] font-semibold text-[#057642]">
                      {testResultsByQ[activeQ.id].filter((t) => t.passed).length}/
                      {testResultsByQ[activeQ.id].length} cases passed
                    </span>
                  )}
                </div>

                {!testResultsByQ[activeQ.id] ? (
                  <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                    Click Run Tests to execute sample test cases against your solution.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-1.5">
                      {testResultsByQ[activeQ.id].map((tc, cIdx) => (
                        <button
                          key={tc.name}
                          type="button"
                          onClick={() => setActiveCaseTab(cIdx)}
                          className={`px-2.5 py-1 rounded-[6px] text-xs font-medium border flex items-center gap-1.5 ${
                            activeCaseTab === cIdx
                              ? 'border-[#0A66C2] bg-[#0A66C2]/10 text-[#0A66C2]'
                              : 'border-[#E0DFDC] dark:border-[#2D3238] text-[#65676B]'
                          }`}
                        >
                          {tc.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#057642]" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-[#B24020]" />
                          )}
                          <span>Case {cIdx + 1}</span>
                        </button>
                      ))}
                    </div>

                    {testResultsByQ[activeQ.id][activeCaseTab] && (
                      <div key={activeCaseTab} className="p-3 rounded-[6px] bg-[#F8FAFC] dark:bg-[#111315] border border-[#E2E8F0] dark:border-[#2D3238] font-mono-code text-xs space-y-1.5 animate-fade-slide">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">
                            {testResultsByQ[activeQ.id][activeCaseTab].name}
                          </span>
                          <span className="text-[11px] text-[#65676B]">
                            Runtime: {testResultsByQ[activeQ.id][activeCaseTab].runtime}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#65676B]">Expected: </span>
                          <span>{testResultsByQ[activeQ.id][activeCaseTab].expected}</span>
                        </div>
                        <div>
                          <span className="text-[#65676B]">Actual: </span>
                          <span
                            className={
                              testResultsByQ[activeQ.id][activeCaseTab].passed
                                ? 'text-[#057642] font-semibold'
                                : 'text-[#B24020] font-semibold'
                            }
                          >
                            {testResultsByQ[activeQ.id][activeCaseTab].actual}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2B: APTITUDE OR CS FUNDAMENTALS MCQ ROUND */}
      {topTab === 'practice' && step === 2 && selectedTrack !== 'coding' && (
        <div key="mcq-round" className="max-w-2xl mx-auto space-y-4 animate-page-enter">
          <div className="bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] px-4 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              {mcqQuestions.map((q, idx) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setMcqIndex(idx)}
                  className={`w-7 h-7 rounded-[6px] text-xs font-semibold border ${
                    mcqIndex === idx
                      ? 'bg-[#0A66C2] text-white border-[#0A66C2]'
                      : mcqSelected[q.id] !== undefined
                        ? 'border-[#057642] text-[#057642] bg-[#057642]/10'
                        : 'border-[#E0DFDC] dark:border-[#2D3238] text-[#65676B]'
                  }`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>
            <div
              className={`px-3 py-1 rounded-[6px] text-xs font-bold flex items-center gap-1.5 ${timerColorClass}`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{formatTime(totalTimeLeft)}</span>
            </div>
          </div>

          <div key={mcqQuestions[mcqIndex].id} className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] saas-card p-6 space-y-4 animate-fade-slide">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="px-2.5 py-0.5 rounded-[4px] bg-[#F4F2EE] dark:bg-[#252A30] text-xs font-semibold">
                {mcqQuestions[mcqIndex].topic}
              </span>
              <span className="text-[11px] text-[#65676B] dark:text-[#9AA0A6] font-medium">
                {mcqQuestions[mcqIndex].aiReason}
              </span>
            </div>

            <h2 className="text-base font-bold leading-snug">
              Q{mcqIndex + 1}. {mcqQuestions[mcqIndex].question}
            </h2>

            <div className="space-y-2.5">
              {mcqQuestions[mcqIndex].options.map((opt, oIdx) => {
                const picked = mcqSelected[mcqQuestions[mcqIndex].id] === oIdx;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() =>
                      setMcqSelected((prev) => ({
                        ...prev,
                        [mcqQuestions[mcqIndex].id]: oIdx,
                      }))
                    }
                    className={`w-full text-left p-3 rounded-[8px] border text-sm transition-colors flex items-center gap-3 ${
                      picked
                        ? 'border-[#0A66C2] bg-[#0A66C2]/10 font-medium'
                        : 'border-[#E0DFDC] dark:border-[#2D3238] hover:border-[#191919]'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-[4px] text-xs font-bold flex items-center justify-center shrink-0 ${
                        picked
                          ? 'bg-[#0A66C2] text-white'
                          : 'bg-[#F4F2EE] dark:bg-[#252A30] text-[#65676B]'
                      }`}
                    >
                      {OPTION_KEYS[oIdx] || oIdx + 1}
                    </span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={mcqIndex === 0}
                onClick={() => setMcqIndex((i) => Math.max(0, i - 1))}
                className="px-4 py-2 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-medium disabled:opacity-40"
              >
                Previous
              </button>

              {mcqIndex < mcqQuestions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setMcqIndex((i) => i + 1)}
                  className="px-5 py-2 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold hover:bg-[#004182]"
                >
                  Next question
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => finishMcqAndScore()}
                  className="px-5 py-2 rounded-[6px] bg-[#057642] text-white text-xs font-semibold hover:opacity-95"
                >
                  Submit & View Analysis
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: INTERVIEW ROUND (for Coding track) */}
      {topTab === 'practice' && step === 3 && (
        <div key="interview-round" className="max-w-2xl mx-auto space-y-4 animate-page-enter">
          {autoSubmitMsg && (
            <div className="p-3 rounded-[8px] bg-[#B24020]/10 border border-[#B24020]/30 text-[#B24020] text-xs font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{autoSubmitMsg}</span>
            </div>
          )}

          <div className="bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] p-6 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <span className="px-2.5 py-1 rounded-[4px] bg-[#0A66C2]/10 text-[#0A66C2] text-[11px] font-semibold">
                {interviewQuestions[activeIQIndex].type} Round • Question{' '}
                {activeIQIndex + 1} of {interviewQuestions.length}
              </span>

              <div className="flex items-center gap-2">
                <svg className="w-10 h-10 -rotate-90" viewBox="0 0 36 36">
                  <circle
                    cx="18"
                    cy="18"
                    r="15"
                    fill="none"
                    stroke="currentColor"
                    className="text-[#E0DFDC] dark:text-[#2D3238]"
                    strokeWidth="3"
                  />
                  <circle
                    cx="18"
                    cy="18"
                    r="15"
                    fill="none"
                    stroke={answerTimer <= 20 ? '#B24020' : '#0A66C2'}
                    strokeWidth="3"
                    strokeDasharray={`${(answerTimer / 120) * 94.2} 94.2`}
                    style={{ transition: 'stroke-dashoffset 0.9s linear, stroke-dasharray 0.9s linear' }}
                  />
                </svg>
                <span className="text-xs font-bold w-10">
                  {formatTime(answerTimer)}
                </span>
              </div>
            </div>

            <h2 className="text-lg font-bold leading-snug">
              {interviewQuestions[activeIQIndex].question}
            </h2>
            <p className="text-xs text-[#65676B] dark:text-[#9AA0A6] p-3 rounded-[6px] bg-[#F8FAFC] dark:bg-[#16191D] border border-[#E0DFDC] dark:border-[#2D3238]">
              <span className="font-semibold text-[#191919] dark:text-[#E9ECEF]">Framework hint:</span>{' '}
              {interviewQuestions[activeIQIndex].hint}
            </p>

            <textarea
              rows={5}
              value={interviewAnswers[interviewQuestions[activeIQIndex].id] || ''}
              onChange={(e) =>
                setInterviewAnswers((prev) => ({
                  ...prev,
                  [interviewQuestions[activeIQIndex].id]: e.target.value,
                }))
              }
              placeholder="Write your structured response here..."
              className="w-full p-3 text-sm rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/40 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2]"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setIsRecording((r) => !r)}
                className={`px-4 py-2 rounded-[6px] border text-xs font-semibold flex items-center gap-1.5 ${
                  isRecording
                    ? 'border-[#B24020] bg-[#B24020]/10 text-[#B24020]'
                    : 'border-[#E0DFDC] dark:border-[#2D3238] text-[#191919] dark:text-[#E9ECEF]'
                }`}
              >
                {isRecording ? (
                  <>
                    <MicOff className="w-3.5 h-3.5" />
                    Stop audio capture
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" />
                    Voice response (demo)
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleSubmitInterviewAnswer}
                className="px-5 py-2 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold hover:bg-[#004182] flex items-center gap-1.5"
              >
                {activeIQIndex < interviewQuestions.length - 1
                  ? 'Submit & next question'
                  : 'Finish & view score report'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: RESULT AND ANALYSIS */}
      {topTab === 'practice' && step === 4 && latestResult && (
        <div key="result-view" className="space-y-4 animate-page-enter">
          {autoSubmitMsg && (
            <div className="p-3 rounded-[8px] bg-[#B24020]/10 border border-[#B24020]/30 text-[#B24020] text-xs font-medium">
              {autoSubmitMsg}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold">Assessment Score Report</h2>
                  <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                    {latestResult.role} • {latestResult.difficulty}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-3xl font-bold text-[#0A66C2]">
                    {latestResult.score}
                    <span className="text-sm font-normal text-[#65676B]">/100</span>
                  </div>
                  <div className="text-[11px] font-semibold text-[#057642]">
                    {latestResult.deltaFromLast >= 0
                      ? `+${latestResult.deltaFromLast} pts vs last attempt`
                      : `${latestResult.deltaFromLast} pts vs last attempt`}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-[6px] bg-[#F8FAFC] dark:bg-[#111315] border border-[#E0DFDC] dark:border-[#2D3238]">
                  <div className="text-[#65676B]">Accuracy</div>
                  <div className="text-lg font-bold mt-0.5">
                    {latestResult.codingScore}%
                  </div>
                </div>
                <div className="p-3 rounded-[6px] bg-[#F8FAFC] dark:bg-[#111315] border border-[#E0DFDC] dark:border-[#2D3238]">
                  <div className="text-[#65676B]">Readiness impact</div>
                  <div className="text-lg font-bold mt-0.5 text-[#057642]">+2 pts</div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] p-5 flex flex-col sm:flex-row items-center gap-6">
              <div className="flex-1 w-full">
                <RadarChart data={latestResult.radar} />
              </div>
              <div className="flex-1 space-y-3 text-xs w-full">
                <div>
                  <div className="font-semibold text-[#057642]">Strongest area</div>
                  <p className="text-[#65676B] dark:text-[#9AA0A6] mt-0.5">
                    {latestResult.radar[0]?.topic} ({latestResult.radar[0]?.score}%)
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-[#B24020]">Needs focused practice</div>
                  <p className="text-[#65676B] dark:text-[#9AA0A6] mt-0.5">
                    {latestResult.radar[2]?.topic} ({latestResult.radar[2]?.score}%)
                  </p>
                </div>
              </div>
            </div>
          </div>

          {latestResult.mcqReview && (
            <div className="bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] p-5 space-y-3">
              <h3 className="text-sm font-semibold">Answer Key & Explanations</h3>
              <div className="space-y-2.5">
                {latestResult.mcqReview.map((item, idx) => {
                  const isCorrect = item.userChoice === item.correctIndex;
                  return (
                    <div
                      key={item.id}
                      className="p-3 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span>
                          Q{idx + 1}. {item.question}
                        </span>
                        <span className={isCorrect ? 'text-[#057642]' : 'text-[#B24020]'}>
                          {isCorrect ? 'Correct' : 'Incorrect'}
                        </span>
                      </div>
                      <div className="text-[#65676B] dark:text-[#9AA0A6]">
                        {item.explanation}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#0A66C2]" />
                Recommended Next Actions (Added to 30-Day Plan)
              </h3>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-3.5 py-1.5 rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-semibold flex items-center gap-1.5 hover:border-[#191919]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Back to Tracks
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {latestResult.recommendations.map((rec, i) => (
                <div
                  key={i}
                  className="p-3 rounded-[6px] border border-[#057642]/30 bg-[#057642]/5 text-xs font-medium"
                >
                  {rec}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
