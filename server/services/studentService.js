import {brand} from './platform.js';
import {questionTimes} from './practiceTiming.js';
import {campusTrends} from './practiceAnalysis.js';
import {getPracticeHistory} from './practiceService.js';
import crypto from 'node:crypto';
import { inTransaction, newId, query, queryAll, queryOne } from '../db.js';
import { ApiError, callLlm, getLlmConfig, parseLlmJsonSafely } from '../lib/llm.js';
import { scoreResume } from '../atsScorer.js';
import { getPlanForUser, resolveEffectivePlanId } from '../lib/plans.js';
import { getResumeQuotaForUser, getJobApplyQuotaForUser } from './subscriptionService.js';

export { getResumeQuotaForUser };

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
  return parseLlmJsonSafely(rawText);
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

export async function assertResumeQuotaAvailable(user) {
  const quota = await getResumeQuotaForUser(user);
  if (quota.unlimited) return quota;
  if (quota.remaining <= 0) {
    const msg =
      quota.tier === 'free'
        ? "You've used your 2 free resumes. Upgrade to a monthly plan with 3, 10 or 20 resumes."
        : `You've used all ${quota.limit} resumes on ${quota.planName} this month.`;
    throw new ApiError(403, msg, { limitReached: true, upgradeRequired: true, quota });
  }
  return quota;
}

export async function consumeResumeQuota(user,db={query}) {
  const plan=getPlanForUser(user);
  if(['admin','super_admin'].includes(user.role))return {unlimited:true};
  const month=new Date().toISOString().slice(0,7);
  const result=await db.query(`INSERT INTO student_profiles(user_id,resume_gen_count,resume_gen_month,updated_at)
    VALUES($1,1,$2,now()) ON CONFLICT(user_id) DO UPDATE
    SET resume_gen_count=CASE WHEN $3 OR student_profiles.resume_gen_month=$2 THEN student_profiles.resume_gen_count+1 ELSE 1 END,
        resume_gen_month=$2,updated_at=now()
    WHERE (NOT $3 AND student_profiles.resume_gen_month IS DISTINCT FROM $2) OR student_profiles.resume_gen_count<$4
    RETURNING resume_gen_count`,[user.id,month,plan.id==='free',plan.resumeMonthlyLimit]);
  if(!result.rows.length)throw new ApiError(403,plan.id==='free'?'You have used both free resumes.':'You have reached your monthly limit of '+plan.resumeMonthlyLimit+' resumes on '+plan.name+'.',{limitReached:true,upgradeRequired:true});
  const used=result.rows[0].resume_gen_count;
  return {limit:plan.resumeMonthlyLimit,used,remaining:plan.resumeMonthlyLimit-used,unlimited:false,planId:plan.id};
}

function getIstDateString(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(date);
}

/**
 * Records daily student activity & view count in Asia/Kolkata without blocking student requests.
 */
export async function recordStudentDailyActivity(userId, viewsDelta = 1) {
  if (!userId) return;
  try {
    const todayIst = getIstDateString();
    const nowIso = new Date().toISOString();
    await query(
      `INSERT INTO student_daily_activity (activity_date, user_id, page_views, last_seen_at)
       VALUES ($1::date, $2, $3, $4)
       ON CONFLICT (activity_date, user_id) DO UPDATE
         SET page_views = student_daily_activity.page_views + EXCLUDED.page_views,
             last_seen_at = EXCLUDED.last_seen_at`,
      [todayIst, userId, Math.max(1, Number(viewsDelta) || 1), nowIso]
    );
    await query(
      "UPDATE users SET last_active_at = $1 WHERE id = $2 AND role = 'student'",
      [nowIso, userId]
    );
  } catch {
    // Non-blocking telemetry
  }
}

export async function getStudentDashboardState(userId) {
  const user = await queryOne('SELECT * FROM users WHERE id = $1', [userId]);
  if (!user) throw new ApiError(404, 'Student account not found.');

  if (user.role === 'student') {
    await recordStudentDailyActivity(userId, 1);
  }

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
    "SELECT * FROM job_applications WHERE user_id = $1 AND status<>'demo' AND source NOT IN ('demo','ai_sample') ORDER BY created_at DESC",
    [userId]
  );

  await syncAutomaticStudentNotifications(user, userId);

  const aimProfileRow = await queryOne('SELECT * FROM aim_profiles WHERE user_id = $1', [userId]);
  const latestGapRow = await queryOne(
    'SELECT * FROM gap_reports WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
    [userId]
  );
  const weeklyProgress = await getWeeklyProgressState(userId);
  const notifications = await listNotifications(userId);
  const resumeQuota = await getResumeQuotaForUser(user);
  const jobApplyQuota = await getJobApplyQuotaForUser(user);
  const activePlan = getPlanForUser(user);
  const effectivePlanId = resolveEffectivePlanId(user);
  const studyGuide = asJson(profile?.study_guide_json, null);

  const hasProfile = Boolean(intake?.personal?.name?.trim() && intake?.personal?.email?.trim());
  const hasResume = Boolean(resume?.summary?.trim() || resume?.skillsGrouped?.length || resume?.experience?.length || resume?.projects?.length);
  const atsScore = typeof profile?.ats_score === 'number' ? profile.ats_score : atsReport?.score ?? null;
  const hasAts = typeof atsScore === 'number';
  const hasAim = Boolean(aimProfileRow?.aim_role || (profile?.career_aim && profile?.aim_confirmed === true));
  const hasTest = Boolean(latestAttempt);
  const realAppsCount = applications.length;

  const tracker = [
    {
      key: 'profile',
      label: 'Profile',
      done: hasProfile,
      value: hasProfile ? intake.personal.name : 'Complete profile details',
      route: '/resume',
    },
    {
      key: 'resume',
      label: 'Resume',
      done: hasResume,
      value: hasResume ? 'ATS Resume ready' : 'Build or upload PDF',
      route: '/resume',
    },
    {
      key: 'ats',
      label: 'ATS Score',
      done: hasAts && atsScore >= 80,
      value: hasAts ? `${atsScore}/100` : 'Not scored yet',
      route: '/resume',
    },
    {
      key: 'aim',
      label: 'Career Aim',
      done: hasAim,
      value: hasAim ? (aimProfileRow?.aim_role || profile.career_aim) : 'Choose a role',
      route: '/practice',
    },
    {
      key: 'quickTest',
      label: 'Quick Test',
      done: hasTest,
      value: hasTest ? `${latestAttempt.score}% (${latestAttempt.total} MCQs)` : 'No attempts yet',
      route: '/practice',
    },
    {
      key: 'jobsApplied',
      label: 'Jobs Applied',
      done: realAppsCount > 0,
      value: realAppsCount > 0 ? `${realAppsCount} applied` : '0 applied',
      route: '/jobs',
    },
  ];

  const resolvedGapReport = latestGapRow
    ? (() => {
        const parsedReport = asJson(latestGapRow.report_json, {});
        const enrichedSf =
          parsedReport?.skillFlowSuggestion?.recommended && !parsedReport?.skillFlowSuggestion?.courseTitle
            ? recommendSkillFlowCourse({
                aimRole: latestGapRow.aim_role,
                missingSkills: parsedReport.missingSkills || [],
                projectIdeas: parsedReport.missingExperienceOrProjects?.projectIdeas || [],
                missingCertifications:
                  parsedReport.missingExperienceOrProjects?.missingCertifications || [],
                existingReason: parsedReport.skillFlowSuggestion?.reason || '',
              })
            : parsedReport?.skillFlowSuggestion || null;
        return {
          id: latestGapRow.id,
          aimRole: latestGapRow.aim_role,
          readinessScore: latestGapRow.readiness_score,
          readinessExplanation: latestGapRow.readiness_explanation,
          ...parsedReport,
          ...(enrichedSf ? { skillFlowSuggestion: enrichedSf } : {}),
          model: latestGapRow.model,
          tokensUsed: latestGapRow.tokens_used,
          createdAt: latestGapRow.created_at,
        };
      })()
    : null;

  const bestProgramSuggestion = recommendSkillFlowCourse({
    aimRole: aimProfileRow?.aim_role || profile?.career_aim || 'Software Developer',
    missingSkills:
      resolvedGapReport?.missingSkills?.length > 0
        ? resolvedGapReport.missingSkills
        : asJson(latestAttempt?.weak_topics_json, []),
    projectIdeas: resolvedGapReport?.missingExperienceOrProjects?.projectIdeas || [],
    missingCertifications:
      resolvedGapReport?.missingExperienceOrProjects?.missingCertifications || [],
    existingReason: resolvedGapReport?.skillFlowSuggestion?.reason || '',
  });

  const branding=await brand();
  return {
    branding,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      photoUrl: user.photo_url || '',
      paidOnboardingSlot: user.paid_onboarding_slot || '',
      batch: user.batch || 'Unassigned',
    },
    subscription: {
      planId: effectivePlanId,
      planName: activePlan.name,
      plans:branding.plans,
      priceInr: branding.plans.find(p=>p.id===activePlan.id)?.priceInr||0,
      status: effectivePlanId === 'free' ? 'free' : 'active',
      startedAt: user.subscription_started_at || null,
      expiresAt: user.subscription_expires_at || null,
      entitlements: activePlan.entitlements,
    },
    resumeQuota,
    jobApplyQuota,
    campusTrends: await campusTrends(user),
    studyGuide,
    bestProgramSuggestion,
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
    practiceHistory: await getPracticeHistory(userId),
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
    aimProfile: aimProfileRow
      ? {
          aimRole: aimProfileRow.aim_role,
          branch: aimProfileRow.branch,
          college: aimProfileRow.college,
          graduationYear: aimProfileRow.graduation_year,
          sourceMode: aimProfileRow.source_mode,
          welcomeSeen: aimProfileRow.welcome_seen === true,
          dailyRegenDate: aimProfileRow.daily_regen_date || '',
          dailyRegenCount: Number(aimProfileRow.daily_regen_count || 0),
        }
      : {
          aimRole: profile?.career_aim || '',
          branch: intake?.education?.[0]?.degree || '',
          college: intake?.education?.[0]?.college || '',
          graduationYear: intake?.education?.[0]?.year || '',
          sourceMode: hasResume ? 'resume' : 'form',
          welcomeSeen: false,
          dailyRegenDate: '',
          dailyRegenCount: 0,
        },
    gapReport: resolvedGapReport,
    weeklyProgress,
    notifications,
    unreadNotificationCount: notifications.filter((n) => !n.readAt).length,
  };
}

