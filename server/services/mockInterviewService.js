import { newId, query, queryAll, queryOne } from '../db.js';
import { ApiError, callLlm, parseLlmJsonSafely } from '../lib/llm.js';
import { getPlanForUser } from '../lib/plans.js';
import { recordStudentDailyActivity } from './studentService.js';

const VALID_TYPES = new Set(['technical', 'hr', 'weak_points', 'resume', 'jd']);
const VALID_DIFFICULTIES = new Set(['fresher', 'standard', 'strict']);
const VALID_MODES = new Set(['text', 'voice']);

function asJson(val, fallback = null) {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(String(val));
  } catch {
    return fallback;
  }
}

function clampScore(n, fallback = 65) {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function serializeSession(row) {
  if (!row) return null;
  return {
    id: row.id,
    interviewType: row.interview_type,
    targetRole: row.target_role,
    difficulty: row.difficulty,
    mode: row.mode,
    status: row.status,
    maxQuestions: Number(row.max_questions || 6),
    currentQuestion: Number(row.current_question || 1),
    transcript: asJson(row.transcript_json, []),
    evaluation: asJson(row.evaluation_json, null),
    overallScore:
      row.overall_score === null || row.overall_score === undefined
        ? null
        : Number(row.overall_score),
    weakTopics: asJson(row.weak_topics_json, []),
    durationSeconds: Number(row.duration_seconds || 0),
    startedAt: row.started_at,
    completedAt: row.completed_at,
  };
}

export async function getMockInterviewQuotaForUser(user) {
  if (!user) {
    return {
      unlocked: false,
      planId: 'free',
      planName: 'Free Starter',
      limit: 0,
      used: 0,
      remaining: 0,
    };
  }

  const plan = getPlanForUser(user);
  const unlocked = Boolean(plan.entitlements?.aiMockInterview);
  const limit = Number(plan.mockInterviewMonthlyLimit || 0);

  if (user.role === 'admin' || user.role === 'super_admin') {
    return {
      unlocked: true,
      planId: 'pro_400',
      planName: 'Admin Unlimited',
      limit: 999,
      used: 0,
      remaining: 999,
    };
  }

  const profile = await queryOne(
    'SELECT mock_interview_count, mock_interview_month FROM student_profiles WHERE user_id = $1',
    [user.id]
  );
  const currentMonth = new Date().toISOString().slice(0, 7);
  const used =
    profile?.mock_interview_month === currentMonth ? Number(profile?.mock_interview_count || 0) : 0;

  return {
    unlocked,
    planId: plan.id,
    planName: plan.name,
    limit,
    used,
    remaining: unlocked ? Math.max(0, limit - used) : 0,
  };
}

async function incrementMockInterviewUsage(userId) {
  const currentMonth = new Date().toISOString().slice(0, 7);
  await query(
    `INSERT INTO student_profiles (user_id, mock_interview_count, mock_interview_month)
     VALUES ($1, 1, $2)
     ON CONFLICT (user_id) DO UPDATE SET
       mock_interview_count = CASE
         WHEN student_profiles.mock_interview_month = $2
         THEN student_profiles.mock_interview_count + 1
         ELSE 1
       END,
       mock_interview_month = $2`,
    [userId, currentMonth]
  );
}

async function loadCandidateContext(userId) {
  const [profile, aim, gap, test] = await Promise.all([
    queryOne(
      'SELECT career_aim, intake_json, resume_json FROM student_profiles WHERE user_id = $1',
      [userId]
    ),
    queryOne('SELECT aim_role FROM aim_profiles WHERE user_id = $1', [userId]),
    queryOne(
      'SELECT report_json, readiness_score FROM gap_reports WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
      [userId]
    ),
    queryOne(
      'SELECT weak_topics_json, role_label FROM test_attempts WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
      [userId]
    ),
  ]);

  const intake = asJson(profile?.intake_json, {});
  const resume = asJson(profile?.resume_json, {});
  const gapReport = asJson(gap?.report_json, {});
  const missingSkills = (Array.isArray(gapReport?.missingSkills) ? gapReport.missingSkills : [])
    .map((m) => (typeof m === 'string' ? m : m?.skill || m?.topic || ''))
    .filter(Boolean);
  const testWeak = asJson(test?.weak_topics_json, []).filter(Boolean);

  const rawSkills =
    resume?.skills?.technical ||
    resume?.skills ||
    intake?.skills?.technical ||
    intake?.skills ||
    [];
  const skills = (Array.isArray(rawSkills) ? rawSkills : String(rawSkills || '').split(','))
    .map((s) => (typeof s === 'string' ? s.trim() : s?.name || ''))
    .filter(Boolean)
    .slice(0, 12);

  const projects = (Array.isArray(resume?.projects) ? resume.projects : intake?.projects || [])
    .slice(0, 3)
    .map((p) => String(p?.title || p?.name || '').trim())
    .filter(Boolean);

  return {
    targetRole: String(
      aim?.aim_role || profile?.career_aim || intake?.target?.role || test?.role_label || 'Software Developer'
    ).trim(),
    skills,
    projects,
    weakTopics: Array.from(new Set([...testWeak, ...missingSkills])).slice(0, 6),
  };
}

function buildFallbackFirstQuestion(type, role, weakTopics = [], projects = []) {
  if (type === 'hr') {
    return {
      greeting: `Welcome! Let's run a realistic HR & behavioral interview for the ${role} role.`,
      question: `Tell me briefly about yourself and why you are specifically targeting the ${role} position right now.`,
      topicTag: 'Introduction & Motivation',
    };
  }
  if (type === 'weak_points' && weakTopics.length) {
    return {
      greeting: `Let's strengthen your key readiness gaps for ${role} through targeted interview practice.`,
      question: `Walk me through the core fundamentals of ${weakTopics[0]} and where you would apply it in a real ${role} project.`,
      topicTag: weakTopics[0],
    };
  }
  if (type === 'resume' && projects.length) {
    return {
      greeting: `I've reviewed your profile for ${role}. Let's dive into your hands-on work.`,
      question: `Looking at your project "${projects[0]}", what was the hardest technical or design challenge you solved, and what trade-offs did you make?`,
      topicTag: 'Resume Project Deep-Dive',
    };
  }
  return {
    greeting: `Welcome to your AI Mock Interview for ${role}. Answer clearly and concisely just like a real panel round.`,
    question: `To start off for ${role}: explain a core concept or system component you work with regularly, and how you verify correctness or performance.`,
    topicTag: 'Core Fundamentals',
  };
}

export async function listMockInterviews(user) {
  const [quota, rows] = await Promise.all([
    getMockInterviewQuotaForUser(user),
    queryAll(
      `SELECT * FROM mock_interviews
       WHERE user_id = $1
       ORDER BY started_at DESC
       LIMIT 20`,
      [user.id]
    ),
  ]);

  const serialized = rows.map(serializeSession);
  const activeSession = serialized.find((s) => s.status === 'in_progress') || null;
  const history = serialized.filter((s) => s.status !== 'in_progress');
  return { quota, activeSession, history };
}

export async function startMockInterview(user, body = {}, { callLlmFn = callLlm } = {}) {
  const quota = await getMockInterviewQuotaForUser(user);
  if (!quota.unlocked) {
    throw new ApiError(
      403,
      'AI Mock Interviews are part of JobReady Pro (₹400/month). Upgrade to unlock live AI interviews and instant scorecards.',
      { upgradeRequired: true, requiredPlanId: 'pro_400' }
    );
  }

  const existingActive = await queryOne(
    `SELECT * FROM mock_interviews
     WHERE user_id = $1 AND status = 'in_progress'
     ORDER BY started_at DESC LIMIT 1`,
    [user.id]
  );
  if (existingActive && body?.forceNew !== true) {
    return { quota, session: serializeSession(existingActive), resumed: true };
  }

  if (quota.remaining <= 0) {
    throw new ApiError(
      403,
      `You have used all ${quota.limit} AI Mock Interviews for this month. Your quota resets on the 1st of next month.`,
      { quotaExceeded: true }
    );
  }

  const interviewType = VALID_TYPES.has(body?.interviewType) ? body.interviewType : 'technical';
  const difficulty = VALID_DIFFICULTIES.has(body?.difficulty) ? body.difficulty : 'standard';
  const mode = VALID_MODES.has(body?.mode) ? body.mode : 'text';
  const maxQuestions = Math.max(4, Math.min(8, Number(body?.maxQuestions || 6)));
  const jdExcerpt = String(body?.jdText || '').trim().slice(0, 1200);

  const context = await loadCandidateContext(user.id);
  const targetRole = String(body?.targetRole || context.targetRole || 'Software Developer')
    .trim()
    .slice(0, 100);

  if (!targetRole) {
    throw new ApiError(400, 'Please enter a target job role before starting.');
  }

  if (existingActive && body?.forceNew === true) {
    await query(
      `UPDATE mock_interviews SET status = 'abandoned', completed_at = now()
       WHERE id = $1 AND user_id = $2`,
      [existingActive.id, user.id]
    );
  }

  let opener = buildFallbackFirstQuestion(interviewType, targetRole, context.weakTopics, context.projects);
  try {
    const llmRes = await callLlmFn({
      systemPrompt:
        'You are an experienced technical and career panel interviewer conducting a realistic mock interview. Return valid JSON ONLY with keys: "greeting" (1 short sentence), "question" (1 clear focused interview question, <= 45 words), "topicTag" (2-4 words). Never mention sensitive personal info.',
      userPrompt: JSON.stringify({
        interviewType,
        targetRole,
        difficulty,
        skills: context.skills,
        projects: interviewType === 'resume' ? context.projects : context.projects.slice(0, 1),
        weakTopics: interviewType === 'weak_points' ? context.weakTopics : context.weakTopics.slice(0, 2),
        jdExcerpt: interviewType === 'jd' ? jdExcerpt : '',
      }),
      maxTokens: 260,
      temperature: 0.35,
      jsonMode: true,
      tier: 'cheap',
      route: '/api/student/mock-interview/start',
      userId: user.id,
    });
    const parsed = parseLlmJsonSafely(llmRes?.text || '');
    if (parsed?.question) {
      opener = {
        greeting: String(parsed.greeting || opener.greeting).trim(),
        question: String(parsed.question).trim(),
        topicTag: String(parsed.topicTag || opener.topicTag).trim().slice(0, 40),
      };
    }
  } catch (err) {
    if (err instanceof ApiError && err.status === 503) {
      throw err;
    }
    // Fall back gracefully to tailored opener if model transient parse error occurs
  }

  const transcript = [
    {
      role: 'interviewer',
      questionNumber: 1,
      topicTag: opener.topicTag,
      greeting: opener.greeting,
      text: opener.question,
      at: new Date().toISOString(),
    },
  ];

  const sessionId = newId();
  await query(
    `INSERT INTO mock_interviews (
      id, user_id, interview_type, target_role, difficulty, mode,
      status, max_questions, current_question, jd_excerpt, transcript_json, started_at
    ) VALUES ($1, $2, $3, $4, $5, $6, 'in_progress', $7, 1, $8, $9::jsonb, now())`,
    [
      sessionId,
      user.id,
      interviewType,
      targetRole,
      difficulty,
      mode,
      maxQuestions,
      jdExcerpt,
      JSON.stringify(transcript),
    ]
  );

  if (user.role !== 'admin' && user.role !== 'super_admin') {
    await incrementMockInterviewUsage(user.id);
  }
  await recordStudentDailyActivity(user.id, 1);

  const created = await queryOne('SELECT * FROM mock_interviews WHERE id = $1', [sessionId]);
  const updatedQuota = await getMockInterviewQuotaForUser(user);
  return { quota: updatedQuota, session: serializeSession(created), resumed: false };
}

async function evaluateTranscript({ session, transcript, userId, callLlmFn }) {
  const qaPairs = [];
  for (let i = 0; i < transcript.length; i += 1) {
    const item = transcript[i];
    if (item.role === 'interviewer') {
      const next = transcript[i + 1];
      qaPairs.push({
        questionNumber: item.questionNumber || qaPairs.length + 1,
        topicTag: item.topicTag || 'General',
        question: item.text,
        answer: next?.role === 'candidate' ? next.text : '(No answer provided)',
      });
    }
  }

  const answeredPairs = qaPairs.filter((p) => p.answer !== '(No answer provided)');
  if (!answeredPairs.length) {
    return {
      overallScore: 0,
      weakTopics: [session.target_role],
      evaluation: {
        verdict: 'Incomplete',
        summary: 'No answers were submitted during this mock interview session.',
        pillars: {
          technicalAccuracy: 0,
          clarityStructure: 0,
          problemSolving: 0,
          roleAlignment: 0,
        },
        questionReviews: [],
        weakTopics: [session.target_role],
      },
    };
  }

  const fallbackScore = Math.min(85, 45 + answeredPairs.length * 6);
  let evaluation = {
    verdict: fallbackScore >= 75 ? 'Hire Ready' : 'Needs Polish',
    summary: `Completed ${answeredPairs.length} questions for ${session.target_role}. Focus on giving concrete examples and quantifiable outcomes in every answer.`,
    pillars: {
      technicalAccuracy: fallbackScore,
      clarityStructure: fallbackScore,
      problemSolving: fallbackScore - 4,
      roleAlignment: fallbackScore,
    },
    questionReviews: qaPairs.map((p) => ({
      question: p.question,
      answer: p.answer,
      strength: 'Addressed the prompt directly.',
      improvement: 'Add deeper technical specifics or measurable impact.',
      sampleBetterAnswer:
        'Start with a clear 1-sentence thesis, walk through architectural trade-offs or actions taken, and finish with a measurable outcome.',
    })),
    weakTopics: [],
  };

  try {
    const llmRes = await callLlmFn({
      systemPrompt:
        'You are a strict hiring committee evaluator scoring a mock interview transcript. Return valid JSON ONLY with keys: "overallScore" (integer 0-100), "verdict" ("Strong Hire" | "Hire Ready" | "Needs Polish" | "Foundational"), "summary" (2 concise sentences), "pillars" (object with integer 0-100 keys: "technicalAccuracy", "clarityStructure", "problemSolving", "roleAlignment"), "weakTopics" (array of 1-4 concise topic strings), "questionReviews" (array matching each asked question with keys: "question", "answer", "strength", "improvement", "sampleBetterAnswer"). Score short/evasive answers low.',
      userPrompt: JSON.stringify({
        interviewType: session.interview_type,
        targetRole: session.target_role,
        difficulty: session.difficulty,
        qaPairs,
      }),
      maxTokens: 1400,
      temperature: 0.2,
      jsonMode: true,
      tier: 'cheap',
      route: '/api/student/mock-interview/finish',
      userId,
    });
    const parsed = parseLlmJsonSafely(llmRes?.text || '');
    if (parsed && typeof parsed === 'object') {
      const p = parsed.pillars || {};
      const pillars = {
        technicalAccuracy: clampScore(p.technicalAccuracy, fallbackScore),
        clarityStructure: clampScore(p.clarityStructure, fallbackScore),
        problemSolving: clampScore(p.problemSolving, fallbackScore),
        roleAlignment: clampScore(p.roleAlignment, fallbackScore),
      };
      const overall = clampScore(
        parsed.overallScore,
        Math.round(
          (pillars.technicalAccuracy +
            pillars.clarityStructure +
            pillars.problemSolving +
            pillars.roleAlignment) /
            4
        )
      );
      evaluation = {
        verdict: String(parsed.verdict || evaluation.verdict).slice(0, 40),
        summary: String(parsed.summary || evaluation.summary).slice(0, 600),
        pillars,
        questionReviews: Array.isArray(parsed.questionReviews) && parsed.questionReviews.length
          ? parsed.questionReviews.map((r, idx) => ({
              question: String(r?.question || qaPairs[idx]?.question || ''),
              answer: String(r?.answer || qaPairs[idx]?.answer || ''),
              strength: String(r?.strength || 'Attempted answer.').slice(0, 300),
              improvement: String(r?.improvement || 'Include deeper details.').slice(0, 300),
              sampleBetterAnswer: String(r?.sampleBetterAnswer || '').slice(0, 600),
            }))
          : evaluation.questionReviews,
        weakTopics: Array.isArray(parsed.weakTopics)
          ? parsed.weakTopics.map((w) => String(w || '').trim()).filter(Boolean).slice(0, 4)
          : [],
      };
      return { overallScore: overall, weakTopics: evaluation.weakTopics, evaluation };
    }
  } catch {
    // Fall back to deterministic summary if evaluator call fails transiently
  }

  return {
    overallScore: fallbackScore,
    weakTopics: evaluation.weakTopics,
    evaluation,
  };
}

export async function submitMockInterviewTurn(
  user,
  sessionId,
  body = {},
  { callLlmFn = callLlm } = {}
) {
  const session = await queryOne(
    'SELECT * FROM mock_interviews WHERE id = $1 AND user_id = $2',
    [sessionId, user.id]
  );
  if (!session) throw new ApiError(404, 'Mock interview session not found.');
  if (session.status !== 'in_progress') {
    throw new ApiError(400, 'This mock interview session is already finished.');
  }

  const answer = String(body?.answer || '').trim();
  if (answer.length < 5 || answer.length > 3000) {
    throw new ApiError(400, 'Please write an answer between 5 and 3000 characters.');
  }

  const transcript = asJson(session.transcript_json, []);
  transcript.push({
    role: 'candidate',
    text: answer,
    at: new Date().toISOString(),
  });

  const candidateCount = transcript.filter((t) => t.role === 'candidate').length;
  const maxQuestions = Number(session.max_questions || 6);

  // If this was the final planned question, evaluate and complete immediately
  if (candidateCount >= maxQuestions) {
    return completeAndPersistSession(session, transcript, user.id, { callLlmFn });
  }

  const nextNumber = candidateCount + 1;
  let nextTurn = {
    briefReaction: 'Got it — let’s move to the next area.',
    nextQuestion: `Next question for ${session.target_role}: describe how you debug or test a failing feature end-to-end before shipping.`,
    topicTag: 'Problem Solving',
    isFollowUp: false,
  };

  try {
    const context = await loadCandidateContext(user.id);
    const llmRes = await callLlmFn({
      systemPrompt:
        'You are conducting a live mock interview. Given the candidate’s latest answer, return valid JSON ONLY with keys: "briefReaction" (1 concise natural acknowledgement sentence, <= 20 words, do not score yet), "nextQuestion" (either 1 smart follow-up probing their previous answer OR a fresh relevant question, <= 50 words), "topicTag" (2-4 words), "isFollowUp" (boolean). Avoid repeating earlier topics.',
      userPrompt: JSON.stringify({
        interviewType: session.interview_type,
        targetRole: session.target_role,
        difficulty: session.difficulty,
        questionNumber: nextNumber,
        maxQuestions,
        skills: context.skills,
        weakTopics: context.weakTopics,
        recentTurns: transcript.slice(-6).map((t) => ({ role: t.role, text: t.text })),
      }),
      maxTokens: 280,
      temperature: 0.35,
      jsonMode: true,
      tier: 'cheap',
      route: '/api/student/mock-interview/turn',
      userId: user.id,
    });
    const parsed = parseLlmJsonSafely(llmRes?.text || '');
    if (parsed?.nextQuestion) {
      nextTurn = {
        briefReaction: String(parsed.briefReaction || nextTurn.briefReaction).trim().slice(0, 180),
        nextQuestion: String(parsed.nextQuestion).trim().slice(0, 450),
        topicTag: String(parsed.topicTag || nextTurn.topicTag).trim().slice(0, 40),
        isFollowUp: Boolean(parsed.isFollowUp),
      };
    }
  } catch {
    // Graceful fallback keeps the interview flowing without losing candidate's answer
  }

  transcript.push({
    role: 'interviewer',
    questionNumber: nextNumber,
    topicTag: nextTurn.topicTag,
    reaction: nextTurn.briefReaction,
    isFollowUp: nextTurn.isFollowUp,
    text: nextTurn.nextQuestion,
    at: new Date().toISOString(),
  });

  await query(
    `UPDATE mock_interviews
     SET transcript_json = $1::jsonb, current_question = $2
     WHERE id = $3 AND user_id = $4`,
    [JSON.stringify(transcript), nextNumber, session.id, user.id]
  );

  const updated = await queryOne('SELECT * FROM mock_interviews WHERE id = $1', [session.id]);
  return { completed: false, session: serializeSession(updated) };
}

async function completeAndPersistSession(session, transcript, userId, { callLlmFn }) {
  const { overallScore, weakTopics, evaluation } = await evaluateTranscript({
    session,
    transcript,
    userId,
    callLlmFn,
  });

  const startedMs = new Date(session.started_at || Date.now()).getTime();
  const durationSeconds = Math.max(1, Math.round((Date.now() - startedMs) / 1000));

  await query(
    `UPDATE mock_interviews
     SET status = 'completed',
         transcript_json = $1::jsonb,
         evaluation_json = $2::jsonb,
         overall_score = $3,
         weak_topics_json = $4::jsonb,
         duration_seconds = $5,
         completed_at = now()
     WHERE id = $6 AND user_id = $7`,
    [
      JSON.stringify(transcript),
      JSON.stringify(evaluation),
      overallScore,
      JSON.stringify(weakTopics),
      durationSeconds,
      session.id,
      userId,
    ]
  );

  await recordStudentDailyActivity(userId, 1);
  const updated = await queryOne('SELECT * FROM mock_interviews WHERE id = $1', [session.id]);
  return { completed: true, session: serializeSession(updated) };
}

export async function finishMockInterview(user, sessionId, { callLlmFn = callLlm } = {}) {
  const session = await queryOne(
    'SELECT * FROM mock_interviews WHERE id = $1 AND user_id = $2',
    [sessionId, user.id]
  );
  if (!session) throw new ApiError(404, 'Mock interview session not found.');
  if (session.status === 'completed') {
    return { completed: true, session: serializeSession(session) };
  }
  const transcript = asJson(session.transcript_json, []);
  return completeAndPersistSession(session, transcript, user.id, { callLlmFn });
}

export async function abandonMockInterview(user, sessionId) {
  const res = await queryOne(
    `UPDATE mock_interviews
     SET status = 'abandoned', completed_at = now()
     WHERE id = $1 AND user_id = $2 AND status = 'in_progress'
     RETURNING id`,
    [sessionId, user.id]
  );
  if (!res) throw new ApiError(404, 'Active mock interview session not found.');
  return { ok: true };
}
