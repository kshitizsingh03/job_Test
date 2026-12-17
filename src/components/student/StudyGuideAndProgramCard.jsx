import React, { useState } from 'react';
import {
  BookOpen,
  Sparkles,
  Crown,
  Lock,
  Loader2,
  Bot,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../../services/apiClient.js';

export default function StudyGuideAndProgramCard({
  studyGuide,
  bestProgram,
  latestTest,
  unlocked = false,
  onUpdated,
  onUpgrade,
}) {
  const navigate = useNavigate();
  const [studyTopic, setStudyTopic] = useState(
    studyGuide?.studyTopic || latestTest?.weakTopics?.[0] || ''
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGenerateGuide = async (e) => {
    e.preventDefault();
    if (!unlocked) {
      onUpgrade?.('study_guide', 'pro_400');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await apiFetch('/api/student/study-guide', {
        method: 'POST',
        body: JSON.stringify({ studyTopic }),
      });
      await onUpdated?.();
    } catch (err) {
      if (err?.status === 403) {
        onUpgrade?.('study_guide', 'pro_400');
      } else {
        setError(err?.message || 'Could not generate your study guide right now.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold flex items-center gap-1.5">
            <BookOpen className="w-4 h-4 text-[#0A66C2]" />
            <span>Test-Driven Study Guide &amp; Best Program Fit</span>
          </h2>
          <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
            Weekly study plan from your test performance + best program suggestion + AI Job-Ready Assistant
          </p>
        </div>

        {unlocked ? (
          <button
            type="button"
            onClick={() => navigate('/assistant')}
            className="px-3 py-1.5 rounded-full bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Bot className="w-3.5 h-3.5" />
            <span>Open AI Assistant</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onUpgrade?.('study_guide', 'pro_400')}
            className="px-3 py-1.5 rounded-full bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Crown className="w-3.5 h-3.5 text-amber-300" />
            <span>Unlock in ₹400/mo</span>
          </button>
        )}
      </div>

      {!unlocked ? (
        <div className="p-4 rounded-[10px] border border-dashed border-[#CBD5E1] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 max-w-xl">
            <div className="text-xs font-bold flex items-center gap-1.5 text-[#191919] dark:text-[#E9ECEF]">
              <Lock className="w-3.5 h-3.5 text-amber-600" />
              <span>JobReady Pro (₹400/month) Feature</span>
            </div>
            <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
              Get a personalized weekly study guide based on your test scores &amp; what you want to study, best program recommendations, 25 job &amp; internship applications, and 1-on-1 AI Assistant.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onUpgrade?.('study_guide', 'pro_400')}
            className="px-3.5 py-2 rounded-[8px] bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-semibold cursor-pointer"
          >
            Upgrade to ₹400/mo
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* What do you want to study form */}
          <form onSubmit={handleGenerateGuide} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={studyTopic}
              onChange={(e) => setStudyTopic(e.target.value)}
              placeholder={
                latestTest?.weakTopics?.length
                  ? `What do you want to study? (Weak in test: ${latestTest.weakTopics.join(', ')})`
                  : 'What do you want to study this week? (e.g. SQL Joins, React Hooks, DSA)'
              }
              className="flex-1 px-3 py-2 text-xs rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2]"
            />
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 rounded-[8px] bg-[#0A66C2] hover:bg-[#004182] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Building Guide...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Generate Test Study Guide</span>
                </>
              )}
            </button>
          </form>

          {error && (
            <div className="p-2.5 rounded-[8px] bg-[#B24020]/10 text-xs text-[#B24020]">
              {error}
            </div>
          )}

          {studyGuide && (
            <div className="space-y-3 p-3.5 rounded-[10px] bg-[#F8FAFC] dark:bg-[#16191D] border border-[#E2E8F0] dark:border-[#2D3238]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#0A66C2]">
                  Study Focus: {studyGuide.studyTopic}
                </span>
                {typeof studyGuide.testScore === 'number' && (
                  <span className="px-2 py-0.5 rounded-full bg-[#057642]/10 text-[#057642] text-[10px] font-semibold">
                    From Test: {studyGuide.testScore}% ({studyGuide.testRole})
                  </span>
                )}
              </div>
              <p className="text-xs text-[#191919] dark:text-[#E9ECEF] leading-relaxed">
                {studyGuide.summary}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {(studyGuide.modules || []).map((mod, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-[8px] bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] space-y-1 text-xs"
                  >
                    <div className="text-[10px] font-bold uppercase text-[#0A66C2]">{mod.day}</div>
                    <div className="font-bold">{mod.topic}</div>
                    <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">{mod.action}</p>
                    {mod.practice && (
                      <div className="text-[11px] font-medium text-[#057642] flex items-start gap-1 pt-0.5">
                        <CheckCircle2 className="w-3 h-3 shrink-0 mt-0.5" />
                        <span>{mod.practice}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Suggest Best Program for You */}
          {bestProgram?.recommended && (
            <div className="p-3.5 rounded-[10px] border border-[#0A66C2]/25 bg-[#0A66C2]/[0.04] flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1 max-w-2xl">
                <div className="text-xs font-bold text-[#0A66C2] dark:text-[#378FE9]">
                  Best Program Suggested for You: {bestProgram.courseTitle}
                </div>
                <p className="text-[11px] text-[#191919] dark:text-[#E9ECEF]">
                  {bestProgram.reason}
                </p>
              </div>
              <a
                href={bestProgram.url || 'https://www.skillflowlearning.in/'}
                target="_blank"
                rel="noreferrer"
                className="px-3.5 py-2 rounded-[8px] bg-[#0A66C2] hover:bg-[#004182] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                <span>Explore Program</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