export async function saveStudentProfile(
  userId,
  { intake = null, resume = null, atsReport = null, tokenDelta = null },
  generationUser=null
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

  async function persist(db){
    if(generationUser)await consumeResumeQuota(generationUser,db);
    await db.query(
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
      await db.query('UPDATE users SET name = $1, last_active_at = $2 WHERE id = $3', [
        studentName,
        now,
        userId,
      ]);
    } else {
      await db.query('UPDATE users SET last_active_at = $1 WHERE id = $2', [now, userId]);
    }
  }
  if(generationUser)await inTransaction(persist);
  else await persist({query});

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

export function buildDraftResumeForAts(intake) {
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
    summary: String(intake?.summary || intake?.personal?.summary || ''),
    skillsGrouped: [
      ...(tech.length ? [{ category: 'Technical Skills', items: tech }] : []),
      ...(soft.length ? [{ category: 'Soft Skills', items: soft }] : []),
    ],
    education: (intake?.education || []).filter(row=>row.degree || row.college),
    projects,
    experience,
    certifications: intake?.extras?.certifications || [],
    achievements: intake?.extras?.achievements || [],
    extracurricular: intake?.extras?.extracurricular || [],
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
        promptVersion: 'v3_mentor_projects',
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
        systemPrompt: `You are an extraordinary 1-on-1 personal AI career & engineering mentor who helps a student far more effectively than a generic human mentor.
CRITICAL RULES:
- Use ONLY real facts present in candidateFacts (exact degree, skills, project titles & bullets, internships, certifications, links, ATS rubric breakdown). NEVER invent skills, companies, metrics, or projects.
- PROJECT AUDIT (VERY IMPORTANT):
  * Deeply inspect candidateFacts.projects.
  * If candidateFacts.projects is empty (0 projects): set projectReview.status = "missing", headline = "Add Real-World Projects to Stand Out", and advise clearly: "To improve your resume, add 1–2 real-world projects solving a genuine problem with live deployment and measurable outcomes." Suggest 2 concrete real-world project ideas tailored specifically to their skills & degree.
  * If projects exist, judge strictly whether they are basic/tutorial/toy projects (e.g. calculator, todo app, simple clone, static page, lacking metrics/real architecture) OR strong real-world projects.
  * If projects are weak/basic or lack metrics/live links: set projectReview.status = "needs_improvement", cite the weak project(s) by name, explain why recruiters pass on them, explicitly state: "To improve your resume, upgrade or add real-world projects with real APIs, databases, edge cases, and measurable results", and propose 2 concrete real-world project upgrades matching THEIR exact skills.
  * Only if projects already show real-world scope, deployment/stack depth, and metrics: set projectReview.status = "strong".
- Every suggestion and "whatToDo" step MUST name their specific project title, tech stack, internship, degree, or exact ATS gap.
- Suggest 2 realistic entry-level / fresher "suggestedRoles" that fit THIS candidate.
- Identify "missingSkills" ONLY when genuinely needed for those 2 roles (return [] if strong and ATS >= 80).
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
  "aiSuggestions": ["Mentor-grade specific observation about THIS resume"],
  "projectReview": {
    "status": "missing | needs_improvement | strong",
    "headline": "Short honest verdict on their projects",
    "feedback": "Specific evaluation naming their projects (or noting 0 projects) and exactly how to improve with real-world work",
    "suggestedRealWorldProjects": [
      {
        "title": "Concrete Real-World Project Name",
        "problemStatement": "What real-world problem it solves + measurable outcome to build",
        "stack": "Tech stack matching this student's skills"
      }
    ]
  }
}`,
        maxTokens: 950,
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

  const hasProjects = (candidateFacts.projects || []).length > 0;
  const rawProjReview = aiParsed?.projectReview;
  const projectReview =
    rawProjReview && typeof rawProjReview === 'object'
      ? {
          status: ['missing', 'needs_improvement', 'strong'].includes(rawProjReview.status)
            ? rawProjReview.status
            : hasProjects
              ? 'needs_improvement'
              : 'missing',
          headline: String(rawProjReview.headline || '').trim() ||
            (hasProjects ? 'Project Quality Review' : 'No Projects Added Yet (Optional)'),
          feedback: String(rawProjReview.feedback || '').trim() ||
            (hasProjects
              ? 'To improve your resume, strengthen your project descriptions with real-world problem solving, architecture depth, and measurable results.'
              : 'No projects detected yet. You can continue without adding one now, and build 1-2 real-world projects with live links to improve recruiter shortlisting.'),
          suggestedRealWorldProjects: Array.isArray(rawProjReview.suggestedRealWorldProjects)
            ? rawProjReview.suggestedRealWorldProjects
                .slice(0, 2)
                .map((sp) => ({
                  title: String(sp?.title || '').trim(),
                  problemStatement: String(sp?.problemStatement || '').trim(),
                  stack: String(sp?.stack || '').trim(),
                }))
                .filter((sp) => sp.title)
            : [],
        }
      : {
          status: hasProjects ? 'needs_improvement' : 'missing',
          headline: hasProjects
            ? 'Upgrade Your Projects for Real-World Impact'
            : 'No Projects Detected (Optional)',
          feedback: hasProjects
            ? 'To improve your resume, make sure your projects demonstrate real-world use cases, clean architecture, and measurable outcomes rather than basic tutorial demos.'
            : 'Projects are optional to get started, but adding 1-2 real-world projects with live demos and measurable results will significantly improve your shortlist rate.',
          suggestedRealWorldProjects: [],
        };

  const hasGaps =
    atsScore < 80 ||
    missingSkills.length > 0 ||
    (atsReport.issues || []).length > 0 ||
    projectReview.status !== 'strong';
  const roadmap = {
    role: suggestedRoles[0] || resolvedIntake?.target?.role || 'Software Developer',
    reason: personalizedFit || 'Based on your resume analysis and ATS rubric.',
    skillsHave,
    missingSkills,
    projectReview,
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
    projectReview,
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

export async function submitQuickTest(userId, { roleKey, answers = {}, timeMs, seconds }) {
  const bankRow = await queryOne('SELECT * FROM mcq_bank WHERE role_key = $1', [roleKey]);
  if (!bankRow) {
    throw new ApiError(404, 'Quick test session not found. Please start the test again.');
  }

  const questions = asJson(bankRow.questions_json, []);
  if (questions.length === 0) {
    throw new ApiError(500, 'Cached test questions are empty.');
  }

  const duration = Number.isInteger(seconds) && seconds >= 0 && seconds <= 86400 ? seconds : null;
  const times = questionTimes(questions, timeMs, duration);
  let correctCount = 0;
  const topicStats = new Map();
  const review = questions.map((q) => {
    const selectedRaw = answers[q.id] ?? answers[String(q.id)];
    const selectedIndex = Number.isInteger(selectedRaw) && selectedRaw >= 0 && selectedRaw < q.options.length ? selectedRaw : -1;
    const isCorrect = selectedIndex === q.correctIndex;
    if (isCorrect) correctCount++;

    const stat = topicStats.get(q.topic) || { total: 0, wrong: 0 };
    stat.total += 1;
    if (!isCorrect) stat.wrong += 1;
    topicStats.set(q.topic, stat);

    return {
      id: q.id,
      timeMs: times.get(q.id),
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
      // Keep numbered choices readable by older clients. Save only the
      // server-graded evidence, without duplicating the question bank.
      JSON.stringify({
        ...Object.fromEntries(review.filter(q=>q.selectedIndex>=0).map(q=>[q.id,q.selectedIndex])),
        practiceV1: {seconds:duration, review:review.map(q=>({
          id:q.id, topic:q.topic, choice:q.selectedIndex<0?null:q.selectedIndex,
          correct:q.isCorrect, timeMs:q.timeMs
        }))}
      }),
      now,
    ]
  );

  await query('UPDATE users SET last_active_at = $1 WHERE id = $2', [now, userId]);

  return {
    attemptId,
    completedAt: now,
    roleLabel: bankRow.role_label,
    score: scorePct,
    correctCount,
    total: questions.length,
    weakTopics,
    review,
  };
}

/**
 * 1-on-1 Personal AI Mentor: outperforms a generic human mentor by grounding every response
 * strictly in the student's live ATS score, projects, skills, career aim, test weak topics,
 * and job preferences.
 */
export async function askAiMentor(userId, { message = '', history = [] } = {}) {
  const user = await queryOne('SELECT * FROM users WHERE id = $1', [userId]);
  const plan = getPlanForUser(user);
  if (!plan.entitlements.aiAssistant) {
    throw new ApiError(
      403,
      'Your 1-on-1 AI Job-Ready Assistant is included in JobReady Pro. Upgrade to unlock personalized mentoring.',
      { upgradeRequired: true, requiredPlan: 'pro_400' }
    );
  }

  const cleanMsg = String(message || '').trim();
  if (!cleanMsg) {
    throw new ApiError(400, 'Please enter a question for your AI Mentor.');
  }

  const profile = await getOrCreateProfileRow(userId);
  const intake = asJson(profile?.intake_json, null);
  const resume = asJson(profile?.resume_json, null);
  const atsReport = asJson(profile?.ats_report_json, null);
  const roadmap = asJson(profile?.skill_roadmap_json, null);

  const latestTest = await queryOne(
    'SELECT role_label, score, total, weak_topics_json, created_at FROM test_attempts WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
    [userId]
  );

  const candidateFacts = buildCandidateAiContext({
    intake: intake || {},
    resume: resume || null,
    atsReport: atsReport || null,
    profile,
  });

  const fullDossier = {
    ...candidateFacts,
    careerAim: profile?.career_aim || '',
    projectReview: roadmap?.projectReview || null,
    latestQuickTest: latestTest
      ? {
          role: latestTest.role_label,
          scorePct: latestTest.score,
          weakTopics: asJson(latestTest.weak_topics_json, []),
        }
      : null,
  };

  const compactHistory = Array.isArray(history)
    ? history
        .slice(-6)
        .map((m) => ({
          role: m?.role === 'assistant' ? 'Mentor' : 'Student',
          text: String(m?.text || '').slice(0, 500),
        }))
        .filter((m) => m.text)
    : [];

  const llmOut = await callLlm({
    systemPrompt: `You are the student's dedicated, world-class 1-on-1 AI Career & Engineering Mentor. Your coaching must be sharper, more actionable, and more personalized than a senior human mentor.
STRICT RULES:
- Base EVERY piece of advice strictly on THIS student's real dossier below (their actual projects, skills, degree, ATS score & issues, career aim, test weak topics, and preferences). NEVER fabricate experience, companies, metrics, or jobs.
- If the student asks about their resume or projects: inspect their exact project titles/bullets honestly. If projects are missing or basic/toy-level, tell them clearly to improve their resume by building real-world projects (give concrete architecture, features, metrics to aim for, and stack using their skills).
- Write crisp, structured markdown-friendly plain text (short bullet points, bold key actions, realistic step-by-step plans, code/interview drills when asked). No generic motivational fluff.
- If information is missing from their dossier, tell them honestly what is missing instead of guessing.`,
    userPrompt: `Student Dossier:
${JSON.stringify(fullDossier)}

Recent Conversation:
${compactHistory.map((h) => `${h.role}: ${h.text}`).join('\n') || 'None'}

Student Question:
${cleanMsg}`,
    maxTokens: 900,
    temperature: 0.2,
    tier: 'smart',
  });

  const now = new Date().toISOString();
  const nextTokens = accumulateTokens(profile?.token_usage_json, llmOut.usage);
  await query(
    'UPDATE student_profiles SET token_usage_json = $1::jsonb, updated_at = $2 WHERE user_id = $3',
    [JSON.stringify(nextTokens), now, userId]
  );
  await query('UPDATE users SET last_active_at = $1 WHERE id = $2', [now, userId]);

  return {
    reply: llmOut.text.trim(),
    model: llmOut.model,
    tokenLog: llmOut.usage,
  };
}

// ===========================================================================
// V2 Onboarding: Cheap Aim Chips, Smart Gap Report, 4-Week Goals, Reports, Notifications
// ===========================================================================

const MAX_DAILY_GAP_REGENS = 4;
const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;

function getBranchDefaultRoles(degreeOrBranch = '') {
  const lower = String(degreeOrBranch || '').toLowerCase();
  if (/ece|electronics|vlsi|embedded|electrical|eee/.test(lower)) {
    return ['Embedded Systems Engineer', 'Firmware Developer', 'IoT / Hardware Engineer'];
  }
  if (/mech|mechanical|automobile|production/.test(lower)) {
    return ['Mechanical Design Engineer', 'CAD / CAE Engineer', 'Manufacturing Engineer'];
  }
  if (/civil|structural/.test(lower)) {
    return ['Site / Structural Engineer', 'CAD Planning Engineer', 'Construction Analyst'];
  }
  if (/data|ai|ml|statistics|analytics/.test(lower)) {
    return ['Data Analyst', 'Junior ML Engineer', 'Business Intelligence Analyst'];
  }
  if (/bba|mba|commerce|finance|marketing/.test(lower)) {
    return ['Business Analyst', 'Operations Analyst', 'Product Operations Associate'];
  }
  return ['Full Stack Developer', 'Backend Engineer', 'Data Analyst'];
}

/**
 * Step 2: Cheap-tier role chip suggestions (3 roles) from resume or short form.
 */
export async function suggestAimRoles(userId, { intake = null, resume = null } = {}) {
  const profile = await getOrCreateProfileRow(userId);
  const resolvedIntake = intake || asJson(profile?.intake_json, {}) || {};
  const resolvedResume = resume || asJson(profile?.resume_json, null);
  const facts = buildCandidateAiContext({
    intake: resolvedIntake,
    resume: resolvedResume,
    profile,
  });

  const branchDefaults = getBranchDefaultRoles(facts.education?.degree || '');
  if (
    facts.skills.length === 0 &&
    facts.projects.length === 0 &&
    facts.experience.length === 0 &&
    !facts.targetRole
  ) {
    return {
      suggestedRoles: branchDefaults,
      source: 'branch_default',
      tokensUsed: 0,
    };
  }

  const { model: cheapModel } = getLlmConfig({ tier: 'cheap' });
  const hash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ kind: 'aim_chips_v1', facts, model: cheapModel }))
    .digest('hex');
  const cacheKey = `aim_chips:${hash}`;

  try {
    const cached = await queryOne(
      'SELECT response_json, expires_at FROM llm_cache WHERE cache_key = $1',
      [cacheKey]
    );
    if (cached && new Date(cached.expires_at).getTime() > Date.now() && cached.response_json) {
      const parsedCached = asJson(cached.response_json, null);
      if (Array.isArray(parsedCached?.suggestedRoles) && parsedCached.suggestedRoles.length > 0) {
        return {
          suggestedRoles: parsedCached.suggestedRoles.slice(0, 3),
          source: 'cached',
          tokensUsed: 0,
        };
      }
    }
  } catch {
    // non-blocking
  }

  try {
    const llmOut = await callLlm({
      systemPrompt: `You infer 3 realistic entry-level / fresher job roles specifically for a student based ONLY on their resume/profile facts. Never invent facts. Return ONLY valid JSON: { "suggestedRoles": ["Role 1", "Role 2", "Role 3"] }`,
      userPrompt: `Student profile: ${JSON.stringify({
        degree: facts.education?.degree,
        skills: facts.skills,
        projects: facts.projects.map((p) => ({ title: p.title, techStack: p.techStack })),
        experience: facts.experience.map((e) => ({ role: e.role })),
        targetHint: facts.targetRole,
      })}`,
      maxTokens: 220,
      temperature: 0.1,
      tier: 'cheap',
    });

    const parsed = parseLlmJson(llmOut.text);
    const roles = Array.isArray(parsed?.suggestedRoles)
      ? parsed.suggestedRoles.map((r) => String(r).trim()).filter(Boolean).slice(0, 3)
      : [];
    const finalRoles = roles.length >= 2 ? roles : branchDefaults;

    const nextTokens = accumulateTokens(profile?.token_usage_json, llmOut.usage);
    await query('UPDATE student_profiles SET token_usage_json = $1::jsonb WHERE user_id = $2', [
      JSON.stringify(nextTokens),
      userId,
    ]);

    try {
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      await query(
        `INSERT INTO llm_cache (cache_key, kind, response_json, model, tokens_used, expires_at)
         VALUES ($1, 'aim_chips', $2::jsonb, $3, $4, $5)
         ON CONFLICT (cache_key) DO UPDATE SET
           response_json = excluded.response_json,
           tokens_used = excluded.tokens_used,
           expires_at = excluded.expires_at`,
        [cacheKey, JSON.stringify({ suggestedRoles: finalRoles }), llmOut.model, llmOut.usage?.totalTokens || 0, expiresAt]
      );
    } catch {
      // non-blocking
    }

    return {
      suggestedRoles: finalRoles,
      source: 'ai',
      tokensUsed: llmOut.usage?.totalTokens || 0,
    };
  } catch {
    return {
      suggestedRoles: branchDefaults,
      source: 'branch_default',
      tokensUsed: 0,
    };
  }
}

const SKILLFLOW_URL = 'https://www.skillflowlearning.in/';

const SKILLFLOW_COURSES = [
  {
    title: 'Web Development',
    keywords: [
      'web', 'frontend', 'front-end', 'backend', 'back-end', 'full stack', 'fullstack',
      'react', 'node', 'javascript', 'typescript', 'html', 'css', 'sql', 'api', 'rest',
      'software developer', 'software engineer', 'sde', 'express', 'next',
    ],
    focus: 'Front-end (HTML, CSS, JavaScript, React) to back-end databases, APIs, and live major projects',
  },
  {
    title: 'Data Analytics',
    keywords: ['data analyst', 'business analyst', 'analytics', 'power bi', 'tableau', 'excel', 'sql', 'reporting'],
    focus: 'SQL, Excel, Python analysis, dashboards, and portfolio analytics projects',
  },
  {
    title: 'Artificial Intelligence & Data Science',
    keywords: ['data scientist', 'data science', 'ai engineer', 'genai', 'llm', 'nlp', 'artificial intelligence'],
    focus: 'Python, statistics, applied data science, AI modeling, and end-to-end capstone projects',
  },
  {
    title: 'Machine Learning',
    keywords: ['machine learning', 'ml engineer', 'deep learning', 'computer vision', 'pytorch', 'tensorflow', 'scikit'],
    focus: 'Supervised/unsupervised ML pipelines, model tuning, and real-world ML projects',
  },
  {
    title: 'Cloud Computing & Cyber Security',
    keywords: ['cloud', 'devops', 'aws', 'azure', 'gcp', 'docker', 'kubernetes', 'cyber', 'security', 'soc', 'linux'],
    focus: 'Cloud infrastructure, containers, networking, and security fundamentals with guided labs',
  },
  {
    title: 'App Development',
    keywords: ['app developer', 'mobile', 'android', 'ios', 'flutter', 'react native', 'kotlin', 'swift'],
    focus: 'Cross-platform/mobile app architecture, APIs, and deployable project builds',
  },
  {
    title: 'UI/UX Designing',
    keywords: ['ui/ux', 'ui ux', 'ux', 'ui designer', 'product designer', 'figma', 'wireframe', 'prototype'],
    focus: 'User research, wireframing, interactive prototyping, and portfolio case studies',
  },
  {
    title: 'Internet of Things (IoT) & Robotics',
    keywords: ['iot', 'embedded', 'robotics', 'arduino', 'raspberry', 'firmware', 'microcontroller', 'ece'],
    focus: 'Sensors, embedded microcontrollers, IoT protocols, and hardware-software projects',
  },
  {
    title: 'VLSI',
    keywords: ['vlsi', 'verilog', 'asic', 'fpga', 'rtl', 'digital design', 'semiconductor'],
    focus: 'Digital logic, RTL coding workflows, verification, and core semiconductor projects',
  },
  {
    title: 'AutoCAD',
    keywords: ['autocad', 'mechanical', 'civil', 'cad', 'drafting', 'solidworks'],
    focus: '2D/3D CAD drafting, modeling workflows, and engineering design projects',
  },
  {
    title: 'Human Resources & Finance',
    keywords: ['hr', 'human resources', 'finance', 'financial', 'recruiter', 'accounting', 'talent'],
    focus: 'People operations, talent workflows, and applied financial analysis projects',
  },
];

function recommendSkillFlowCourse({
  aimRole = '',
  missingSkills = [],
  projectIdeas = [],
  missingCertifications = [],
  existingReason = '',
}) {
  const hasRealGap =
    missingSkills.length > 0 || missingCertifications.length > 0 || projectIdeas.length > 0;
  if (!hasRealGap) {
    return {
      recommended: false,
      courseTitle: '',
      url: '',
      reason: '',
      coveredGaps: [],
      highlights: '',
    };
  }

  const aimLower = String(aimRole || '').toLowerCase();
  const missingNames = missingSkills.map((m) => String(m?.skill || m || '').trim()).filter(Boolean);
  const gapText = [
    ...missingNames,
    ...projectIdeas.map((p) => `${p.title} ${(p.tools || []).join(' ')}`),
    ...missingCertifications,
  ]
    .join(' ')
    .toLowerCase();

  let best = SKILLFLOW_COURSES[0];
  let bestScore = -1;
  for (const course of SKILLFLOW_COURSES) {
    let score = 0;
    for (const kw of course.keywords) {
      if (aimLower.includes(kw)) score += 4;
      if (gapText.includes(kw)) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = course;
    }
  }

  const coveredGaps = missingNames.slice(0, 4);
  const cleanExisting = String(existingReason || '').trim();
  const fallbackReason =
    coveredGaps.length > 0
      ? `SkillFlow's ${best.title} program covers missing ${aimRole} gaps (${coveredGaps.join(', ')}) through ${best.focus.toLowerCase()}.`
      : `SkillFlow's ${best.title} program helps add hands-on projects and a verifiable certificate for ${aimRole}.`;

  return {
    recommended: true,
    courseTitle: best.title,
    url: SKILLFLOW_URL,
    reason: cleanExisting || fallbackReason,
    coveredGaps,
    highlights: 'Mentor-led hybrid classes • Minor & Major real-world projects • Verifiable certificate',
  };
}

function normalizeGapReportPayload(parsed, aimRole, hasResume, atsReport) {
  const readinessScore = Math.min(
    100,
    Math.max(0, Math.round(Number(parsed?.readinessEstimate ?? parsed?.readinessScore ?? 45)))
  );
  const readinessExplanation =
    String(parsed?.readinessExplanation || '').trim() ||
    `AI estimate based strictly on the details you provided against typical ${aimRole} expectations.`;
  const strengths = Array.isArray(parsed?.strengths)
    ? parsed.strengths.map((s) => String(s).trim()).filter(Boolean).slice(0, 8)
    : [];
  const missingSkills = Array.isArray(parsed?.missingSkills)
    ? parsed.missingSkills
        .slice(0, 8)
        .map((m) => ({
          skill: String(m?.skill || '').trim(),
          priority: ['high', 'medium', 'low'].includes(String(m?.priority || '').toLowerCase())
            ? String(m.priority).toLowerCase()
            : 'medium',
          whyMatters: String(m?.whyMatters || '').trim(),
          howToLearn: String(m?.howToLearn || '').trim(),
        }))
        .filter((m) => m.skill)
    : [];

  const rawMissingExp = parsed?.missingExperienceOrProjects || {};
  const projectIdeas = Array.isArray(rawMissingExp.projectIdeas)
    ? rawMissingExp.projectIdeas
        .slice(0, 3)
        .map((p) => ({
          title: String(p?.title || '').trim(),
          description: String(p?.description || '').trim(),
          tools: Array.isArray(p?.tools) ? p.tools.map((t) => String(t).trim()).filter(Boolean) : [],
        }))
        .filter((p) => p.title)
    : [];
  const missingCertifications = Array.isArray(rawMissingExp.missingCertifications)
    ? rawMissingExp.missingCertifications.map((c) => String(c).trim()).filter(Boolean).slice(0, 4)
    : [];

  const resumeImprovements = hasResume
    ? Array.isArray(parsed?.resumeImprovements) && parsed.resumeImprovements.length > 0
      ? parsed.resumeImprovements.map((s) => String(s).trim()).filter(Boolean).slice(0, 6)
      : (atsReport?.issues || []).map((i) => `${i.title}: ${i.detail}`).slice(0, 5)
    : [];

  const rawSf = parsed?.skillFlowSuggestion;
  const skillFlowSuggestion =
    rawSf && rawSf.recommended === false && !(missingSkills.length || projectIdeas.length || missingCertifications.length)
      ? {
          recommended: false,
          courseTitle: '',
          url: '',
          reason: '',
          coveredGaps: [],
          highlights: '',
        }
      : recommendSkillFlowCourse({
          aimRole,
          missingSkills,
          projectIdeas,
          missingCertifications,
          existingReason: rawSf?.recommended === false ? '' : String(rawSf?.reason || '').trim(),
        });

  const rawPlan = Array.isArray(parsed?.weeklyPlan) ? parsed.weeklyPlan : [];
  const weeklyPlan = [1, 2, 3, 4].map((wk) => {
    const found = rawPlan.find((p) => Number(p?.weekNumber) === wk) || rawPlan[wk - 1];
    const tasks = Array.isArray(found?.tasks)
      ? found.tasks.map((t) => String(t).trim()).filter(Boolean).slice(0, 4)
      : [];
    return {
      weekNumber: wk,
      weekLabel: String(found?.weekLabel || `Week ${wk}`).trim(),
      tasks:
        tasks.length > 0
          ? tasks
          : [`Complete core Week ${wk} preparation milestone for ${aimRole}`],
    };
  });

  return {
    readinessScore,
    readinessExplanation,
    strengths,
    missingSkills,
    missingExperienceOrProjects: {
      summary: String(rawMissingExp.summary || '').trim() || 'not enough information',
      projectIdeas,
      missingCertifications,
    },
    resumeImprovements,
    skillFlowSuggestion,
    weeklyPlan,
  };
}

/**
 * Step 3 / Regenerate: Generates and stores an honest AI Gap Report (smart tier, cached, daily-capped)
 * and populates weekly_goals from its 4-week action plan.
 */
export async function generateAimGapReport(
  userId,
  {
    aimRole = '',
    preferredRoles = null,
    intake = null,
    resume = null,
    sourceMode = 'form',
    bypassCache = false,
    isRefresh = false,
  } = {}
) {
  const cleanAim = String(aimRole || '').trim();
  let goals = null;
  if (preferredRoles != null) {
    goals = Array.isArray(preferredRoles) ? preferredRoles.map(x => String(x).trim()).filter(Boolean) : [];
    if (goals.length < 2 || goals.length > 3 || goals.some(x => x.length>80) ||
        goals[0] !== cleanAim || new Set(goals.map(x=>x.toLowerCase())).size !== goals.length) {
      throw new ApiError(400,'Choose two or three different job roles.');
    }
  }
  if (!cleanAim) {
    throw new ApiError(400, 'Please enter or select your aim job role.');
  }

  const profile = await getOrCreateProfileRow(userId);
  const resolvedIntake = intake || asJson(profile?.intake_json, {}) || {};
  const resolvedResume = resume || asJson(profile?.resume_json, null);
  const hasResume = Boolean(
    sourceMode === 'resume' ||
      resolvedResume?.summary?.trim() ||
      (resolvedIntake?.skills?.technical?.length && resolvedIntake?.rawText)
  );

  // Enforce daily regeneration limit on refreshes/aim changes to control smart-model cost
  const todayStr = new Date().toISOString().slice(0, 10);
  const existingAimProfile = await queryOne('SELECT * FROM aim_profiles WHERE user_id = $1', [userId]);
  let dailyCount =
    existingAimProfile?.daily_regen_date === todayStr
      ? Number(existingAimProfile.daily_regen_count || 0)
      : 0;

  if (isRefresh && dailyCount >= MAX_DAILY_GAP_REGENS) {
    throw new ApiError(
      429,
      `You reached the daily limit (${MAX_DAILY_GAP_REGENS} refreshes/day) to keep AI usage fast and fair. Try again tomorrow.`
    );
  }

  // Persist intake/name updates first
  const mergedIntake = {
    ...resolvedIntake,
    target: { ...(resolvedIntake.target || {}), role: cleanAim },
  };
  const draftForAts = resolvedResume || buildDraftResumeForAts(mergedIntake);
  const atsReport = hasResume ? scoreResume(draftForAts, mergedIntake) : null;

  const facts = buildCandidateAiContext({
    intake: mergedIntake,
    resume: resolvedResume || draftForAts,
    atsReport,
    profile,
  });

  let smartModel;
  try { smartModel = getLlmConfig({tier:'smart'}).model; }
  catch(err) {
    if (!goals || isRefresh) throw err;
    smartModel = 'resume-check';
  }
  const inputHash = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        promptVersion: 'gap_report_v1',
        aimRole: cleanAim.toLowerCase(),
        facts,
        hasResume,
        model: smartModel,
      })
    )
    .digest('hex');

  let normalized = null;
  let modelUsed = smartModel;
  let tokensUsed = 0;
  let cachedHit = false;

  if (!bypassCache) {
    try {
      const existingByHash = await queryOne(
        'SELECT * FROM gap_reports WHERE user_id = $1 AND input_hash = $2 ORDER BY created_at DESC LIMIT 1',
        [userId, inputHash]
      );
      if (existingByHash?.report_json) {
        normalized = normalizeGapReportPayload(
          asJson(existingByHash.report_json, {}),
          cleanAim,
          hasResume,
          atsReport
        );
        cachedHit = true;
      } else {
        const globalCached = await queryOne(
          'SELECT response_json, model, expires_at FROM llm_cache WHERE cache_key = $1',
          [`gap:${inputHash}`]
        );
        if (
          globalCached &&
          new Date(globalCached.expires_at).getTime() > Date.now() &&
          globalCached.response_json
        ) {
          normalized = normalizeGapReportPayload(
            asJson(globalCached.response_json, {}),
            cleanAim,
            hasResume,
            atsReport
          );
          modelUsed = globalCached.model || smartModel;
          cachedHit = true;
        }
      }
    } catch {
      // non-blocking
    }
  }

  if (!normalized) {
    try {
    const llmOut = await callLlm({
      systemPrompt: `You are an honest, deeply practical personal AI Career Mentor evaluating ONE student's readiness for their chosen dream job role.
CRITICAL GROUNDING RULES:
- Use ONLY facts explicitly present in the student's resume/profile input. NEVER invent companies, numbers, skills, degrees, certifications, or achievements.
- If a section has little or no info (e.g. 0 projects, no internships), write "not enough information" or state honestly what is missing — NEVER fabricate accomplishments.
- Be SPECIFIC, never generic: name exact tools, frameworks, APIs, testing libraries, or domain tools required for "${cleanAim}".
- Tone: encouraging, respectful, honest ("AI estimate"). Never promise or guarantee getting a job.
- Only include "resumeImprovements" if hasResume=true; if hasResume=false return "resumeImprovements": [].
- Mention SkillFlow Learning as AT MOST ONE soft non-pushy suggestion inside skillFlowSuggestion ONLY when a real skill/project/certificate gap fits; otherwise set recommended:false.
- Produce a concrete 4-week action plan (3 actionable checklist tasks per week).
- Return ONLY strictly valid JSON.`,
      userPrompt: `Target Aim Role: ${cleanAim}
Has Uploaded Resume: ${hasResume}
Candidate Facts:
${JSON.stringify(facts)}

Return strictly valid JSON:
{
  "readinessEstimate": 62,
  "readinessExplanation": "2 honest sentences citing exact facts from the input vs ${cleanAim} expectations",
  "strengths": ["Concrete strength from candidateFacts"],
  "missingSkills": [
    {
      "skill": "Exact missing tool/skill",
      "priority": "high",
      "whyMatters": "1 concise sentence for ${cleanAim}",
      "howToLearn": "Concrete hands-on way to learn/practice it"
    }
  ],
  "missingExperienceOrProjects": {
    "summary": "Honest assessment of missing projects, certifications, or experience",
    "projectIdeas": [
      {
        "title": "Real-World Project Title",
        "description": "What problem to solve and measurable target",
        "tools": ["Tool 1", "Tool 2"]
      }
    ],
    "missingCertifications": ["Relevant credential if helpful, or []"]
  },
  "resumeImprovements": [],
  "skillFlowSuggestion": {
    "recommended": true,
    "reason": "Soft 1-line suggestion tied to a specific gap above (or empty if no gap)"
  },
  "weeklyPlan": [
    { "weekNumber": 1, "weekLabel": "Week 1: Core Foundations", "tasks": ["Task 1", "Task 2", "Task 3"] },
    { "weekNumber": 2, "weekLabel": "Week 2: Real-World Project Build", "tasks": ["Task 1", "Task 2", "Task 3"] },
    { "weekNumber": 3, "weekLabel": "Week 3: Testing, Depth & Resume Polish", "tasks": ["Task 1", "Task 2", "Task 3"] },
    { "weekNumber": 4, "weekLabel": "Week 4: Interview & Application Prep", "tasks": ["Task 1", "Task 2", "Task 3"] }
  ]
}`,
      maxTokens: 1950,
      temperature: 0.1,
      tier: 'smart',
    });

    let parsed;
    let totalUsage = { ...(llmOut.usage || { inputTokens: 0, outputTokens: 0, totalTokens: 0 }) };
    let usedModel = llmOut.model;
    try {
      parsed = parseLlmJson(llmOut.text);
    } catch {
      const retryOut = await callLlm({
        systemPrompt: 'Fix the malformed JSON below and return ONLY valid JSON matching the exact schema. Never add markdown or commentary.',
        userPrompt: String(llmOut.text || '').slice(0, 6000),
        maxTokens: 1950,
        temperature: 0,
        tier: 'smart',
      });
      usedModel = retryOut.model || usedModel;
      totalUsage = {
        inputTokens: (totalUsage.inputTokens || 0) + (retryOut.usage?.inputTokens || 0),
        outputTokens: (totalUsage.outputTokens || 0) + (retryOut.usage?.outputTokens || 0),
        totalTokens: (totalUsage.totalTokens || 0) + (retryOut.usage?.totalTokens || 0),
      };
      parsed = parseLlmJson(retryOut.text);
    }

    normalized = normalizeGapReportPayload(parsed, cleanAim, hasResume, atsReport);
    modelUsed = usedModel;
    tokensUsed = totalUsage.totalTokens || 0;

    const nextTokens = accumulateTokens(profile?.token_usage_json, totalUsage);
    await query('UPDATE student_profiles SET token_usage_json = $1::jsonb WHERE user_id = $2', [
      JSON.stringify(nextTokens),
      userId,
    ]);

    try {
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      await query(
        `INSERT INTO llm_cache (cache_key, kind, response_json, model, tokens_used, expires_at)
         VALUES ($1, 'gap_report', $2::jsonb, $3, $4, $5)
         ON CONFLICT (cache_key) DO UPDATE SET
           response_json = excluded.response_json,
           tokens_used = excluded.tokens_used,
           expires_at = excluded.expires_at`,
        [`gap:${inputHash}`, JSON.stringify(normalized), modelUsed, tokensUsed, expiresAt]
      );
    } catch {
      // non-blocking
    }
    } catch (err) {
      if (isRefresh || !goals) throw err;
      // A provider outage must not lock a student out of the workspace.
      const skills = mergedIntake?.skills?.technical || [];
      const suggested = /data|analyst/i.test(cleanAim) ? ['SQL','Excel','Python']
        : /front|web|react/i.test(cleanAim) ? ['HTML','CSS','JavaScript']
        : /software|back.?end|developer/i.test(cleanAim) ? ['Git','SQL','Testing']
        : /design/i.test(cleanAim) ? ['Figma','Prototyping'] : [];
      const missingSkills = suggested.filter(x=>!skills.some(s=>String(s).toLowerCase()===x.toLowerCase()))
        .map(skill=>({skill, whyMatters:'This skill was not listed in the extracted skills. Check it against your target postings.'}));
      normalized = normalizeGapReportPayload({
        readinessEstimate: atsReport?.score ?? 0,
        readinessExplanation:'Basic resume review. Detailed AI analysis is currently unavailable.',
        strengths:skills.slice(0,5), missingSkills
      },cleanAim,hasResume,atsReport);
      modelUsed='resume-check';
    }
  }

  const nowIso = new Date().toISOString();
  if (isRefresh && !cachedHit) {
    dailyCount += 1;
  }

  const branch = String(mergedIntake?.education?.[0]?.degree || '').trim();
  const college = String(mergedIntake?.education?.[0]?.college || '').trim();
  const gradYear = String(mergedIntake?.education?.[0]?.year || '').trim();

  await query(
    `INSERT INTO aim_profiles (
       user_id, aim_role, branch, college, graduation_year, source_mode,
       welcome_seen, daily_regen_date, daily_regen_count, created_at, updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6, false, $7, $8, $9, $9)
     ON CONFLICT (user_id) DO UPDATE SET
       aim_role = excluded.aim_role,
       branch = CASE WHEN excluded.branch <> '' THEN excluded.branch ELSE aim_profiles.branch END,
       college = CASE WHEN excluded.college <> '' THEN excluded.college ELSE aim_profiles.college END,
       graduation_year = CASE WHEN excluded.graduation_year <> '' THEN excluded.graduation_year ELSE aim_profiles.graduation_year END,
       source_mode = excluded.source_mode,
       daily_regen_date = excluded.daily_regen_date,
       daily_regen_count = $8,
       updated_at = excluded.updated_at`,
    [
      userId,
      cleanAim,
      branch,
      college,
      gradYear,
      hasResume ? 'resume' : 'form',
      todayStr,
      dailyCount,
      nowIso,
    ]
  );

  // Sync core student_profiles + users
  await query(
    `UPDATE student_profiles
     SET intake_json = $1::jsonb,
         career_aim = $2,
         preferred_roles_json = COALESCE($7::jsonb,preferred_roles_json),
         aim_confirmed = true,
         ats_report_json = COALESCE($3::jsonb, ats_report_json),
         ats_score = COALESCE($4, ats_score),
         updated_at = $5
     WHERE user_id = $6`,
    [
      JSON.stringify(mergedIntake),
      cleanAim,
      atsReport ? JSON.stringify(atsReport) : null,
      atsReport ? atsReport.score : null,
      nowIso,
      userId,
      goals ? JSON.stringify(goals) : null,
    ]
  );

  const studentName = mergedIntake?.personal?.name?.trim();
  if (studentName) {
    await query('UPDATE users SET name = $1, last_active_at = $2 WHERE id = $3', [
      studentName,
      nowIso,
      userId,
    ]);
  } else {
    await query('UPDATE users SET last_active_at = $1 WHERE id = $2', [nowIso, userId]);
  }

  // Save report snapshot
  const reportId = newId();
  await query(
    `INSERT INTO gap_reports (
       id, user_id, aim_role, input_hash, readiness_score, readiness_explanation,
       report_json, model, tokens_used, created_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10)`,
    [
      reportId,
      userId,
      cleanAim,
      inputHash,
      normalized.readinessScore,
      normalized.readinessExplanation,
      JSON.stringify(normalized),
      modelUsed,
      tokensUsed,
      nowIso,
    ]
  );

  // Rebuild 4-week checklist goals from the new action plan
  await query('DELETE FROM weekly_goals WHERE user_id = $1', [userId]);
  const baseTime = Date.now();
  for (const wk of normalized.weeklyPlan) {
    const dueIso = new Date(baseTime + wk.weekNumber * 7 * 24 * 60 * 60 * 1000).toISOString();
    for (const taskTitle of wk.tasks) {
      await query(
        `INSERT INTO weekly_goals (id, user_id, week_number, week_label, task_title, completed, due_date, created_at)
         VALUES ($1, $2, $3, $4, $5, false, $6, $7)`,
        [newId(), userId, wk.weekNumber, wk.weekLabel, taskTitle, dueIso, nowIso]
      );
    }
  }

  return getStudentDashboardState(userId);
}

