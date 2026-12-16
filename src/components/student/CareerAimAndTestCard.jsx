import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  Target,
  BrainCircuit,
  BookOpen,
  Award,
} from 'lucide-react';
import { apiFetch } from '../../services/apiClient.js';

export default function CareerAimAndTestCard({
  atsScore,
  careerAim = '',
  aimConfirmed = false,
  skillRoadmap = null,
  latestTest = null,
  onStateUpdated,
  onGoToResume,
  onGoToJobs,
}) {
  const navigate = useNavigate();
  const [aimResult, setAimResult] = useState(null);
  const [aimLoading, setAimLoading] = useState(false);
  const [aimError, setAimError] = useState('');
  const [questionAnswers, setQuestionAnswers] = useState(['', '']);

  const [testSession, setTestSession] = useState(null);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [testResult, setTestResult] = useState(latestTest);
  const [testLoading, setTestLoading] = useState(false);
  const [testError, setTestError] = useState('');

  const handleAnalyzeAim = async () => {
    setAimError('');
    setAimLoading(true);
    try {
      const data = await apiFetch('/api/student/career-aim', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setAimResult(data);
    } catch (err) {
      setAimError(err?.message || 'Could not analyze career aim.');
    } finally {
      setAimLoading(false);
    }
  };

  const handleSubmitQuestions = async (e) => {
    e.preventDefault();
    const qs = aimResult?.questions || [];
    const payload = qs.map((q, idx) => ({
      question: q,
      answer: questionAnswers[idx] || '',
    }));
    setAimError('');
    setAimLoading(true);
    try {
      const data = await apiFetch('/api/student/career-aim', {
        method: 'POST',
        body: JSON.stringify({ answers: payload }),
      });
      setAimResult(data);
    } catch (err) {
      setAimError(err?.message || 'Could not evaluate recommendations.');
    } finally {
      setAimLoading(false);
    }
  };

  const handleConfirmRole = async (role, have = null, missing = null) => {
    setAimError('');
    setAimLoading(true);
    try {
      const data = await apiFetch('/api/student/career-aim/confirm', {
        method: 'POST',
        body: JSON.stringify({
          chosenRole: role,
          skillsHave: have,
          missingSkills: missing,
        }),
      });
      setAimResult({
        status: 'confirmed',
        roadmap: data.roadmap,
        careerAim: data.careerAim,
      });
      await onStateUpdated?.();
    } catch (err) {
      setAimError(err?.message || 'Could not confirm career aim.');
    } finally {
      setAimLoading(false);
    }
  };

  const handleStartTest = async () => {
    setTestError('');
    setTestLoading(true);
    try {
      const data = await apiFetch('/api/student/quick-test/start', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setTestSession(data);
      setSelectedAnswers({});
    } catch (err) {
      setTestError(err?.message || 'Could not load quick test.');
    } finally {
      setTestLoading(false);
    }
  };

  const handleSubmitTest = async (e) => {
    e.preventDefault();
    if (!testSession) return;
    setTestError('');
    setTestLoading(true);
    try {
      const data = await apiFetch('/api/student/quick-test/submit', {
        method: 'POST',
        body: JSON.stringify({
          roleKey: testSession.roleKey,
          answers: selectedAnswers,
        }),
      });
      setTestResult(data);
      setTestSession(null);
      await onStateUpdated?.();
    } catch (err) {
      setTestError(err?.message || 'Could not grade test.');
    } finally {
      setTestLoading(false);
    }
  };

  const activeRoadmap = aimResult?.roadmap || skillRoadmap;

  return (
    <div className="space-y-4">
      {/* Smart AI Career Aim & Skill Roadmap */}
      <div className="bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[10px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="w-5 h-5 text-[#0A66C2]" />
            <div>
              <h2 className="text-sm font-semibold">Smart AI Career Aim &amp; Skill Roadmap</h2>
              <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                {careerAim
                  ? `Current Aim: ${careerAim}`
                  : 'Optional career aim check & quick practice test (never blocks dashboard access)'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAnalyzeAim}
            disabled={aimLoading}
            className="px-3.5 py-2 rounded-[8px] bg-[#0A66C2] hover:bg-[#004182] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {aimLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>{aimConfirmed ? 'Re-evaluate Aim' : 'Analyze My Career Aim'}</span>
          </button>
        </div>

        {aimError && (
          <div className="p-3 rounded-[8px] bg-[#B24020]/10 border border-[#B24020]/30 text-xs text-[#B24020] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{aimError}</span>
          </div>
        )}

        {aimResult?.gatedByAts && (
          <div className="p-4 rounded-[8px] border border-amber-500/30 bg-amber-500/5 space-y-3">
            <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
              ATS score {aimResult.atsScore}/100 — Fix these issues first before setting Career Aim
            </div>
            <ul className="space-y-1.5 text-xs text-[#191919] dark:text-[#E9ECEF]">
              {(aimResult.issues || []).slice(0, 4).map((issue) => (
                <li key={issue.id} className="flex items-start gap-2">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>{issue.title}:</strong> {issue.detail}
                  </span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => (onGoToResume ? onGoToResume() : navigate('/resume'))}
              className="px-3 py-1.5 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Open Resume Fix Checklist</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {aimResult?.status === 'inferred' && (
          <div className="p-4 rounded-[8px] border border-[#0A66C2]/30 bg-[#0A66C2]/[0.04] space-y-3">
            <div className="text-xs font-semibold text-[#0A66C2] dark:text-[#378FE9]">
              Inferred Career Aim: {aimResult.inferredAim}
            </div>
            <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">{aimResult.roadmap?.reason}</p>
            <button
              type="button"
              onClick={() =>
                handleConfirmRole(
                  aimResult.inferredAim,
                  aimResult.roadmap?.skillsHave,
                  aimResult.roadmap?.missingSkills
                )
              }
              disabled={aimLoading}
              className="px-3.5 py-2 rounded-[6px] bg-[#057642] hover:bg-[#045a32] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Confirm "{aimResult.inferredAim}"</span>
            </button>
          </div>
        )}

        {aimResult?.status === 'needs_questions' && (
          <form onSubmit={handleSubmitQuestions} className="space-y-3 p-4 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238]">
            <div className="text-xs font-semibold">Quick 2-question clarification to narrow your best roles:</div>
            {(aimResult.questions || []).map((q, idx) => (
              <div key={idx} className="space-y-1">
                <label className="block text-xs text-[#191919] dark:text-[#E9ECEF] font-medium">
                  {idx + 1}. {q}
                </label>
                <input
                  type="text"
                  required
                  value={questionAnswers[idx] || ''}
                  onChange={(e) => {
                    const next = [...questionAnswers];
                    next[idx] = e.target.value;
                    setQuestionAnswers(next);
                  }}
                  placeholder="Your brief answer..."
                  className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
                />
              </div>
            ))}
            <button
              type="submit"
              disabled={aimLoading}
              className="px-3.5 py-2 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold cursor-pointer"
            >
              Recommend Best Roles
            </button>
          </form>
        )}

        {aimResult?.status === 'recommendations' && (
          <div className="space-y-2.5">
            <div className="text-xs font-semibold">Recommended roles based on your resume & answers:</div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(aimResult.recommendations || []).map((rec) => (
                <div
                  key={rec.role}
                  className="p-3.5 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-[#191919] dark:text-[#E9ECEF]">{rec.role}</div>
                    <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">{rec.reason}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleConfirmRole(rec.role, rec.skillsHave, rec.missingSkills)}
                    className="w-full py-1.5 px-3 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold cursor-pointer"
                  >
                    Select Role
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeRoadmap && (
          <div className="p-4 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold">
                Skill Roadmap for <span className="text-[#0A66C2] dark:text-[#378FE9]">{careerAim || activeRoadmap.role}</span>
              </div>
              {aimConfirmed && (
                <span className="px-2 py-0.5 rounded-full bg-[#057642]/10 text-[#057642] text-[11px] font-semibold">
                  Aim confirmed
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <div className="font-semibold text-[#057642] mb-1.5">Skills you have</div>
                <div className="flex flex-wrap gap-1.5">
                  {(activeRoadmap.skillsHave || []).length === 0 ? (
                    <span className="text-[#65676B]">None listed yet</span>
                  ) : (
                    activeRoadmap.skillsHave.map((s) => (
                      <span key={s} className="px-2 py-0.5 rounded-full bg-[#057642]/10 text-[#057642] text-[11px] font-medium">
                        {s}
                      </span>
                    ))
                  )}
                </div>
              </div>
              <div>
                <div className="font-semibold text-amber-700 dark:text-amber-300 mb-1.5">Missing skills for this role</div>
                <div className="flex flex-wrap gap-1.5">
                  {(activeRoadmap.missingSkills || []).length === 0 ? (
                    <span className="text-[#057642] font-medium">No missing core skills!</span>
                  ) : (
                    activeRoadmap.missingSkills.map((s) => (
                      <span key={s} className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-800 dark:text-amber-300 text-[11px] font-medium">
                        {s}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E0DFDC] dark:border-[#2D3238]">
              <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">{activeRoadmap.summaryMessage}</p>
              {activeRoadmap.needsUpskilling && (
                <a
                  href="https://www.skillflowlearning.in/"
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-[6px] bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9] text-xs font-semibold inline-flex items-center gap-1"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Upskill on SkillFlow Learning</span>
                </a>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Quick Test (10 MCQs cached per role) */}
      <div className="bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[10px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BrainCircuit className="w-5 h-5 text-[#0A66C2]" />
            <div>
              <h2 className="text-sm font-semibold">Quick Role Readiness Test (10 MCQs)</h2>
              <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                Generated once per role and cached in DB • Scores & identifies weak topics
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleStartTest}
            disabled={testLoading}
            className="px-3.5 py-2 rounded-[8px] bg-[#0A66C2] hover:bg-[#004182] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {testLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Award className="w-3.5 h-3.5" />}
            <span>{testResult ? 'Retake 10-MCQ Test' : 'Start 10-MCQ Quick Test'}</span>
          </button>
        </div>

        {testError && (
          <div className="p-3 rounded-[8px] bg-[#B24020]/10 border border-[#B24020]/30 text-xs text-[#B24020] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{testError}</span>
          </div>
        )}

        {testSession && (
          <form onSubmit={handleSubmitTest} className="space-y-4 pt-2 border-t border-[#E0DFDC] dark:border-[#2D3238]">
            <div className="flex items-center justify-between text-xs text-[#65676B] dark:text-[#9AA0A6]">
              <span>
                Role: <strong className="text-[#191919] dark:text-[#E9ECEF]">{testSession.roleLabel}</strong>
              </span>
              <span>{testSession.cached ? 'Loaded from DB cache (0 LLM tokens)' : `Generated (${testSession.tokensUsed} tokens)`}</span>
            </div>

            {testSession.questions.map((q, idx) => (
              <div key={q.id} className="p-3.5 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">
                    Q{idx + 1}. {q.question}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#F3F5F8] dark:bg-[#252A30] text-[10px] font-medium shrink-0">
                    {q.topic}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, optIdx) => {
                    const checked = selectedAnswers[q.id] === optIdx;
                    return (
                      <label
                        key={optIdx}
                        className={`flex items-center gap-2 p-2 rounded-[6px] border text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'border-[#0A66C2] bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9]'
                            : 'border-[#E0DFDC] dark:border-[#2D3238] hover:bg-[#F8FAFC] dark:hover:bg-[#252A30]'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`q-${q.id}`}
                          checked={checked}
                          onChange={() =>
                            setSelectedAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                          }
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}

            <button
              type="submit"
              disabled={testLoading}
              className="w-full py-2.5 px-4 rounded-[8px] bg-[#057642] hover:bg-[#045a32] text-white text-xs font-semibold cursor-pointer"
            >
              Submit Quick Test
            </button>
          </form>
        )}

        {testResult && !testSession && (
          <div className="p-4 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#16191D] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold">
                Latest Score: <span className="text-base font-bold text-[#0A66C2]">{testResult.score}%</span>{' '}
                {typeof testResult.correctCount === 'number' && `(${testResult.correctCount}/${testResult.total})`}
              </div>
              {onGoToJobs && (
                <button
                  type="button"
                  onClick={onGoToJobs}
                  className="px-3 py-1.5 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Go to Jobs Dashboard</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="text-xs">
              <span className="font-semibold">Weak topics: </span>
              {testResult.weakTopics?.length > 0 ? (
                <span className="text-amber-700 dark:text-amber-300">
                  {testResult.weakTopics.join(', ')}
                </span>
              ) : (
                <span className="text-[#057642]">None — strong across all tested topics!</span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
