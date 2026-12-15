import crypto from 'node:crypto';
import { newId, query, queryAll, queryOne } from '../db.js';
import { ApiError, callLlm, getLlmConfig } from '../lib/llm.js';
import { scoreResume } from '../atsScorer.js';

function asJson(val, fallback = null) {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(String(val));
  } catch {
    return fallback;
  }
}

function parseLlmJson(rawText) {
  let cleaned = String(rawText || '').trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('Malformed JSON from AI');
  }
}

function accumulateTokens(existingJson, delta = {}) {
  const prev = asJson(existingJson, { inputTokens: 0, outputTokens: 0, totalTokens: 0 });
  return {
    inputTokens: (prev.inputTokens || 0) + (delta.inputTokens || 0),
    outputTokens: (prev.outputTokens || 0) + (delta.outputTokens || 0),
    totalTokens: (prev.totalTokens || 0) + (delta.totalTokens || 0),
  };
}

async function getOrCreateProfileRow(userId) {
  let row = await queryOne('SELECT * FROM student_profiles WHERE user_id = $1', [userId]);
  if (!row) {
    const now = new Date().toISOString();
    await query(
      `INSERT INTO student_profiles (user_id, updated_at)
       VALUES ($1, $2)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId, now]
    );
    row = await queryOne('SELECT * FROM student_profiles WHERE user_id = $1', [userId]);
  }
  return row;
}

export async function getStudentDashboardState(userId) {
  const user = await queryOne('SELECT * FROM users WHERE id = $1', [userId]);
  if (!user) throw new ApiError(404, 'Student account not found.');

  const profile = await getOrCreateProfileRow(userId);
  const intake = asJson(profile?.intake_json, null);
  const resume = asJson(profile?.resume_json, null);
  const atsReport = asJson(profile?.ats_report_json, null);
  const aimQuestions = asJson(profile?.aim_questions_json, []);
  const aimRecommendations = asJson(profile?.aim_recommendations_json, []);
  const skillRoadmap = asJson(profile?.skill_roadmap_json, null);
  const tokenUsage = asJson(profile?.token_usage_json, {
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
  });

  const latestAttempt = await queryOne(
    'SELECT * FROM test_attempts WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
    [userId]
  );

  const applications = await queryAll(
    'SELECT * FROM job_applications WHERE user_id = $1 ORDER BY created_at DESC',
    [userId]
  );

  const batch1Row = await queryOne(
    "SELECT COUNT(*)::int AS cnt FROM job_posts WHERE batch = 'batch1'"
  );
  const batch2Row = await queryOne(
    "SELECT COUNT(*)::int AS cnt FROM job_posts WHERE batch = 'batch2'"
  );
  const batch1Count = batch1Row?.cnt || 0;
  const batch2Count = batch2Row?.cnt || 0;

  const hasProfile = Boolean(intake?.personal?.name?.trim() && intake?.personal?.email?.trim());
  const hasResume = Boolean(resume?.summary?.trim());
  const atsScore = typeof profile?.ats_score === 'number' ? profile.ats_score : atsReport?.score ?? null;
  const hasAts = typeof atsScore === 'number';
  const hasAim = Boolean(profile?.career_aim && profile?.aim_confirmed === true);
  const hasTest = Boolean(latestAttempt);
  const realAppsCount = applications.length;

  const tracker = [
    {
      key: 'profile',
      label: 'Profile',
      done: hasProfile,
      isSample: !hasProfile,
      value: hasProfile ? intake.personal.name : 'Sample: Complete profile details',
      route: '/resume',
    },
    {
      key: 'resume',
      label: 'Resume',
      done: hasResume,
      isSample: !hasResume,
      value: hasResume ? 'ATS Resume ready' : 'Sample: Build or upload PDF',
      route: '/resume',
    },
    {
      key: 'ats',
      label: 'ATS Score',
      done: hasAts && atsScore >= 80,
      isSample: !hasAts,
      value: hasAts ? `${atsScore}/100` : 'Sample: 74/100',
      route: '/resume',
    },
    {
      key: 'aim',
      label: 'Career Aim',
      done: hasAim,
      isSample: !hasAim,
      value: hasAim ? profile.career_aim : 'Sample: Software Developer',
      route: '/practice',
    },
    {
      key: 'quickTest',
      label: 'Quick Test',
      done: hasTest,
      isSample: !hasTest,
      value: hasTest ? `${latestAttempt.score}% (${latestAttempt.total} MCQs)` : 'Sample: 80% (10 MCQs)',
      route: '/practice',
    },
    {
      key: 'jobsApplied',
      label: 'Jobs Applied',
      done: realAppsCount > 0,
      isSample: realAppsCount === 0,
      value: realAppsCount > 0 ? `${realAppsCount} applied` : 'Sample: 1 demo application',
      route: '/jobs',
    },
  ];

  const batchNotices = [
    {
      id: 'notice-batch1',
      batch: 'batch1',
      title: 'Batch 1 - Nov Job Drives Open',
      detail: `${batch1Count} curated listing${batch1Count === 1 ? '' : 's'} + live search available in Jobs > Batch 1.`,
      active: true,
    },
    {
      id: 'notice-batch2',
      batch: 'batch2',
      title: 'Batch 2 - Dec Placement Wave',
      detail:
        batch2Count > 0
          ? `${batch2Count} Batch 2 post${batch2Count === 1 ? '' : 's'} published by placement admins.`
          : 'Jobs will be posted in Dec.',
      active: batch2Count > 0,
    },
  ];

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      photoUrl: user.photo_url || '',
      batch: user.batch,
    },
    profile: {
      intake,
      resume,
      atsReport,
      atsScore,
      careerAim: profile?.career_aim || '',
      aimConfirmed: profile?.aim_confirmed === true,
      aimQuestions,
      aimRecommendations,
      skillRoadmap,
      preferredRoles: asJson(profile?.preferred_roles_json, []),
      preferredLocations: asJson(profile?.preferred_locations_json, []),
      jobSearchRequestedAt: profile?.job_search_requested_at || null,
      tokenUsage,
    },
    latestTest: latestAttempt
      ? {
          id: latestAttempt.id,
          roleLabel: latestAttempt.role_label,
          score: latestAttempt.score,
          total: latestAttempt.total,
          weakTopics: asJson(latestAttempt.weak_topics_json, []),
          createdAt: latestAttempt.created_at,
        }
      : null,
    applications,
    tracker,
    batchNotices,
  };
}

export async function saveStudentProfile(
  userId,
  { intake = null, resume = null, atsReport = null, tokenDelta = null }
) {
  const profile = await getOrCreateProfileRow(userId);
  const now = new Date().toISOString();

  const nextIntake = intake || asJson(profile?.intake_json, null);
  const nextResume = resume || asJson(profile?.resume_json, null);

  let nextReport = atsReport;
  if (!nextReport && nextResume && nextIntake) {
    nextReport = scoreResume(nextResume, nextIntake);
  }
  const nextScore =
    typeof nextReport?.score === 'number'
      ? nextReport.score
      : profile?.ats_score ?? null;

  const nextTokens = tokenDelta
    ? accumulateTokens(profile?.token_usage_json, tokenDelta)
    : asJson(profile?.token_usage_json, { inputTokens: 0, outputTokens: 0, totalTokens: 0 });

  await query(
    `UPDATE student_profiles
     SET intake_json = $1::jsonb,
         resume_json = $2::jsonb,
         ats_report_json = $3::jsonb,
         ats_score = $4,
         token_usage_json = $5::jsonb,
         updated_at = $6
     WHERE user_id = $7`,
    [
      nextIntake ? JSON.stringify(nextIntake) : null,
      nextResume ? JSON.stringify(nextResume) : null,
      nextReport ? JSON.stringify(nextReport) : null,
      nextScore,
      JSON.stringify(nextTokens),
      now,
      userId,
    ]
  );

  const studentName = nextIntake?.personal?.name?.trim();
  if (studentName) {
    await query('UPDATE users SET name = $1, last_active_at = $2 WHERE id = $3', [
      studentName,
      now,
      userId,
    ]);
  } else {
    await query('UPDATE users SET last_active_at = $1 WHERE id = $2', [now, userId]);
  }

  return getStudentDashboardState(userId);
}

/**
 * Saves Role 1, Role 2 and Preferred Location 1, Location 2 + starts 12-hour curation window.
 */
export async function saveJobPreferences(
  userId,
  { role1 = '', role2 = '', location1 = '', location2 = '' } = {}
) {
  const cleanRole1 = String(role1 || '').trim();
  const cleanRole2 = String(role2 || '').trim();
  const cleanLoc1 = String(location1 || '').trim();
  const cleanLoc2 = String(location2 || '').trim();

  if (!cleanRole1) {
    throw new ApiError(400, 'Please enter at least Job Role 1.');
  }
  if (!cleanLoc1) {
    throw new ApiError(400, 'Please enter at least Preferred Location 1.');
  }

  const profile = await getOrCreateProfileRow(userId);
  const roles = [cleanRole1, cleanRole2].filter(Boolean);
  const locations = [cleanLoc1, cleanLoc2].filter(Boolean);
  const now = new Date();
  const requestedAt = profile?.job_search_requested_at || now.toISOString();
  const readyAt = new Date(new Date(requestedAt).getTime() + 12 * 60 * 60 * 1000).toISOString();

  await query(
    `UPDATE student_profiles
     SET preferred_roles_json = $1::jsonb,
         preferred_locations_json = $2::jsonb,
         job_search_requested_at = COALESCE(job_search_requested_at, $3),
         career_aim = COALESCE(NULLIF(career_aim, ''), $4),
         updated_at = $5
     WHERE user_id = $6`,
    [
      JSON.stringify(roles),
      JSON.stringify(locations),
      requestedAt,
      cleanRole1,
      now.toISOString(),
      userId,
    ]
  );

  await query('UPDATE users SET last_active_at = $1 WHERE id = $2', [now.toISOString(), userId]);

  return {
    preferredRoles: roles,
    preferredLocations: locations,
    jobSearchRequestedAt: requestedAt,
    readyAt,
  };
}

function buildDraftResumeForAts(intake) {
  const tech = intake?.skills?.technical || [];
  const soft = intake?.skills?.soft || [];
  const projects = (intake?.projects || [])
    .filter((p) => p?.title?.trim())
    .map((p) => ({
      title: p.title.trim(),
      techStack: p.techStack || '',
      link: p.link || '',
      bullets: Array.isArray(p.bullets) && p.bullets.length > 0
        ? p.bullets.map((b) => String(b).trim()).filter(Boolean)
        : p.description
          ? [String(p.description).trim()]
          : [],
    }));
  const experience = (intake?.experience || [])
    .filter((e) => e?.company?.trim() || e?.role?.trim())
    .map((e) => ({
      company: e.company || '',
      role: e.role || '',
      duration: e.duration || '',
      bullets: Array.isArray(e.bullets) && e.bullets.length > 0
        ? e.bullets.map((b) => String(b).trim()).filter(Boolean)
        : e.description
          ? [String(e.description).trim()]
          : [],
    }));
  return {
    sectionOrder: ['Summary', 'Education', 'Skills', 'Projects', 'Experience', 'Certifications'],
    summary: `${intake?.education?.[0]?.degree || 'Candidate'} targeting ${intake?.target?.role || 'engineering'} roles with skills in ${tech.slice(0, 6).join(', ') || 'software development'}.`,
    skillsGrouped: [
      ...(tech.length ? [{ category: 'Technical Skills', items: tech }] : []),
      ...(soft.length ? [{ category: 'Soft Skills', items: soft }] : []),
    ],
    education: intake?.education || [],
    projects,
    experience,
    certifications: intake?.extras?.certifications || [],
  };
}

/**
 * Builds a rich, strictly factual candidate brief from intake, generated resume,
 * ATS rubric breakdown, and saved preferences so AI prompts tailor responses
 * specifically to this individual student without inventing facts.
 */
function buildCandidateAiContext({ intake, resume, atsReport = null, profile = null }) {
  const prefRoles = asJson(profile?.preferred_roles_json, []);
  const prefLocations = asJson(profile?.preferred_locations_json, []);
  const allSkills = Array.from(
    new Set([
      ...(intake?.skills?.technical || []),
      ...((resume?.skillsGrouped || []).flatMap((g) => g.items || [])),
      ...(intake?.skills?.soft || []),
    ])
  )
    .map((s) => String(s || '').trim())
    .filter(Boolean)
    .slice(0, 24);

  const projects = (resume?.projects || intake?.projects || [])
    .filter((p) => p?.title?.trim())
    .slice(0, 5)
    .map((p) => ({
      title: String(p.title).trim(),
      techStack: String(p.techStack || '').trim(),
      hasLink: Boolean(p.link && String(p.link).trim()),
      bullets: Array.isArray(p.bullets)
        ? p.bullets.map((b) => String(b).trim()).filter(Boolean).slice(0, 3)
        : p.description
          ? [String(p.description).trim()]
          : [],
    }));

  const experience = (resume?.experience || intake?.experience || [])
    .filter((e) => e?.role?.trim() || e?.company?.trim())
    .slice(0, 4)
    .map((e) => ({
      role: String(e.role || '').trim(),
      company: String(e.company || '').trim(),
      duration: String(e.duration || '').trim(),
      bullets: Array.isArray(e.bullets)
        ? e.bullets.map((b) => String(b).trim()).filter(Boolean).slice(0, 3)
        : e.description
          ? [String(e.description).trim()]
          : [],
    }));

  const firstEdu = intake?.education?.[0] || resume?.education?.[0] || {};
  const ctx = {
    candidateName: String(intake?.personal?.name || '').trim().split(/\s+/)[0] || '',
    city: String(intake?.personal?.city || '').trim(),
    targetRole: String(intake?.target?.role || prefRoles[0] || '').trim(),
    preferredRoles: prefRoles.slice(0, 2),
    preferredLocations: prefLocations.slice(0, 2),
    education: {
      degree: String(firstEdu?.degree || '').trim(),
      college: String(firstEdu?.college || '').trim(),
      year: String(firstEdu?.year || '').trim(),
      cgpa: String(firstEdu?.cgpa || '').trim(),
    },
    linksPresent: {
      linkedin: Boolean(intake?.personal?.linkedin?.trim()),
      github: Boolean(intake?.personal?.github?.trim()),
      portfolio: Boolean(intake?.personal?.portfolio?.trim()),
    },
    skills: allSkills,
    projects,
    experience,
    certifications: (resume?.certifications || intake?.extras?.certifications || []).slice(0, 6),
    achievements: (resume?.achievements || intake?.extras?.achievements || []).slice(0, 5),
  };

  if (atsReport) {
    ctx.atsScore = atsReport.score;
    ctx.wordCount = atsReport.wordCount || 0;
    ctx.atsBreakdown = atsReport.breakdown || {};
    ctx.missingKeywords = (atsReport.missingKeywords || []).slice(0, 10);
    ctx.atsIssues = (atsReport.issues || []).map((i) => ({
      id: i.id,
      title: i.title,
      detail: i.detail,
    }));
  }

  return ctx;
}

/**
 * Analyzes an uploaded/filled resume:
 * 1. Computes genuine deterministic ATS score & breakdown.
 * 2. Runs smart AI detection (cached by content hash) for personalized fit, missing skills,
 *    "what you need to do" steps, 2 suggested dream roles, and student-specific AI tips.
 */
export async function analyzeResumeAndSuggest(userId, { intake = null, resume = null, bypassCache = false } = {}) {
  const profile = await getOrCreateProfileRow(userId);
  const resolvedIntake = intake || asJson(profile?.intake_json, null);
  if (!resolvedIntake) {
    throw new ApiError(400, 'Please upload a resume PDF or fill your profile details first.');
  }

  const resolvedResume = resume || asJson(profile?.resume_json, null) || buildDraftResumeForAts(resolvedIntake);
  const atsReport = scoreResume(resolvedResume, resolvedIntake);
  const atsScore = atsReport.score;

  const candidateFacts = buildCandidateAiContext({
    intake: resolvedIntake,
    resume: resolvedResume,
    atsReport,
    profile,
  });

  const { model: smartModel } = getLlmConfig({ tier: 'smart' });
  const hash = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        promptVersion: 'v2_personalized',
        candidateFacts,
        model: smartModel,
      })
    )
    .digest('hex');
  const cacheKey = `resume_analyze:${hash}`;

  let aiParsed = null;
  let usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

  if (!bypassCache) {
    try {
      const cached = await queryOne(
        'SELECT response_json, expires_at FROM llm_cache WHERE cache_key = $1',
        [cacheKey]
      );
      if (cached && new Date(cached.expires_at).getTime() > Date.now() && cached.response_json) {
        aiParsed = asJson(cached.response_json, null);
      }
    } catch {
      // non-blocking
    }
  }

  if (!aiParsed) {
    try {
      const llmOut = await callLlm({
        systemPrompt: `You are a sharp, hyper-personalized technical career mentor & ATS reviewer for one specific candidate.
CRITICAL RULES:
- Use ONLY real facts present in candidateFacts (exact degree, skills, project titles & bullets, internships, certifications, links, ATS rubric breakdown). NEVER invent skills, companies, metrics, or projects.
- Every item you write MUST be specific to THIS candidate's actual resume — cite their real project titles, tech stack, internship, degree/branch, or exact ATS weak point by name. Zero generic fluff like "add more skills" or "improve formatting" without specifying WHICH project/section and WHAT exact change.
- Suggest 2 realistic entry-level / fresher "suggestedRoles" that genuinely match their actual projects + degree + skills.
- Write "personalizedFit": 1-2 honest sentences explaining why those 2 roles fit THIS candidate specifically using their named projects/skills/degree.
- Identify "missingSkills": ONLY real core skills genuinely missing for those 2 roles (return [] if their stack is already complete and ATS >= 80 — do NOT upsell unnecessarily).
- Write "whatToDo": concrete, step-by-step fixes naming the exact project/section in their resume when ATS < 80 or real gaps exist (return [] if already strong).
- Write "aiSuggestions": 2-3 high-signal, resume-specific observations (e.g., pointing out a strong project worth highlighting, a specific bullet lacking numbers, or an unused link/certification).
- Return ONLY strictly valid JSON.`,
        userPrompt: `Candidate Resume Facts:
${JSON.stringify(candidateFacts)}

Return JSON:
{
  "personalizedFit": "1-2 sentences tying THIS student's exact projects/skills/degree to the 2 roles",
  "suggestedRoles": ["Role 1", "Role 2"],
  "skillsHave": ["verified skills from this resume relevant to the roles"],
  "missingSkills": ["only genuinely missing core skills for these roles, or []"],
  "whatToDo": ["Specific action referencing THIS resume's exact project/section"],
  "aiSuggestions": ["Specific high-signal observation about THIS resume"]
}`,
        maxTokens: 750,
        temperature: 0.1,
        tier: 'smart',
      });
      aiParsed = parseLlmJson(llmOut.text);
      usage = llmOut.usage || usage;

      try {
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
        await query(
          `INSERT INTO llm_cache (cache_key, kind, response_json, model, tokens_used, expires_at)
           VALUES ($1, 'resume_analyze', $2::jsonb, $3, $4, $5)
           ON CONFLICT (cache_key) DO UPDATE SET
             response_json = excluded.response_json,
             tokens_used = excluded.tokens_used,
             expires_at = excluded.expires_at`,
          [cacheKey, JSON.stringify(aiParsed), llmOut.model, usage.totalTokens || 0, expiresAt]
        );
      } catch {
        // non-blocking
      }
    } catch (err) {
      console.warn('[Resume Analyze] AI suggestion fallback:', err?.message || String(err));
    }
  }

  const suggestedRoles = Array.isArray(aiParsed?.suggestedRoles)
    ? aiParsed.suggestedRoles.map((r) => String(r).trim()).filter(Boolean).slice(0, 2)
    : [resolvedIntake?.target?.role || 'Software Developer'].filter(Boolean);
  const skillsHave = Array.isArray(aiParsed?.skillsHave) && aiParsed.skillsHave.length > 0
    ? aiParsed.skillsHave.map(String)
    : candidateFacts.skills;
  const missingSkills = Array.isArray(aiParsed?.missingSkills)
    ? aiParsed.missingSkills.map(String).filter(Boolean)
    : atsReport.missingKeywords || [];

  const issueSteps = (atsReport.issues || []).map((i) => `${i.title}: ${i.detail}`);
  const aiWhatToDo = Array.isArray(aiParsed?.whatToDo)
    ? aiParsed.whatToDo.map((s) => String(s).trim()).filter(Boolean)
    : [];
  const whatToDo = Array.from(new Set([...aiWhatToDo, ...issueSteps])).slice(0, 5);
  const aiSuggestions = Array.isArray(aiParsed?.aiSuggestions) && aiParsed.aiSuggestions.length > 0
    ? aiParsed.aiSuggestions.map((s) => String(s).trim()).filter(Boolean).slice(0, 4)
    : atsReport.tips || [];
  const personalizedFit =
    String(aiParsed?.personalizedFit || '').trim() ||
    (suggestedRoles.length > 0
      ? `Based on your ${candidateFacts.education.degree || 'background'} and ${candidateFacts.skills.slice(0, 4).join(', ') || 'resume'} profile, ${suggestedRoles.join(' / ')} matches your experience best.`
      : '');

  const hasGaps = atsScore < 80 || missingSkills.length > 0 || (atsReport.issues || []).length > 0;
  const roadmap = {
    role: suggestedRoles[0] || resolvedIntake?.target?.role || 'Software Developer',
    reason: personalizedFit || 'Based on your resume analysis and ATS rubric.',
    skillsHave,
    missingSkills,
    needsUpskilling: missingSkills.length > 0,
    summaryMessage:
      missingSkills.length > 0
        ? `Close ${missingSkills.length} missing skill(s) to boost shortlist chances.`
        : 'Your skills match your target direction well — no extra upskilling needed.',
  };

  const now = new Date().toISOString();
  const nextTokens = accumulateTokens(profile?.token_usage_json, usage);
  await query(
    `UPDATE student_profiles
     SET intake_json = $1::jsonb,
         ats_report_json = $2::jsonb,
         ats_score = $3,
         skill_roadmap_json = $4::jsonb,
         token_usage_json = $5::jsonb,
         updated_at = $6
     WHERE user_id = $7`,
    [
      JSON.stringify(resolvedIntake),
      JSON.stringify(atsReport),
      atsScore,
      JSON.stringify(roadmap),
      JSON.stringify(nextTokens),
      now,
      userId,
    ]
  );

  return {
    atsScore,
    atsReport,
    hasGaps,
    personalizedFit,
    suggestedRoles,
    skillsHave,
    missingSkills,
    whatToDo: hasGaps ? whatToDo : [],
    aiSuggestions,
    roadmap,
    tokenLog: usage,
  };
}

/**
 * Deterministic + LLM-assisted career aim evaluation respecting Smart AI Rules:
 * - Uses LLM_MODEL_SMART if configured (tier: 'smart')
 * - ATS < 80 -> show real ATS issues & fixes first
 * - ATS >= 80 -> infer aim from resume (cached by content hash) or ask MAX 2 short questions -> recommend 2-3 roles -> skill roadmap
 * - Never invents facts; says "not enough information" instead of guessing
 */
export async function evaluateCareerAim(userId, { answers = null, bypassCache = false } = {}) {
  const profile = await getOrCreateProfileRow(userId);
  const intake = asJson(profile?.intake_json, null);
  const resume = asJson(profile?.resume_json, null);
  let atsReport = asJson(profile?.ats_report_json, null);

  if (!intake || !resume) {
    throw new ApiError(400, 'Please build or import your resume first before running Career Aim.');
  }

  if (!atsReport) {
    atsReport = scoreResume(resume, intake);
  }
  const atsScore = typeof profile?.ats_score === 'number' ? profile.ats_score : atsReport.score;

  // Smart AI Rule: If ATS < 80, show real reasons and fixes first
  if (atsScore < 80) {
    return {
      gatedByAts: true,
      atsScore,
      issues: atsReport.issues || [],
      tips: atsReport.tips || [],
      missingKeywords: atsReport.missingKeywords || [],
      message:
        'Your ATS score is below 80. Review and apply the fixes below first to strengthen your resume.',
    };
  }

  const compactFacts = buildCandidateAiContext({
    intake,
    resume,
    atsReport,
    profile,
  });

  // Case 1: Student submitted answers to the max 2 clarifying questions
  if (Array.isArray(answers) && answers.length > 0) {
    const cleanAnswers = answers.slice(0, 2).map((a) => ({
      question: String(a?.question || '').slice(0, 200),
      answer: String(a?.answer || '').slice(0, 300),
    }));

    const llmOut = await callLlm({
      systemPrompt: `You are an honest, deeply personalized career advisor for one specific student.
STRICT RULES:
- Use ONLY skills, degrees, project titles/bullets, internships, and certifications explicitly present in candidateFacts + the student's 2 answers.
- NEVER invent companies, tools, numbers, or achievements.
- Recommend ONLY 2-3 entry-level roles that genuinely fit THIS candidate and cite their exact project names, skills, and answers in each reason.
- If the facts are insufficient to recommend any role honestly, return "recommendations": [] and "insufficientNote": "not enough information".
- Return ONLY valid JSON.`,
      userPrompt: `Candidate facts: ${JSON.stringify(compactFacts)}
Student answers: ${JSON.stringify(cleanAnswers)}

Return JSON:
{
  "insufficientNote": "",
  "recommendations": [
    {
      "role": "Role Name",
      "reason": "1-2 sentence reason citing their exact project/internship/skills + answer",
      "skillsHave": ["skills from their resume relevant to this role"],
      "missingSkills": ["only genuinely missing core skills for this role, or [] if already strong"]
    }
  ]
}`,
      maxTokens: 700,
      temperature: 0.1,
      tier: 'smart',
    });

    const parsed = parseLlmJson(llmOut.text);
    const recommendations = Array.isArray(parsed?.recommendations)
      ? parsed.recommendations
          .slice(0, 3)
          .map((r) => ({
            role: String(r?.role || '').trim(),
            reason: String(r?.reason || '').trim(),
            skillsHave: Array.isArray(r?.skillsHave) ? r.skillsHave.map(String) : [],
            missingSkills: Array.isArray(r?.missingSkills) ? r.missingSkills.map(String) : [],
          }))
          .filter((r) => r.role)
      : [];

    const now = new Date().toISOString();
    const nextTokens = accumulateTokens(profile?.token_usage_json, llmOut.usage);
    await query(
      `UPDATE student_profiles
       SET aim_recommendations_json = $1::jsonb, token_usage_json = $2::jsonb, updated_at = $3
       WHERE user_id = $4`,
      [JSON.stringify(recommendations), JSON.stringify(nextTokens), now, userId]
    );

    return {
      gatedByAts: false,
      atsScore,
      status: 'recommendations',
      insufficientNote: parsed?.insufficientNote || (recommendations.length === 0 ? 'not enough information' : ''),
      recommendations,
      tokenLog: llmOut.usage,
    };
  }

  // Case 2: Initial Smart AI Career Aim check -> infer aim OR ask MAX 2 short questions (cached by content hash)
  const { model: smartModel } = getLlmConfig({ tier: 'smart' });
  const aimHash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ promptVersion: 'v2_personalized', compactFacts, model: smartModel }))
    .digest('hex');
  const cacheKey = `career_aim:${aimHash}`;

  let parsed = null;
  let usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

  if (!bypassCache) {
    try {
      const cached = await queryOne(
        'SELECT response_json, expires_at FROM llm_cache WHERE cache_key = $1',
        [cacheKey]
      );
      if (cached && new Date(cached.expires_at).getTime() > Date.now() && cached.response_json) {
        parsed = asJson(cached.response_json, null);
      }
    } catch {
      // non-blocking
    }
  }

  if (!parsed) {
    const llmOut = await callLlm({
      systemPrompt: `You are a sharp, honest career counselor inspecting ONE specific candidate's resume.
CRITICAL RULES:
- Use ONLY skills, project titles/bullets, degree/branch, certifications, and internships present in the input. Never fabricate facts.
- If a clear entry-level role can be inferred directly from projects + skills + degree, set "canInfer": true and cite their exact projects/skills in "reason".
- If unclear or mixed (e.g. projects span two different domains), set "canInfer": false and provide AT MOST 2 short clarifying questions in "questions" that directly reference their actual background/projects.
- If there is almost no usable information, say "not enough information" in "reason" and ask 2 tailored clarifying questions.
- Only include "missingSkills" if there is a genuine skill gap for the inferred role; leave [] if the resume is already strong.
- Return ONLY valid JSON.`,
      userPrompt: `Inspect this candidate's resume facts:
${JSON.stringify(compactFacts)}

Return JSON:
{
  "canInfer": true,
  "inferredAim": "e.g. Full Stack Developer or not enough information",
  "reason": "Brief grounded reason citing their exact projects/skills/degree",
  "skillsHave": ["..."],
  "missingSkills": ["..."],
  "questions": []
}`,
      maxTokens: 600,
      temperature: 0.1,
      tier: 'smart',
    });

    parsed = parseLlmJson(llmOut.text);
    usage = llmOut.usage || usage;

    try {
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      await query(
        `INSERT INTO llm_cache (cache_key, kind, response_json, model, tokens_used, expires_at)
         VALUES ($1, 'career_aim', $2::jsonb, $3, $4, $5)
         ON CONFLICT (cache_key) DO UPDATE SET
           response_json = excluded.response_json,
           tokens_used = excluded.tokens_used,
           expires_at = excluded.expires_at`,
        [cacheKey, JSON.stringify(parsed), llmOut.model, usage.totalTokens || 0, expiresAt]
      );
    } catch {
      // non-blocking
    }
  }

  const now = new Date().toISOString();
  const nextTokens = accumulateTokens(profile?.token_usage_json, usage);
  const inferredRaw = String(parsed?.inferredAim || '').trim();
  const inferredIsUsable =
    Boolean(parsed?.canInfer) &&
    Boolean(inferredRaw) &&
    !/not enough information/i.test(inferredRaw);

  if (inferredIsUsable) {
    const skillsHave = Array.isArray(parsed.skillsHave) ? parsed.skillsHave.map(String) : [];
    const missingSkills = Array.isArray(parsed.missingSkills) ? parsed.missingSkills.map(String) : [];
    const needsUpskilling = missingSkills.length > 0;
    const roadmap = {
      role: inferredRaw,
      reason: String(parsed.reason || '').trim(),
      skillsHave,
      missingSkills,
      needsUpskilling,
      summaryMessage: needsUpskilling
        ? `Targeted upskilling can help bridge ${missingSkills.length} missing skill${missingSkills.length === 1 ? '' : 's'} for ${inferredRaw}.`
        : `Your resume is already well-aligned for ${inferredRaw} — no extra upskilling required right now.`,
    };

    await query(
      `UPDATE student_profiles
       SET career_aim = $1, aim_confirmed = false, skill_roadmap_json = $2::jsonb, token_usage_json = $3::jsonb, updated_at = $4
       WHERE user_id = $5`,
      [inferredRaw, JSON.stringify(roadmap), JSON.stringify(nextTokens), now, userId]
    );

    return {
      gatedByAts: false,
      atsScore,
      status: 'inferred',
      inferredAim: inferredRaw,
      roadmap,
      tokenLog: usage,
    };
  }

  const questions = Array.isArray(parsed?.questions) && parsed.questions.length > 0
    ? parsed.questions.map((q) => String(q).trim()).filter(Boolean).slice(0, 2)
    : [
        'Which type of work interests you most: frontend UI, backend APIs, data/analytics, or core engineering?',
        'Which 2–3 tools or languages are you most comfortable using in interviews?',
      ];

  await query(
    `UPDATE student_profiles
     SET aim_questions_json = $1::jsonb, token_usage_json = $2::jsonb, updated_at = $3
     WHERE user_id = $4`,
    [JSON.stringify(questions), JSON.stringify(nextTokens), now, userId]
  );

  return {
    gatedByAts: false,
    atsScore,
    status: 'needs_questions',
    questions,
    tokenLog: usage,
  };
}

export async function confirmCareerAim(userId, { chosenRole, skillsHave = null, missingSkills = null }) {
  const cleanRole = String(chosenRole || '').trim();
  if (!cleanRole) {
    throw new ApiError(400, 'Please select or enter a target career aim.');
  }

  const profile = await getOrCreateProfileRow(userId);
  const existingRoadmap = asJson(profile?.skill_roadmap_json, null);
  const recommendations = asJson(profile?.aim_recommendations_json, []);
  const matchedRec = recommendations.find(
    (r) => r.role.toLowerCase() === cleanRole.toLowerCase()
  );

  const finalHave = Array.isArray(skillsHave)
    ? skillsHave
    : matchedRec?.skillsHave || existingRoadmap?.skillsHave || [];
  const finalMissing = Array.isArray(missingSkills)
    ? missingSkills
    : matchedRec?.missingSkills || existingRoadmap?.missingSkills || [];

  const needsUpskilling = finalMissing.length > 0;
  const roadmap = {
    role: cleanRole,
    reason: matchedRec?.reason || existingRoadmap?.reason || `Confirmed target role: ${cleanRole}`,
    skillsHave: finalHave,
    missingSkills: finalMissing,
    needsUpskilling,
    summaryMessage: needsUpskilling
      ? `Focus on closing ${finalMissing.length} missing skill${finalMissing.length === 1 ? '' : 's'} for ${cleanRole}.`
      : `Your resume is already strong for ${cleanRole} — no upskilling needed.`,
  };

  const now = new Date().toISOString();
  await query(
    `UPDATE student_profiles
     SET career_aim = $1, aim_confirmed = true, skill_roadmap_json = $2::jsonb, updated_at = $3
     WHERE user_id = $4`,
    [cleanRole, JSON.stringify(roadmap), now, userId]
  );
  await query('UPDATE users SET last_active_at = $1 WHERE id = $2', [now, userId]);

  return {
    careerAim: cleanRole,
    aimConfirmed: true,
    roadmap,
  };
}

function buildRoleCacheKey(roleLabel, skills = []) {
  const normRole = String(roleLabel || 'Software Developer')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  const normSkills = skills
    .map((s) => String(s).trim().toLowerCase())
    .filter(Boolean)
    .sort()
    .slice(0, 5)
    .join(',');
  return `${normRole}::${normSkills}`;
}

/**
 * Generates 10 role+skills MCQs once per role using LLM_MODEL (cheap tier) and caches them in Postgres `mcq_bank`.
 */
export async function startQuickTest(userId) {
  const profile = await getOrCreateProfileRow(userId);
  const intake = asJson(profile?.intake_json, null);

  const roleLabel =
    profile?.career_aim?.trim() ||
    intake?.target?.role?.trim() ||
    'Software Developer';
  const skills = (intake?.skills?.technical || []).slice(0, 8);
  const roleKey = buildRoleCacheKey(roleLabel, skills);

  let bankRow = await queryOne('SELECT * FROM mcq_bank WHERE role_key = $1', [roleKey]);
  const cached = Boolean(bankRow);
  let tokensUsed = 0;

  if (!bankRow) {
    const llmOut = await callLlm({
      systemPrompt: `You are a senior technical interviewer designing a realistic entry-level skill check for "${roleLabel}".
Create exactly 10 practical scenario, debugging, and core-concept multiple-choice questions specifically grounded in the candidate's listed skills (avoid generic definition trivia).
Each question must have 4 plausible options, 1 unambiguously correct answer index (0-3), a specific topic tag, and a concise 1-sentence explanation.
Return ONLY strictly valid JSON.`,
      userPrompt: `Generate 10 practical MCQs for role "${roleLabel}" targeting skills: ${skills.join(', ') || 'JavaScript, SQL, Problem Solving'}.
Return JSON:
{
  "questions": [
    {
      "id": 1,
      "topic": "Topic Name",
      "question": "Practical scenario or debugging question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "1-sentence explanation"
    }
  ]
}`,
      maxTokens: 1450,
      temperature: 0.15,
      tier: 'cheap',
    });

    const parsed = parseLlmJson(llmOut.text);
    const questions = Array.isArray(parsed?.questions)
      ? parsed.questions
          .slice(0, 10)
          .map((q, idx) => ({
            id: idx + 1,
            topic: String(q?.topic || roleLabel).trim(),
            question: String(q?.question || '').trim(),
            options: Array.isArray(q?.options) ? q.options.slice(0, 4).map(String) : [],
            correctIndex: Math.min(3, Math.max(0, Number(q?.correctIndex || 0))),
            explanation: String(q?.explanation || '').trim(),
          }))
          .filter((q) => q.question && q.options.length === 4)
      : [];

    if (questions.length < 5) {
      throw new ApiError(502, 'Could not generate enough valid MCQs. Please try again.');
    }

    tokensUsed = llmOut.usage?.totalTokens || 0;
    const nextTokens = accumulateTokens(profile?.token_usage_json, llmOut.usage);
    const now = new Date().toISOString();

    await query(
      `INSERT INTO mcq_bank (id, role_key, role_label, questions_json, model, tokens_used, created_at)
       VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7)
       ON CONFLICT (role_key) DO UPDATE SET
         questions_json = excluded.questions_json,
         model = excluded.model,
         tokens_used = excluded.tokens_used`,
      [newId(), roleKey, roleLabel, JSON.stringify(questions), llmOut.model, tokensUsed, now]
    );

    await query(
      'UPDATE student_profiles SET token_usage_json = $1::jsonb, updated_at = $2 WHERE user_id = $3',
      [JSON.stringify(nextTokens), now, userId]
    );

    bankRow = await queryOne('SELECT * FROM mcq_bank WHERE role_key = $1', [roleKey]);
  }

  const fullQuestions = asJson(bankRow.questions_json, []);
  const publicQuestions = fullQuestions.map(({ id, topic, question, options }) => ({
    id,
    topic,
    question,
    options,
  }));

  return {
    roleKey,
    roleLabel: bankRow.role_label,
    cached,
    tokensUsed,
    questions: publicQuestions,
  };
}

export async function submitQuickTest(userId, { roleKey, answers = {} }) {
  const bankRow = await queryOne('SELECT * FROM mcq_bank WHERE role_key = $1', [roleKey]);
  if (!bankRow) {
    throw new ApiError(404, 'Quick test session not found. Please start the test again.');
  }

  const questions = asJson(bankRow.questions_json, []);
  if (questions.length === 0) {
    throw new ApiError(500, 'Cached test questions are empty.');
  }

  let correctCount = 0;
  const topicStats = new Map();
  const review = questions.map((q) => {
    const selectedRaw = answers[q.id] ?? answers[String(q.id)];
    const selectedIndex = typeof selectedRaw === 'number' ? selectedRaw : -1;
    const isCorrect = selectedIndex === q.correctIndex;
    if (isCorrect) correctCount++;

    const stat = topicStats.get(q.topic) || { total: 0, wrong: 0 };
    stat.total += 1;
    if (!isCorrect) stat.wrong += 1;
    topicStats.set(q.topic, stat);

    return {
      id: q.id,
      topic: q.topic,
      question: q.question,
      options: q.options,
      selectedIndex,
      correctIndex: q.correctIndex,
      isCorrect,
      explanation: q.explanation,
    };
  });

  const scorePct = Math.round((correctCount / questions.length) * 100);
  const weakTopics = Array.from(topicStats.entries())
    .filter(([, st]) => st.wrong > 0)
    .map(([topic]) => topic);

  const now = new Date().toISOString();
  const attemptId = newId();
  await query(
    `INSERT INTO test_attempts (id, user_id, role_label, score, total, weak_topics_json, answers_json, created_at)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8)`,
    [
      attemptId,
      userId,
      bankRow.role_label,
      scorePct,
      questions.length,
      JSON.stringify(weakTopics),
      JSON.stringify(answers),
      now,
    ]
  );

  await query('UPDATE users SET last_active_at = $1 WHERE id = $2', [now, userId]);

  return {
    attemptId,
    roleLabel: bankRow.role_label,
    score: scorePct,
    correctCount,
    total: questions.length,
    weakTopics,
    review,
  };
}