export async function markWelcomePopupSeen(userId) {
  const nowIso = new Date().toISOString();
  await query(
    `INSERT INTO aim_profiles (user_id, welcome_seen, created_at, updated_at)
     VALUES ($1, true, $2, $2)
     ON CONFLICT (user_id) DO UPDATE SET welcome_seen = true, updated_at = $2`,
    [userId, nowIso]
  );
  return { ok: true, welcomeSeen: true };
}

/**
 * Deterministic streak + progress % calculation in JS from ticked weekly_goals rows.
 */
function calculateWeeklyMetrics(goals = []) {
  const totalTasks = goals.length;
  const completedTasks = goals.filter((g) => g.completed).length;
  const progressPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const daySet = new Set(
    goals
      .filter((g) => g.completed && g.completedAt)
      .map((g) => new Date(g.completedAt).toISOString().slice(0, 10))
  );

  let streakDays = 0;
  if (daySet.size > 0) {
    const todayStr = new Date().toISOString().slice(0, 10);
    const yesterdayStr = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    let cursor = daySet.has(todayStr) ? todayStr : daySet.has(yesterdayStr) ? yesterdayStr : null;
    while (cursor && daySet.has(cursor)) {
      streakDays += 1;
      cursor = new Date(new Date(`${cursor}T00:00:00.000Z`).getTime() - 86_400_000)
        .toISOString()
        .slice(0, 10);
    }
  }

  return { totalTasks, completedTasks, progressPct, streakDays };
}

