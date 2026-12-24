import React, { useState, useRef, useEffect } from 'react';
import { Sparkles, Send, Loader2, Bot, User as UserIcon, CheckCircle2, AlertTriangle, Crown, Lock } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { apiFetch } from '../services/apiClient.js';

const QUICK_PROMPTS = [
  'Analyze my projects honestly and tell me which real-world projects I should build next.',
  'How can I take my ATS score above 85 using only my real experience?',
  'Give me a focused 14-day prep & portfolio roadmap for my dream role.',
  'Ask me 3 tough technical interview questions based on my actual resume.',
];

export default function MentorPage() {
  const { student, atsScore, studentDashboard, refreshStudentData, entitlements, openUpgradeModal } = useApp();
  const profile = studentDashboard?.profile || {};
  const projectReview = profile?.skillRoadmap?.projectReview || null;
  const aiUnlocked = Boolean(entitlements?.aiAssistant);

  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Hi ${student.name || 'there'}! I'm your personal AI Career & Engineering Mentor. I have your live resume, ATS score (${atsScore ?? 'not scored yet'}/100), projects, skills, and target roles loaded. Ask me anything — from upgrading weak projects into real-world builds to interview drills and 14-day roadmaps.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendToMentor = async (textOverride = null) => {
    if (!aiUnlocked) {
      openUpgradeModal('ai_assistant', 'pro_400');
      return;
    }
    const clean = String(textOverride ?? input).trim();
    if (!clean || loading) return;

    const userMsg = { id: `u-${Date.now()}`, role: 'user', text: clean };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!textOverride) setInput('');
    setError('');
    setLoading(true);

    try {
      const res = await apiFetch('/api/student/mentor', {
        method: 'POST',
        body: JSON.stringify({
          message: clean,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
        },
      ]);
      refreshStudentData();
    } catch (err) {
      if (err?.status === 403 || err?.data?.upgradeRequired) {
        openUpgradeModal('ai_assistant', 'pro_400');
      }
      setError(err?.message || 'AI Mentor could not respond right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 lg:px-6 py-5 space-y-4">
      <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[10px] bg-gradient-to-br from-[#0A66C2] to-[#004182] text-white flex items-center justify-center shadow-xs">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold">Personal AI Mentor</h1>
            <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
              Tailored 1-on-1 coaching grounded strictly in your resume, projects, ATS score &amp; target roles
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-full bg-[#0A66C2]/10 text-[#0A66C2] text-xs font-semibold">
            ATS: {typeof atsScore === 'number' ? `${atsScore}/100` : 'Pending'}
          </span>
          {projectReview && (
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${
                projectReview.status === 'strong'
                  ? 'bg-[#057642]/10 text-[#057642]'
                  : 'bg-amber-500/10 text-amber-800 dark:text-amber-300'
              }`}
            >
              {projectReview.status === 'strong' ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
              <span>
                Projects: {projectReview.status === 'strong' ? 'Strong' : 'Needs Real-World Upgrade'}
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Upgrade Banner when not on ₹400 JobReady Pro */}
      {!aiUnlocked && (
        <div className="bg-gradient-to-r from-[#0F172A] to-[#0A66C2] text-white rounded-[12px] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 max-w-xl">
            <div className="text-xs font-bold flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-amber-300" />
              <span>AI Job-Ready Assistant is part of JobReady Pro (₹400/month)</span>
            </div>
            <p className="text-[11px] text-white/80">
              Upgrade to ₹400/month for 1-on-1 AI coaching, 20 resumes per month, test-based study guide, and 25 job &amp; internship applications.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openUpgradeModal('ai_assistant', 'pro_400')}
            className="px-4 py-2 rounded-full bg-white text-[#0F172A] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Crown className="w-3.5 h-3.5 text-amber-500" />
            <span>Upgrade to ₹400/mo</span>
          </button>
        </div>
      )}

      {/* Quick Mentor Prompts */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => sendToMentor(q)}
            className="px-3 py-1.5 rounded-full bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] hover:border-[#0A66C2] text-xs font-medium text-[#191919] dark:text-[#E9ECEF] cursor-pointer"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Thread */}
      <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] flex flex-col h-[56vh] min-h-[380px]">
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex items-start gap-2.5 ${m.role === 'user' ? 'justify-end' : ''}`}
            >
              {m.role === 'assistant' && (
                <div className="w-7 h-7 rounded-full bg-[#0A66C2] text-white flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4 h-4" />
                </div>
              )}
              <div
                className={`max-w-[82%] rounded-[10px] px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[#0A66C2] text-white'
                    : 'bg-[#F3F5F8] dark:bg-[#252A30] text-[#191919] dark:text-[#E9ECEF]'
                }`}
              >
                {m.text}
              </div>
              {m.role === 'user' && (
                <div className="w-7 h-7 rounded-full bg-[#191919] dark:bg-[#374151] text-white flex items-center justify-center shrink-0 mt-0.5">
                  <UserIcon className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#65676B] dark:text-[#9AA0A6]">
              <Loader2 className="w-4 h-4 animate-spin text-[#0A66C2]" />
              <span>AI Mentor is analyzing your resume &amp; crafting personalized guidance...</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {error && (
          <div className="mx-4 mb-2 p-2 rounded bg-[#B24020]/10 text-xs text-[#B24020]">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendToMentor();
          }}
          className="p-3 border-t border-[#E2E8F0] dark:border-[#2D3238] flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask your AI Mentor anything about your projects, resume, skills, or interviews..."
            className="flex-1 px-3.5 py-2.5 text-xs sm:text-sm rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="px-4 py-2.5 rounded-[8px] bg-[#0A66C2] hover:bg-[#004182] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Ask Mentor</span>
          </button>
        </form>
      </div>
    </div>
  );
}
