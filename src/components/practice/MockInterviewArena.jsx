import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Crown,
  FileText,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Target,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiFetch } from '../../services/apiClient.js';

const INTERVIEW_TYPES = [
  {
    id: 'technical',
    title: 'Technical Round',
    desc: 'Core stack, DSA, debugging & architecture questions',
    Icon: Code2,
  },
  {
    id: 'hr',
    title: 'HR & Behavioral',
    desc: 'STAR stories, teamwork, ownership & career goals',
    Icon: Users,
  },
  {
    id: 'weak_points',
    title: 'Weak-Point Drill',
    desc: 'Targets gaps detected in your Quick Test & Gap Report',
    Icon: Target,
  },
  {
    id: 'resume',
    title: 'Resume Deep-Dive',
    desc: 'Cross-questions projects & skills from your resume',
    Icon: FileText,
  },
  {
    id: 'jd',
    title: 'JD-Targeted Mock',
    desc: 'Custom interview tailored to a specific Job Description',
    Icon: Briefcase,
  },
];

function formatElapsed(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function MockInterviewArena({
  defaultRole = 'Software Developer',
  onUpgrade,
  onToast,
  onSessionCompleted,
}) {
  const [loading, setLoading] = useState(true);
  const [quota, setQuota] = useState(null);
  const [activeSession, setActiveSession] = useState(null);
  const [selectedSession, setSelectedSession] = useState(null);
  const [history, setHistory] = useState([]);

  // Setup state
  const [interviewType, setInterviewType] = useState('technical');
  const [targetRole, setTargetRole] = useState(defaultRole || 'Software Developer');
  const [difficulty, setDifficulty] = useState('standard');
  const [mode, setMode] = useState('text');
  const [maxQuestions, setMaxQuestions] = useState(6);
  const [jdText, setJdText] = useState('');

  // Live room state
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [voiceSpeak, setVoiceSpeak] = useState(true);
  const [listening, setListening] = useState(false);
  const [openReviewIdx, setOpenReviewIdx] = useState(0);

  const recognitionRef = useRef(null);

  const loadState = async () => {
    setLoading(true);
    try {
      const data = await apiFetch('/api/student/mock-interviews');
      setQuota(data.quota || null);
      setActiveSession(data.activeSession || null);
      setHistory(Array.isArray(data.history) ? data.history : []);
      if (data.activeSession) {
        setSelectedSession(data.activeSession);
      }
    } catch (err) {
      setError(err?.message || 'Unable to load AI Mock Interview status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadState();
    return () => {
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  useEffect(() => {
    if (defaultRole && !targetRole) {
      setTargetRole(defaultRole);
    }
  }, [defaultRole]);

  // Live timer while in progress
  useEffect(() => {
    if (selectedSession?.status !== 'in_progress') {
      setElapsed(0);
      return;
    }
    const startedMs = new Date(selectedSession.startedAt || Date.now()).getTime();
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - startedMs) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [selectedSession?.id, selectedSession?.status]);

  const speakText = (text) => {
    if (!voiceSpeak || typeof window === 'undefined' || !window.speechSynthesis || !text) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.0;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech synthesis errors
    }
  };

  // Auto-read newest interviewer question when in voice mode
  useEffect(() => {
    if (selectedSession?.status !== 'in_progress' || selectedSession?.mode !== 'voice') return;
    const turns = selectedSession.transcript || [];
    const last = turns[turns.length - 1];
    if (last?.role === 'interviewer') {
      speakText([last.greeting || last.reaction, last.text].filter(Boolean).join('. '));
    }
  }, [selectedSession?.transcript?.length, selectedSession?.status]);

  const toggleMic = () => {
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      onToast?.('Voice dictation requires Chrome or Edge. You can type your answer below.', {
        type: 'info',
      });
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = false;
      rec.lang = 'en-IN';
      rec.onresult = (event) => {
        const chunk = Array.from(event.results)
          .slice(event.resultIndex)
          .map((r) => r[0]?.transcript || '')
          .join(' ')
          .trim();
        if (chunk) {
          setAnswer((prev) => (prev ? `${prev} ${chunk}` : chunk));
        }
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  };

  const handleStart = async (forceNew = false) => {
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch('/api/student/mock-interview/start', {
        method: 'POST',
        body: JSON.stringify({
          interviewType,
          targetRole: targetRole.trim() || 'Software Developer',
          difficulty,
          mode,
          maxQuestions,
          jdText: interviewType === 'jd' ? jdText : '',
          forceNew,
        }),
      });
      setQuota(res.quota || quota);
      setActiveSession(res.session);
      setSelectedSession(res.session);
      setAnswer('');
      if (res.resumed) {
        onToast?.('Resumed your active mock interview session.', { type: 'info' });
      }
    } catch (err) {
      if (err?.data?.upgradeRequired) {
        onUpgrade?.();
        return;
      }
      setError(err?.message || 'Could not start mock interview.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitTurn = async (e) => {
    e.preventDefault();
    if (!selectedSession || selectedSession.status !== 'in_progress') return;
    const trimmed = answer.trim();
    if (trimmed.length < 5) {
      setError('Please write at least a short sentence (5+ characters) before submitting.');
      return;
    }
    if (listening) toggleMic();
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch(`/api/student/mock-interview/${selectedSession.id}/turn`, {
        method: 'POST',
        body: JSON.stringify({ answer: trimmed }),
      });
      setAnswer('');
      setSelectedSession(res.session);
      if (res.completed) {
        setActiveSession(null);
        setHistory((prev) => [res.session, ...prev.filter((s) => s.id !== res.session.id)]);
        onSessionCompleted?.(res.session);
        onToast?.(`AI Mock Interview completed — Score: ${res.session.overallScore}/100`, {
          type: 'success',
        });
      } else {
        setActiveSession(res.session);
      }
    } catch (err) {
      setError(err?.message || 'Could not submit answer.');
    } finally {
      setBusy(false);
    }
  };

  const handleFinishEarly = async () => {
    if (!selectedSession) return;
    if (listening) toggleMic();
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch(`/api/student/mock-interview/${selectedSession.id}/finish`, {
        method: 'POST',
      });
      setActiveSession(null);
      setSelectedSession(res.session);
      setHistory((prev) => [res.session, ...prev.filter((s) => s.id !== res.session.id)]);
      onSessionCompleted?.(res.session);
      onToast?.(`Evaluation ready — Score: ${res.session.overallScore}/100`, { type: 'success' });
    } catch (err) {
      setError(err?.message || 'Could not evaluate interview.');
    } finally {
      setBusy(false);
    }
  };

  const handleAbandon = async () => {
    if (!selectedSession) return;
    setBusy(true);
    try {
      await apiFetch(`/api/student/mock-interview/${selectedSession.id}/abandon`, {
        method: 'POST',
      });
      setActiveSession(null);
      setSelectedSession(null);
      await loadState();
    } catch (err) {
      setError(err?.message || 'Unable to close session.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-8 flex items-center justify-center gap-2 text-xs text-[#65676B] dark:text-[#9AA0A6]">
        <Loader2 className="w-4 h-4 animate-spin text-[#0A66C2]" />
        <span>Loading AI Mock Interview Arena...</span>
      </div>
    );
  }

  // Locked Gate (Free / ₹150 Resume Starter / ₹300 Career Builder)
  if (!quota?.unlocked) {
    return (
      <div className="space-y-4 animate-page-enter">
        <div className="bg-white dark:bg-[#1B1F23] border border-[#0A66C2]/30 rounded-[10px] p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-bold">
                <Crown className="w-3.5 h-3.5" />
                <span>JobReady Pro (₹400/month) Feature</span>
              </div>
              <h2 className="text-lg font-bold text-[#191919] dark:text-[#E9ECEF]">
                AI Mock Interviewer — Practice Real Panel Rounds Before You Apply
              </h2>
              <p className="text-xs text-[#65676B] dark:text-[#9AA0A6] leading-relaxed">
                Get interviewed one-on-one by AI tailored to your dream role, resume projects, and weak points. Supports typed &amp; browser voice answers with instant 4-pillar scoring and better sample answers.
              </p>
            </div>
            <button
              type="button"
              onClick={onUpgrade}
              className="px-4 py-2.5 rounded-[8px] bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-bold inline-flex items-center gap-2 transition-colors"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Unlock in ₹400/mo Pro</span>
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {INTERVIEW_TYPES.map((t) => {
              const Icon = t.Icon;
              return (
                <div
                  key={t.id}
                  className="border border-[#E2E8F0] dark:border-[#2D3238] rounded-[8px] p-3.5 bg-[#F8FAFC] dark:bg-[#16191D] space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Icon className="w-4 h-4 text-[#0A66C2]" />
                      <span className="text-xs font-bold">{t.title}</span>
                    </div>
                    <Lock className="w-3 h-3 text-[#65676B]" />
                  </div>
                  <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">{t.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Live Interview Room View
  if (selectedSession?.status === 'in_progress') {
    const transcript = selectedSession.transcript || [];
    const answeredCount = transcript.filter((t) => t.role === 'candidate').length;
    return (
      <div className="space-y-4 animate-page-enter">
        <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[8px] bg-[#0A66C2]/10 text-[#0A66C2] flex items-center justify-center">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-[#191919] dark:text-[#E9ECEF]">
                  {selectedSession.targetRole}
                </h2>
                <span className="px-2 py-0.5 rounded-[4px] bg-[#0A66C2]/10 text-[#0A66C2] text-[10px] font-bold uppercase">
                  {selectedSession.interviewType.replace('_', ' ')}
                </span>
              </div>
              <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                Question {Math.min(selectedSession.currentQuestion, selectedSession.maxQuestions)} of{' '}
                {selectedSession.maxQuestions} · Elapsed {formatElapsed(elapsed)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {selectedSession.mode === 'voice' && (
              <button
                type="button"
                onClick={() => {
                  setVoiceSpeak((v) => !v);
                  window.speechSynthesis?.cancel();
                }}
                className="px-2.5 py-1.5 rounded-[6px] border border-[#E2E8F0] dark:border-[#2D3238] text-xs font-semibold inline-flex items-center gap-1"
              >
                {voiceSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{voiceSpeak ? 'Audio On' : 'Muted'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={handleFinishEarly}
              className="px-3 py-1.5 rounded-[6px] bg-[#057642] hover:bg-[#045E34] text-white text-xs font-semibold disabled:opacity-60"
            >
              Finish &amp; Score ({answeredCount})
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleAbandon}
              className="px-3 py-1.5 rounded-[6px] border border-[#E2E8F0] dark:border-[#2D3238] text-xs font-semibold text-[#65676B]"
            >
              Exit
            </button>
          </div>
        </div>

        {/* Transcript */}
        <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-4 space-y-3 max-h-[420px] overflow-y-auto">
          {transcript.map((turn, idx) =>
            turn.role === 'interviewer' ? (
              <div
                key={idx}
                className="p-3.5 rounded-[8px] bg-[#F8FAFC] dark:bg-[#16191D] border border-[#E2E8F0] dark:border-[#2D3238] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] font-bold text-[#0A66C2]">
                    <Bot className="w-3.5 h-3.5" />
                    <span>
                      AI Interviewer · Q{turn.questionNumber} ({turn.topicTag || 'Topic'})
                    </span>
                    {turn.isFollowUp && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px]">
                        Follow-up
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => speakText(turn.text)}
                    className="text-[11px] text-[#65676B] hover:text-[#0A66C2] inline-flex items-center gap-1"
                    title="Read question aloud"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                {(turn.greeting || turn.reaction) && (
                  <p className="text-[11px] italic text-[#65676B] dark:text-[#9AA0A6]">
                    {turn.greeting || turn.reaction}
                  </p>
                )}
                <p className="text-xs font-semibold text-[#191919] dark:text-[#E9ECEF] leading-relaxed">
                  {turn.text}
                </p>
              </div>
            ) : (
              <div
                key={idx}
                className="ml-6 p-3 rounded-[8px] bg-[#0A66C2]/10 border border-[#0A66C2]/20 text-xs text-[#191919] dark:text-[#E9ECEF] whitespace-pre-wrap"
              >
                <div className="text-[10px] font-bold text-[#0A66C2] mb-1">Your Answer</div>
                {turn.text}
              </div>
            )
          )}
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSubmitTurn}
          className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-4 space-y-3"
        >
          {error && (
            <div className="text-xs text-[#B24020] bg-[#B24020]/10 border border-[#B24020]/25 rounded-[6px] px-3 py-2">
              {error}
            </div>
          )}
          <textarea
            rows={4}
            maxLength={3000}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="Speak via mic or type a structured response (Context → Approach/Action → Outcome)..."
            className="w-full rounded-[8px] border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] px-3 py-2.5 text-xs focus:outline-none focus:border-[#0A66C2]"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMic}
                className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold inline-flex items-center gap-1.5 border ${
                  listening
                    ? 'bg-[#B24020] text-white border-[#B24020]'
                    : 'border-[#E2E8F0] dark:border-[#2D3238] text-[#191919] dark:text-[#E9ECEF]'
                }`}
              >
                {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                <span>{listening ? 'Stop Mic' : 'Voice Answer'}</span>
              </button>
              <span className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                {answer.length} / 3000 chars
              </span>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-[8px] bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              {busy ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Evaluating turn...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {answeredCount + 1 >= selectedSession.maxQuestions
                      ? 'Submit & Finish'
                      : 'Submit Answer'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    );
  }

  // Scorecard View (Completed session)
  if (selectedSession?.status === 'completed' && selectedSession.evaluation) {
    const ev = selectedSession.evaluation;
    const pillars = ev.pillars || {};
    const reviews = ev.questionReviews || [];
    return (
      <div className="space-y-4 animate-page-enter">
        <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#057642]/15 text-[#057642] text-xs font-bold">
                  {ev.verdict || 'Evaluated'}
                </span>
                <span className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                  {selectedSession.targetRole}
                </span>
              </div>
              <h2 className="text-lg font-bold mt-1">
                Mock Interview Scorecard: {selectedSession.overallScore}/100
              </h2>
              <p className="text-xs text-[#65676B] dark:text-[#9AA0A6] mt-1">{ev.summary}</p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedSession(null)}
              className="px-3.5 py-2 rounded-[8px] border border-[#E2E8F0] dark:border-[#2D3238] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>New Mock Interview</span>
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              ['Technical Accuracy', pillars.technicalAccuracy],
              ['Clarity & Structure', pillars.clarityStructure],
              ['Problem Solving', pillars.problemSolving],
              ['Role Alignment', pillars.roleAlignment],
            ].map(([label, score]) => (
              <div
                key={label}
                className="p-3 rounded-[8px] bg-[#F8FAFC] dark:bg-[#16191D] border border-[#E2E8F0] dark:border-[#2D3238] space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>{label}</span>
                  <span className="text-[#0A66C2] font-bold">{score ?? 0}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-[#E2E8F0] dark:bg-[#2D3238] overflow-hidden">
                  <div
                    className="h-full bg-[#0A66C2]"
                    style={{ width: `${Math.max(0, Math.min(100, Number(score || 0)))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {selectedSession.weakTopics?.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-[#65676B]">Focus areas flagged:</span>
              {selectedSession.weakTopics.map((topic) => (
                <span
                  key={topic}
                  className="px-2 py-0.5 rounded-[4px] bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 font-medium"
                >
                  {topic}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Question-by-question breakdown */}
        <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] divide-y divide-[#E2E8F0] dark:divide-[#2D3238]">
          <div className="px-4 py-3 text-xs font-bold">Question-by-Question Review</div>
          {reviews.map((item, idx) => {
            const isOpen = openReviewIdx === idx;
            return (
              <div key={idx} className="p-4 space-y-2">
                <button
                  type="button"
                  onClick={() => setOpenReviewIdx(isOpen ? -1 : idx)}
                  className="w-full flex items-center justify-between text-left gap-3"
                >
                  <span className="text-xs font-semibold text-[#191919] dark:text-[#E9ECEF]">
                    Q{idx + 1}. {item.question}
                  </span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 shrink-0 text-[#65676B]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0 text-[#65676B]" />
                  )}
                </button>
                {isOpen && (
                  <div className="pt-2 space-y-2 text-xs">
                    <div className="p-2.5 rounded-[6px] bg-[#F8FAFC] dark:bg-[#16191D]">
                      <div className="text-[10px] font-bold text-[#65676B] mb-0.5">Your Answer</div>
                      <p className="text-[#191919] dark:text-[#E9ECEF]">{item.answer}</p>
                    </div>
                    <div className="grid md:grid-cols-2 gap-2">
                      <div className="p-2.5 rounded-[6px] bg-[#057642]/10 border border-[#057642]/20">
                        <div className="text-[10px] font-bold text-[#057642] mb-0.5">What Worked</div>
                        <p>{item.strength}</p>
                      </div>
                      <div className="p-2.5 rounded-[6px] bg-amber-500/10 border border-amber-500/20">
                        <div className="text-[10px] font-bold text-amber-700 dark:text-amber-300 mb-0.5">
                          What to Improve
                        </div>
                        <p>{item.improvement}</p>
                      </div>
                    </div>
                    {item.sampleBetterAnswer && (
                      <div className="p-2.5 rounded-[6px] bg-[#0A66C2]/10 border border-[#0A66C2]/20">
                        <div className="text-[10px] font-bold text-[#0A66C2] mb-0.5">
                          Sample Stronger Answer
                        </div>
                        <p>{item.sampleBetterAnswer}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Setup Lobby (Unlocked Pro ₹400)
  return (
    <div className="space-y-4 animate-page-enter">
      <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0A66C2]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Mock Interviewer · JobReady Pro</span>
            </div>
            <h2 className="text-base font-bold text-[#191919] dark:text-[#E9ECEF]">
              Configure Your Live AI Interview
            </h2>
          </div>
          <div className="px-3 py-1 rounded-full bg-[#057642]/10 text-[#057642] text-xs font-bold">
            {quota.remaining} / {quota.limit} interviews left this month
          </div>
        </div>

        {activeSession && (
          <div className="p-3.5 rounded-[8px] bg-[#0A66C2]/10 border border-[#0A66C2]/30 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs">
              <strong>In-progress session:</strong> {activeSession.targetRole} (Q
              {activeSession.currentQuestion} / {activeSession.maxQuestions})
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedSession(activeSession)}
                className="px-3 py-1.5 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold"
              >
                Resume Interview
              </button>
              <button
                type="button"
                onClick={() => handleStart(true)}
                className="px-3 py-1.5 rounded-[6px] border border-[#E2E8F0] dark:border-[#2D3238] text-xs font-semibold"
              >
                Start Fresh Instead
              </button>
            </div>
          </div>
        )}

        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {INTERVIEW_TYPES.map((t) => {
            const Icon = t.Icon;
            const active = interviewType === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setInterviewType(t.id)}
                className={`text-left p-3 rounded-[8px] border transition-all space-y-1 ${
                  active
                    ? 'border-[#0A66C2] bg-[#0A66C2]/10'
                    : 'border-[#E2E8F0] dark:border-[#2D3238] hover:border-[#0A66C2]/40'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Icon className="w-4 h-4 text-[#0A66C2]" />
                  <span>{t.title}</span>
                </div>
                <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6] leading-snug">
                  {t.desc}
                </p>
              </button>
            );
          })}
        </div>

        <div className="grid md:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1 md:col-span-2">
            <span className="font-semibold text-[#65676B]">Target Job Role</span>
            <input
              type="text"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              maxLength={100}
              placeholder="e.g. Full Stack Developer, Data Analyst"
              className="w-full rounded-[6px] border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] px-3 py-2 text-xs"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#65676B]">Difficulty</span>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="w-full rounded-[6px] border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] px-3 py-2 text-xs"
            >
              <option value="fresher">Campus / Fresher</option>
              <option value="standard">Standard Industry</option>
              <option value="strict">Strict Panel</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="font-semibold text-[#65676B]">Questions</span>
              <select
                value={maxQuestions}
                onChange={(e) => setMaxQuestions(Number(e.target.value))}
                className="w-full rounded-[6px] border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] px-2.5 py-2 text-xs"
              >
                <option value={5}>5 Qs</option>
                <option value={6}>6 Qs</option>
                <option value={8}>8 Qs</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#65676B]">Mode</span>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value)}
                className="w-full rounded-[6px] border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] px-2.5 py-2 text-xs"
              >
                <option value="text">Text Chat</option>
                <option value="voice">Voice + Mic</option>
              </select>
            </label>
          </div>
        </div>

        {interviewType === 'jd' && (
          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-[#65676B]">Paste Job Description</span>
            <textarea
              rows={3}
              maxLength={1200}
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              placeholder="Paste key responsibilities and skills from the target JD..."
              className="w-full rounded-[6px] border border-[#E2E8F0] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] px-3 py-2 text-xs"
            />
          </label>
        )}

        {error && (
          <div className="text-xs text-[#B24020] bg-[#B24020]/10 border border-[#B24020]/25 rounded-[6px] px-3 py-2">
            {error}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleStart(false)}
            className="px-4 py-2.5 rounded-[8px] bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60"
          >
            {busy ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Preparing Interview...</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                <span>Start AI Mock Interview</span>
              </>
            )}
          </button>
        </div>
      </div>

      {history.length > 0 && (
        <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#2D3238] text-xs font-bold">
            Recent Mock Interviews ({history.length})
          </div>
          <div className="divide-y divide-[#E2E8F0] dark:divide-[#2D3238]">
            {history.map((item) => (
              <div
                key={item.id}
                className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-[#F8FAFC] dark:hover:bg-[#252A30]/40"
              >
                <div>
                  <span className="font-bold">{item.targetRole}</span>
                  <span className="ml-2 text-[#65676B] uppercase text-[10px] font-semibold">
                    {item.interviewType.replace('_', ' ')}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  {typeof item.overallScore === 'number' ? (
                    <span className="px-2 py-0.5 rounded bg-[#057642]/10 text-[#057642] font-bold inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {item.overallScore}/100
                    </span>
                  ) : (
                    <span className="text-[11px] text-[#65676B] uppercase">{item.status}</span>
                  )}
                  {item.evaluation && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenReviewIdx(0);
                        setSelectedSession(item);
                      }}
                      className="text-[#0A66C2] font-semibold hover:underline"
                    >
                      View Scorecard
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