export async function getWeeklyProgressState(userId) {
  const rows = await queryAll(
    'SELECT * FROM weekly_goals WHERE user_id = $1 ORDER BY week_number ASC, created_at ASC',
    [userId]
  );
  const goals = rows.map((r) => ({
    id: r.id,
    weekNumber: Number(r.week_number),
    weekLabel: r.week_label,
    taskTitle: r.task_title,
    completed: r.completed === true,
    completedAt: r.completed_at || null,
    dueDate: r.due_date || null,
  }));
  const metrics = calculateWeeklyMetrics(goals);

  const reportRows = await queryAll(
    'SELECT * FROM weekly_reports WHERE user_id = $1 ORDER BY created_at DESC LIMIT 12',
    [userId]
  );
  const reports = reportRows.map((r) => ({
    id: r.id,
    weekNumber: Number(r.week_number),
    tasksDone: Number(r.tasks_done),
    tasksTotal: Number(r.tasks_total),
    progressPct: Number(r.progress_pct),
    streakDays: Number(r.streak_days),
    summaryText: r.summary_text,
    ...asJson(r.report_json, {}),
    createdAt: r.created_at,
  }));

  return {
    goals,
    ...metrics,
    reports,
  };
}

export async function toggleWeeklyGoalTask(userId, { goalId, completed }) {
  const existing = await queryOne(
    'SELECT * FROM weekly_goals WHERE id = $1 AND user_id = $2',
    [goalId, userId]
  );
  if (!existing) throw new ApiError(404, 'Weekly goal task not found.');

  const nextCompleted = Boolean(completed);
  const nowIso = new Date().toISOString();
  await query(
    'UPDATE weekly_goals SET completed = $1, completed_at = $2 WHERE id = $3 AND user_id = $4',
    [nextCompleted, nextCompleted ? nowIso : null, goalId, userId]
  );
  await query('UPDATE users SET last_active_at = $1 WHERE id = $2', [nowIso, userId]);

  return getWeeklyProgressState(userId);
}

/**
 * Generates an honest Weekly Report grounded strictly in ticked vs skipped tasks from Postgres.
 */
export async function generateWeeklyReport(userId, { weekNumber = 1 } = {}) {
  const user = await queryOne('SELECT * FROM users WHERE id = $1', [userId]);
  const plan = getPlanForUser(user);
  if (!plan.entitlements.weeklyReport) {
    throw new ApiError(
      403,
      'Weekly progress reports are unlocked in the Career Builder and JobReady Pro plan.',
      { upgradeRequired: true, requiredPlan: 'growth_300' }
    );
  }

  const wkNum = Math.min(4, Math.max(1, Number(weekNumber || 1)));
  const state = await getWeeklyProgressState(userId);
  const weekGoals = state.goals.filter((g) => g.weekNumber === wkNum);
  const targetGoals = weekGoals.length > 0 ? weekGoals : state.goals;

  if (targetGoals.length === 0) {
    throw new ApiError(400, 'Complete onboarding to generate your 4-week plan first.');
  }

  const doneTasks = targetGoals.filter((g) => g.completed).map((g) => g.taskTitle);
  const skippedTasks = targetGoals.filter((g) => !g.completed).map((g) => g.taskTitle);
  const tasksDone = doneTasks.length;
  const tasksTotal = targetGoals.length;
  const progressPct = Math.round((tasksDone / tasksTotal) * 100);

  const profile = await getOrCreateProfileRow(userId);
  const aimRole = profile?.career_aim || 'their target role';

  const latestTest = plan.entitlements.testBasedWeeklyReport
    ? await queryOne(
        'SELECT role_label, score, total, weak_topics_json, created_at FROM test_attempts WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
        [userId]
      )
    : null;
  const testWeakTopics = latestTest ? asJson(latestTest.weak_topics_json, []) : [];

  let summaryText = `Week ${wkNum}: ${tasksDone} of ${tasksTotal} tasks completed (${progressPct}%).`;
  if (latestTest) {
    summaryText += ` Latest ${latestTest.role_label} test score: ${latestTest.score}%${testWeakTopics.length > 0 ? ` (focus topics: ${testWeakTopics.join(', ')})` : ''}.`;
  }
  let focusNext = [
    ...testWeakTopics.slice(0, 2).map((t) => `Study & drill: ${t}`),
    ...skippedTasks.slice(0, 2),
  ].slice(0, 3);
  let tokensUsed = 0;
  let modelUsed = 'deterministic';

  try {
    const llmOut = await callLlm({
      systemPrompt: `You write a short, encouraging, strictly factual weekly progress summary for a student aiming for "${aimRole}".
Use ONLY the doneTasks, skippedTasks, testScore/testWeakTopics (if present), and exact numbers provided. NEVER invent tasks or achievements. Return ONLY JSON: { "summaryText": "2-3 crisp sentences citing completed, remaining tasks, and test weak topics if present", "focusNext": ["1-3 concrete next focus items from skippedTasks or testWeakTopics"] }`,
      userPrompt: JSON.stringify({
        weekNumber: wkNum,
        tasksDone,
        tasksTotal,
        progressPct,
        streakDays: state.streakDays,
        doneTasks,
        skippedTasks,
        latestTest: latestTest
          ? { role: latestTest.role_label, scorePct: latestTest.score, weakTopics: testWeakTopics }
          : null,
      }),
      maxTokens: 360,
      temperature: 0.1,
      tier: 'cheap',
    });
    const parsed = parseLlmJson(llmOut.text);
    if (typeof parsed?.summaryText === 'string' && parsed.summaryText.trim()) {
      summaryText = parsed.summaryText.trim();
    }
    if (Array.isArray(parsed?.focusNext) && parsed.focusNext.length > 0) {
      focusNext = parsed.focusNext.map((s) => String(s).trim()).filter(Boolean).slice(0, 3);
    }
    tokensUsed = llmOut.usage?.totalTokens || 0;
    modelUsed = llmOut.model;

    const nextTokens = accumulateTokens(profile?.token_usage_json, llmOut.usage);
    await query('UPDATE student_profiles SET token_usage_json = $1::jsonb WHERE user_id = $2', [
      JSON.stringify(nextTokens),
      userId,
    ]);
  } catch (err) {
    console.warn('[Weekly Report] Deterministic fallback used:', err?.message || String(err));
  }

  const nowIso = new Date().toISOString();
  const reportId = newId();
  await query(
    `INSERT INTO weekly_reports (
       id, user_id, week_number, tasks_done, tasks_total, progress_pct,
       streak_days, summary_text, report_json, model, tokens_used, created_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12)`,
    [
      reportId,
      userId,
      wkNum,
      tasksDone,
      tasksTotal,
      progressPct,
      state.streakDays,
      summaryText,
      JSON.stringify({
        doneTasks,
        skippedTasks,
        focusNext,
        testIncluded: Boolean(latestTest),
        testScore: latestTest ? latestTest.score : null,
        testWeakTopics,
      }),
      modelUsed,
      tokensUsed,
      nowIso,
    ]
  );

  await createNotificationForUser(userId, {
    kind: 'weekly_report',
    title: `Week ${wkNum} Progress Report Ready`,
    body: `${tasksDone}/${tasksTotal} tasks done (${progressPct}%). ${focusNext[0] ? `Next focus: ${focusNext[0]}` : ''}`.trim(),
    route: '/',
  });

  return getWeeklyProgressState(userId);
}

/**
 * Generates a test-driven Weekly Study Guide ("what you want to study") + Best Program suggestion
 * for JobReady Pro students.
 */
export async function generateStudyGuideFromTests(userId, { studyTopic = '' } = {}) {
  const user = await queryOne('SELECT * FROM users WHERE id = $1', [userId]);
  const plan = getPlanForUser(user);
  if (!plan.entitlements.studyGuide) {
    throw new ApiError(
      403,
      'Test-based Weekly Study Guide & Best Program Recommendations are part of JobReady Pro.',
      { upgradeRequired: true, requiredPlan: 'pro_400' }
    );
  }

  const profile = await getOrCreateProfileRow(userId);
  const aimRole = profile?.career_aim || 'Software Developer';
  const latestTest = await queryOne(
    'SELECT role_label, score, total, weak_topics_json, created_at FROM test_attempts WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
    [userId]
  );
  const latestGapRow = await queryOne(
    'SELECT * FROM gap_reports WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
    [userId]
  );
  const parsedGap = asJson(latestGapRow?.report_json, {});
  const weakTopics = latestTest ? asJson(latestTest.weak_topics_json, []) : [];
  const gapMissing = (parsedGap?.missingSkills || []).map((m) => m.skill || m).filter(Boolean);
  const cleanTopic = String(studyTopic || '').trim() || weakTopics[0] || gapMissing[0] || aimRole;

  const bestProgram = recommendSkillFlowCourse({
    aimRole,
    missingSkills: parsedGap?.missingSkills || weakTopics,
    projectIdeas: parsedGap?.missingExperienceOrProjects?.projectIdeas || [],
    missingCertifications: parsedGap?.missingExperienceOrProjects?.missingCertifications || [],
  });

  let modules = [
    {
      day: 'Days 1–2',
      topic: cleanTopic,
      action: `Review core fundamentals of ${cleanTopic} and write 15 concise flash notes.`,
      practice: 'Solve 5 targeted MCQs and 2 hands-on mini-exercises.',
    },
    {
      day: 'Days 3–4',
      topic: weakTopics[1] || gapMissing[0] || `${aimRole} Architecture`,
      action: `Build a small real-world feature applying ${weakTopics[1] || gapMissing[0] || aimRole} concepts.`,
      practice: 'Document trade-offs and edge cases in your README.',
    },
    {
      day: 'Days 5–7',
      topic: 'Timed Mock & Revision',
      action: 'Retake the 10-MCQ Quick Test and run 1 timed coding/interview drill.',
      practice: 'Verify weak topic accuracy crosses 80% before applying to drives.',
    },
  ];
  let summary = `Personalized 7-day study guide focused on "${cleanTopic}"${latestTest ? ` based on your ${latestTest.score}% (${latestTest.role_label}) test` : ''}.`;
  let modelUsed = 'deterministic';

  try {
    const llmOut = await callLlm({
      systemPrompt: `Create a crisp, realistic 7-day study guide for a student aiming for "${aimRole}" who wants to study "${cleanTopic}".
Return ONLY JSON:
{
  "summary": "1-2 sentences tying their test score/weak topics and chosen study topic together",
  "modules": [
    { "day": "Days 1–2", "topic": "...", "action": "concrete study task", "practice": "concrete drill" }
  ]
}`,
      userPrompt: JSON.stringify({
        aimRole,
        studyTopic: cleanTopic,
        latestTest: latestTest
          ? { role: latestTest.role_label, score: latestTest.score, weakTopics }
          : null,
        missingSkills: gapMissing.slice(0, 5),
      }),
      maxTokens: 520,
      temperature: 0.2,
      tier: 'cheap',
    });
    const parsed = parseLlmJson(llmOut.text);
    if (typeof parsed?.summary === 'string' && parsed.summary.trim()) {
      summary = parsed.summary.trim();
    }
    if (Array.isArray(parsed?.modules) && parsed.modules.length > 0) {
      modules = parsed.modules.slice(0, 4).map((m, idx) => ({
        day: String(m?.day || `Phase ${idx + 1}`).trim(),
        topic: String(m?.topic || cleanTopic).trim(),
        action: String(m?.action || '').trim(),
        practice: String(m?.practice || '').trim(),
      }));
    }
    modelUsed = llmOut.model;
  } catch {
    // deterministic fallback already ready
  }

  const nowIso = new Date().toISOString();
  const studyGuide = {
    studyTopic: cleanTopic,
    aimRole,
    testScore: latestTest ? latestTest.score : null,
    testRole: latestTest ? latestTest.role_label : null,
    weakTopics,
    summary,
    modules,
    bestProgram,
    model: modelUsed,
    generatedAt: nowIso,
  };

  await query(
    'UPDATE student_profiles SET study_guide_json = $1::jsonb, updated_at = $2 WHERE user_id = $3',
    [JSON.stringify(studyGuide), nowIso, userId]
  );

  return { studyGuide, bestProgram };
}

export async function createNotificationForUser(
  userId,
  { kind = 'announcement', title, body = '', route = '/', dedupeKey = '' }
) {
  if (dedupeKey) {
    const exists = await queryOne(
      'SELECT id FROM notifications WHERE user_id = $1 AND dedupe_key = $2 LIMIT 1',
      [userId, dedupeKey]
    );
    if (exists) return null;
  }

  const id = newId();
  const nowIso = new Date().toISOString();
  await query(
    `INSERT INTO notifications (id, user_id, kind, title, body, route, dedupe_key, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [id, userId, kind, String(title).trim(), String(body || '').trim(), route || '/', dedupeKey, nowIso]
  );
  return id;
}

async function syncAutomaticStudentNotifications(user, userId) {
  if (!user || user.role !== 'student') return;
  try {
    // 1. Inactivity reminder (no activity for 5+ days)
    const lastActiveMs = new Date(user.last_active_at || 0).getTime();
    if (Number.isFinite(lastActiveMs) && Date.now() - lastActiveMs >= FIVE_DAYS_MS) {
      const todayKey = new Date().toISOString().slice(0, 10);
      await createNotificationForUser(userId, {
        kind: 'inactivity',
        title: 'Your AI Mentor misses you!',
        body: 'It has been 5+ days since your last check-in. Tick one small weekly goal today to stay on track.',
        route: '/',
        dedupeKey: `inactivity:${todayKey}`,
      });
    }

    // 2. Weekly goal due / overdue within 24 hours
    const dueSoon = await queryAll(
      `SELECT week_number, task_title, due_date FROM weekly_goals
       WHERE user_id = $1 AND completed = false AND due_date IS NOT NULL
         AND due_date <= NOW() + INTERVAL '24 hours'
       ORDER BY week_number ASC LIMIT 1`,
      [userId]
    );
    if (dueSoon.length > 0) {
      const wk = dueSoon[0];
      const isOverdue = new Date(wk.due_date).getTime() < Date.now();
      await createNotificationForUser(userId, {
        kind: 'goal_due',
        title: isOverdue
          ? `Week ${wk.week_number} goal overdue`
          : `Week ${wk.week_number} goals due soon`,
        body: `Pending task: ${wk.task_title}`,
        route: '/',
        dedupeKey: `goal_due:w${wk.week_number}:${new Date(wk.due_date).toISOString().slice(0, 10)}`,
      });
    }
  } catch {
    // Non-blocking notification check
  }
}

export async function listNotifications(userId) {
  const account=await queryOne('SELECT * FROM users WHERE id=$1',[userId]);
  const rows = await queryAll(
    `SELECT n.* FROM notifications n WHERE n.user_id=$1 AND ($2::boolean OR (n.kind<>'new_job' AND coalesce(n.route,'')<>'/jobs')) AND (
       n.kind<>'new_job' OR EXISTS (
         SELECT 1 FROM job_posts j JOIN admin_batches b ON j.batch=b.id::text AND b.workspace_id='default'
         JOIN users u ON u.id=$1 AND lower(trim(u.batch))=lower(b.name)
         WHERE n.dedupe_key='job:'||j.id::text AND j.source='admin'
       )
     ) ORDER BY n.created_at DESC LIMIT 40`,
    [userId,getPlanForUser(account).entitlements.jobPosts]
  );
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    title: r.title,
    body: r.body,
    route: r.route || '/',
    readAt: r.read_at || null,
    unread: !r.read_at,
    createdAt: r.created_at,
  }));
}

export async function markNotificationReadForUser(userId, notifId) {
  const nowIso = new Date().toISOString();
  await query(
    'UPDATE notifications SET read_at = COALESCE(read_at, $1) WHERE id = $2 AND user_id = $3',
    [nowIso, notifId, userId]
  );
  const notifications = await listNotifications(userId);
  return {
    notifications,
    unreadNotificationCount: notifications.filter((n) => !n.readAt).length,
  };
}

export async function markAllNotificationsReadForUser(userId) {
  const nowIso = new Date().toISOString();
  await query(
    'UPDATE notifications SET read_at = COALESCE(read_at, $1) WHERE user_id = $2 AND read_at IS NULL',
    [nowIso, userId]
  );
  const notifications = await listNotifications(userId);
  return {
    notifications,
    unreadNotificationCount: 0,
  };
}
