import { newId, query, queryAll, queryOne } from '../db.js';
import { ApiError, callLlm, parseLlmJsonSafely } from '../lib/llm.js';
import { consumeJobApplyQuota } from './subscriptionService.js';

const ADZUNA_TIMEOUT_MS = 15_000;
const SEARCH_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours for real results
const EMPTY_CACHE_TTL_MS = 3 * 60 * 1000; // Max 3 minutes for empty results

const ENTRY_TERMS = ['intern', 'fresher', 'trainee', 'junior', 'graduate'];
const SENIOR_TITLE_OR_EXP_REGEX =
  /\b(senior|sr\.?|lead|principal|staff|manager|director|head of|vp|chief|architect)\b|\b([5-9]|1\d)\+?\s*(years?|yrs?)\b/i;

function normalizeCityForAdzuna(rawLocation = '') {
  const clean = String(rawLocation || '')
    .split(',')[0]
    .replace(/\b(india|karnataka|maharashtra|tamil nadu|telangana|delhi ncr)\b/gi, '')
    .trim();
  if (!clean || clean.toLowerCase() === 'india' || clean.toLowerCase() === 'remote') {
    return '';
  }
  return clean;
}

function getRoleSynonyms(role = '') {
  const lower = String(role || '').toLowerCase();
  if (/software developer|software engineer|sde/.test(lower)) {
    return ['Software Engineer', 'Software Developer', 'Full Stack Developer', 'Developer'];
  }
  if (/full stack|fullstack/.test(lower)) {
    return ['Full Stack Developer', 'Software Developer', 'Web Developer', 'React Developer'];
  }
  if (/frontend|front-end|react/.test(lower)) {
    return ['Frontend Developer', 'React Developer', 'UI Developer', 'Web Developer'];
  }
  if (/backend|back-end|node|java|python/.test(lower)) {
    return ['Backend Developer', 'Software Engineer', 'API Developer', 'Software Developer'];
  }
  if (/data analyst|business analyst/.test(lower)) {
    return ['Data Analyst', 'Business Analyst', 'Junior Data Analyst', 'Analytics Associate'];
  }
  if (/embedded|firmware|ece/.test(lower)) {
    return ['Embedded Engineer', 'Firmware Engineer', 'Electronics Engineer'];
  }
  return [role, 'Software Developer'];
}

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

function formatAdzunaSalary(item) {
  const min = item?.salary_min;
  const max = item?.salary_max;
  if (typeof min === 'number' && typeof max === 'number') {
    const fmt = (n) => `INR ${(n / 100000).toFixed(1)} LPA`;
    return min === max ? fmt(min) : `${fmt(min)} - ${fmt(max)}`;
  }
  if (typeof min === 'number') return `From INR ${(min / 100000).toFixed(1)} LPA`;
  return 'Not disclosed';
}

export function isStudentExperienced(intake = null, resume = null) {
  const exp = resume?.experience || intake?.experience || [];
  if (Array.isArray(exp) && exp.length >= 2) {
    const nonIntern = exp.filter((e) => !/intern|trainee/i.test(String(e?.role || '')));
    if (nonIntern.length >= 2) return true;
  }
  const fullText = JSON.stringify({
    role: intake?.target?.role || '',
    exp,
    summary: resume?.summary || '',
  });
  return /\b([3-9]|1\d)\+?\s*(years?|yrs?)\s*(of)?\s*(experience|exp)?\b/i.test(fullText);
}

export function filterSeniorJobsIfEarlyCareer(jobs = [], experienced = false) {
  if (experienced) return jobs;
  return jobs.filter((job) => {
    const haystack = `${job.title || ''} ${job.description || ''}`;
    return !SENIOR_TITLE_OR_EXP_REGEX.test(haystack);
  });
}

export async function listBatchJobsForStudent(userId) {
  const rows = await queryAll(`SELECT j.* FROM job_posts j
    JOIN admin_batches b ON j.batch=b.id::text AND b.workspace_id='default'
    JOIN users u ON lower(trim(u.batch))=lower(b.name)
    WHERE u.id=$1 AND u.role='student' AND u.active AND j.source='admin'
    ORDER BY j.created_at DESC`, [userId]);
  const apps = await queryAll(
    "SELECT * FROM job_applications WHERE user_id = $1 AND status <> 'demo' AND source NOT IN ('demo','ai_sample') ORDER BY created_at DESC",
    [userId]
  );

  const mapPost = (r) => ({
    id: r.id,
    batch: r.batch,
    title: r.title,
    company: r.company,
    location: r.location,
    salary: r.salary || 'Not disclosed',
    jobType: r.job_type,
    experienceLevel: r.experience_level,
    description: r.description,
    requiredSkills: asJson(r.required_skills_json, []),
    applyUrl: r.apply_url || '',
    source: r.source,
    createdAt: r.created_at,
  });

  const adminPicks = rows.map(mapPost);
  const sampleJob = adminPicks.find((j) => j.source === 'demo') || null;

  return {
    adminPicks,
    sampleJob,
    applications: apps,
  };
}

/**
 * Searches real job listings via Adzuna API (country=in), never fabricating jobs/companies/links.
 * - ADZUNA_APP_ID / ADZUNA_APP_KEY are optional: if missing, logs clearly and falls back to sample job.
 * - Early-career students include entry-level terms in query and filter out senior/5+ yr listings.
 * - Uses ONE cheap cached LLM call (tier: 'cheap') solely to rank real listings & write 1-line match reason.
 */
export async function searchRealJobs(
  userId,
  { role = '', skills = [], location = '' } = {},
  customFetch = null
) {
  const profile = await queryOne('SELECT * FROM student_profiles WHERE user_id = $1', [userId]);
  const intake = asJson(profile?.intake_json, null);
  const resume = asJson(profile?.resume_json, null);
  const batchData = await listBatchJobsForStudent(userId);
  const experienced = isStudentExperienced(intake, resume);

  const preferredRoles = asJson(profile?.preferred_roles_json, []);
  const preferredLocations = asJson(profile?.preferred_locations_json, []);

  const resolvedRole =
    String(role || '').trim() ||
    preferredRoles[0] ||
    profile?.career_aim?.trim() ||
    intake?.target?.role?.trim() ||
    'Software Developer';
  const resolvedSkills =
    Array.isArray(skills) && skills.length > 0
      ? skills.map((s) => String(s).trim()).filter(Boolean)
      : (intake?.skills?.technical || []).slice(0, 8);
  const resolvedLocation =
    String(location || '').trim() ||
    preferredLocations[0] ||
    intake?.personal?.city?.trim() ||
    'India';
  const normalizedCity = normalizeCityForAdzuna(resolvedLocation);

  const appId = (process.env.ADZUNA_APP_ID || '').trim();
  const appKey = (process.env.ADZUNA_APP_KEY || '').trim();
  console.info('[Jobs] Adzuna env presence check:', {
    hasAdzunaAppId: Boolean(appId),
    hasAdzunaAppKey: Boolean(appKey),
    role: resolvedRole,
    rawLocation: resolvedLocation,
    normalizedCity: normalizedCity || '(country-wide)',
  });

  if (!appId || !appKey) {
    console.info(
      '[Jobs] ADZUNA_APP_ID or ADZUNA_APP_KEY not set — returning unconfigured reason.'
    );
    return {
      ok: true,
      configured: false,
      reasonCode: 'not_configured',
      jobs: [],
      sampleJob: batchData.sampleJob,
      statusMessage: "Job search isn't configured on this server yet (ADZUNA_APP_ID / ADZUNA_APP_KEY not set).",
      tokensUsed: 0,
      cached: false,
    };
  }

  const cacheKey = [
    'v2',
    resolvedRole.toLowerCase(),
    resolvedSkills.slice(0, 4).map((s) => s.toLowerCase()).sort().join(','),
    normalizedCity.toLowerCase() || 'india',
    experienced ? 'exp' : 'entry',
  ].join('|');

  const cachedRow = await queryOne('SELECT * FROM job_search_cache WHERE cache_key = $1', [
    cacheKey,
  ]);
  if (cachedRow && new Date(cachedRow.expires_at).getTime() > Date.now()) {
    const cachedJobs = asJson(cachedRow.results_json, []);
    const ageMs = Date.now() - new Date(cachedRow.created_at || 0).getTime();
    // Never serve a stale empty cache beyond EMPTY_CACHE_TTL_MS (3 minutes)
    if (cachedJobs.length > 0 || ageMs <= EMPTY_CACHE_TTL_MS) {
      return {
        ok: true,
        configured: true,
        reasonCode: cachedJobs.length > 0 ? 'ok' : 'no_matches',
        jobs: cachedJobs,
        sampleJob: batchData.sampleJob,
        statusMessage:
          cachedJobs.length > 0
            ? ''
            : 'No matches yet for your role and city. Try a broader role or retry.',
        tokensUsed: 0,
        cached: true,
      };
    }
  }

  const fetcher = customFetch || fetch;
  const synonyms = getRoleSynonyms(resolvedRole);
  const relaxationSteps = [
    {
      name: 'strict_city_entry',
      what: [resolvedRole, ...resolvedSkills.slice(0, 1)].filter(Boolean).join(' '),
      whatOr: experienced ? '' : ENTRY_TERMS.join(' '),
      where: normalizedCity,
    },
    ...(normalizedCity
      ? [
          {
            name: 'city_role_only_entry',
            what: resolvedRole,
            whatOr: experienced ? '' : ENTRY_TERMS.join(' '),
            where: normalizedCity,
          },
          {
            name: 'city_drop_entry_terms',
            what: resolvedRole,
            whatOr: '',
            where: normalizedCity,
          },
          {
            name: 'city_role_synonym',
            what: synonyms.find((s) => s.toLowerCase() !== resolvedRole.toLowerCase()) || synonyms[0],
            whatOr: '',
            where: normalizedCity,
          },
        ]
      : []),
    {
      name: 'country_wide_role',
      what: resolvedRole,
      whatOr: '',
      where: '',
    },
    {
      name: 'country_wide_synonym',
      what: synonyms.find((s) => s.toLowerCase() !== resolvedRole.toLowerCase()) || synonyms[0],
      whatOr: '',
      where: '',
    },
  ];

  let realJobs = [];
  let lastHttpError = false;

  for (const step of relaxationSteps) {
    const params = new URLSearchParams({
      app_id: appId,
      app_key: appKey,
      results_per_page: '12',
      what: step.what,
    });
    if (step.whatOr) params.set('what_or', step.whatOr);
    if (step.where) params.set('where', step.where);

    const adzunaUrl = `https://api.adzuna.com/v1/api/jobs/in/search/1?${params.toString()}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ADZUNA_TIMEOUT_MS);

    try {
      const res = await fetcher(adzunaUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        console.error('[Adzuna] Non-200 response:', {
          step: step.name,
          what: step.what,
          whatOr: step.whatOr || null,
          where: step.where || 'country-wide',
          status: res.status,
          body: errText.slice(0, 300),
        });
        lastHttpError = true;
        break;
      }

      const adzunaData = await res.json();
      const rawResults = Array.isArray(adzunaData?.results) ? adzunaData.results : [];
      const mapped = rawResults
        .filter((item) => item?.title && item?.redirect_url)
        .map((item, idx) => ({
          id: `adzuna-${String(item.id || idx)}`,
          title: String(item.title).replace(/<[^>]+>/g, '').trim(),
          company: String(item.company?.display_name || 'Company listed on Adzuna').trim(),
          location: String(item.location?.display_name || step.where || 'India').trim(),
          salary: formatAdzunaSalary(item),
          jobType: item.contract_time === 'part_time' ? 'Part-time' : 'Full-time',
          description: String(item.description || '').replace(/<[^>]+>/g, '').trim().slice(0, 600),
          applyUrl: String(item.redirect_url),
          createdAt: item.created || new Date().toISOString(),
          source: 'real',
          whyMatches: '',
          missingSkills: [],
          matchScore: null,
        }));

      const filtered = filterSeniorJobsIfEarlyCareer(mapped, experienced);
      console.info('[Adzuna] Search step result:', {
        step: step.name,
        what: step.what,
        whatOr: step.whatOr || null,
        where: step.where || 'country-wide',
        status: res.status,
        rawCount: rawResults.length,
        afterFilterCount: filtered.length,
      });

      if (filtered.length > 0) {
        realJobs = filtered.slice(0, 8);
        break;
      }
      // If Adzuna returned results but ALL were filtered by senior regex on final step, keep non-executive ones
      if (mapped.length > 0 && step.name === relaxationSteps[relaxationSteps.length - 1].name) {
        realJobs = mapped.slice(0, 8);
        break;
      }
    } catch (err) {
      console.error('[Adzuna] Request failed:', {
        step: step.name,
        what: step.what,
        where: step.where || 'country-wide',
        message: err?.message,
        causeCode: err?.cause?.code,
      });
      lastHttpError = true;
      break;
    } finally {
      clearTimeout(timer);
    }
  }

  if (lastHttpError && realJobs.length === 0) {
    return {
      ok: true,
      configured: true,
      reasonCode: 'network_error',
      jobs: [],
      sampleJob: batchData.sampleJob,
      statusMessage: 'Could not reach live job feed right now. Click Retry in a moment.',
      tokensUsed: 0,
      cached: false,
    };
  }

  if (realJobs.length === 0) {
    const shortExpiry = new Date(Date.now() + EMPTY_CACHE_TTL_MS).toISOString();
    await query(
      `INSERT INTO job_search_cache (cache_key, results_json, tokens_used, expires_at, created_at)
       VALUES ($1, '[]'::jsonb, 0, $2, $3)
       ON CONFLICT (cache_key) DO UPDATE SET
         results_json = '[]'::jsonb,
         tokens_used = 0,
         expires_at = excluded.expires_at,
         created_at = excluded.created_at`,
      [cacheKey, shortExpiry, new Date().toISOString()]
    );
    return {
      ok: true,
      configured: true,
      reasonCode: 'no_matches',
      jobs: [],
      sampleJob: batchData.sampleJob,
      statusMessage: 'No matches yet for this role and city. Try a broader role or click Retry.',
      tokensUsed: 0,
      cached: false,
    };
  }

  let tokensUsed = 0;
  try {
    const candidateBrief = {
      targetRole: resolvedRole,
      preferredRoles: preferredRoles.slice(0, 2),
      preferredLocations: preferredLocations.slice(0, 2),
      degree: intake?.education?.[0]?.degree || resume?.education?.[0]?.degree || '',
      skills: resolvedSkills,
      projects: (resume?.projects || intake?.projects || [])
        .filter((p) => p?.title)
        .slice(0, 3)
        .map((p) => ({ title: p.title, techStack: p.techStack || '' })),
      experience: (resume?.experience || intake?.experience || [])
        .filter((e) => e?.role || e?.company)
        .slice(0, 2)
        .map((e) => ({ role: e.role || '', company: e.company || '' })),
    };

    const compactJobs = realJobs.map((j) => ({
      id: j.id,
      title: j.title,
      company: j.company,
      location: j.location,
      snippet: j.description.slice(0, 300),
    }));

    const llmOut = await callLlm({
      systemPrompt: `You rank real job listings against ONE specific candidate's background.
STRICT RULES:
- NEVER invent new jobs, companies, salaries, requirements, or URLs.
- Write a candidate-specific 1-line "whyMatches" citing WHICH actual skill, project, degree, or preferred location of THIS candidate fits the job.
- Only list "missingSkills" explicitly mentioned in the job snippet that the candidate lacks.
- If a job snippet lacks skill details, write "Matches role/location; snippet lacks detailed skill requirements" (do NOT guess missing skills).
- Return ONLY strictly valid JSON.`,
      userPrompt: `Candidate Profile:
${JSON.stringify(candidateBrief)}

Real jobs from Adzuna:
${JSON.stringify(compactJobs)}

Return JSON:
{
  "rankings": [
    { "id": "...", "matchScore": 82, "whyMatches": "Matches your <Project/Skill> in <Location>.", "missingSkills": ["Docker"] }
  ]
}`,
      maxTokens: 700,
      temperature: 0.1,
      tier: 'cheap',
    });

    tokensUsed = llmOut.usage?.totalTokens || 0;
    const parsed = parseLlmJson(llmOut.text);
    const rankMap = new Map(
      (Array.isArray(parsed?.rankings) ? parsed.rankings : []).map((r) => [String(r.id), r])
    );

    for (const job of realJobs) {
      const rank = rankMap.get(job.id);
      if (rank) {
        job.matchScore =
          typeof rank.matchScore === 'number'
            ? Math.min(100, Math.max(0, Math.round(rank.matchScore)))
            : null;
        job.whyMatches = String(rank.whyMatches || '').trim();
        job.missingSkills = Array.isArray(rank.missingSkills)
          ? rank.missingSkills.map(String).slice(0, 5)
          : [];
      }
    }

    realJobs.sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0));

    if (profile) {
      const prevTokens = asJson(profile.token_usage_json, {
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
      });
      const updated = {
        inputTokens: (prevTokens.inputTokens || 0) + (llmOut.usage?.inputTokens || 0),
        outputTokens: (prevTokens.outputTokens || 0) + (llmOut.usage?.outputTokens || 0),
        totalTokens: (prevTokens.totalTokens || 0) + tokensUsed,
      };
      await query('UPDATE student_profiles SET token_usage_json = $1::jsonb WHERE user_id = $2', [
        JSON.stringify(updated),
        userId,
      ]);
    }
  } catch (err) {
    console.warn('[Jobs] LLM ranking skipped:', err?.message || String(err));
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + SEARCH_CACHE_TTL_MS).toISOString();
  await query(
    `INSERT INTO job_search_cache (cache_key, results_json, tokens_used, expires_at, created_at)
     VALUES ($1, $2::jsonb, $3, $4, $5)
     ON CONFLICT (cache_key) DO UPDATE SET
       results_json = excluded.results_json,
       tokens_used = excluded.tokens_used,
       expires_at = excluded.expires_at`,
    [cacheKey, JSON.stringify(realJobs), tokensUsed, expiresAt, now.toISOString()]
  );

  return {
    ok: true,
    configured: true,
    jobs: realJobs,
    sampleJob: batchData.sampleJob,
    statusMessage: '',
    tokensUsed,
    cached: false,
  };
}

export async function applyToJobForStudent(
  userId,
  { jobId, jobTitle, company, location = '', applyUrl = '', source = 'real', status = 'applied', note = '' }
) {
  if (source==='demo'||source==='ai_sample'||status==='demo') throw new ApiError(400,'Select a current job opening.');
  if (!jobId || !jobTitle || !company) {
    throw new ApiError(400, 'jobId, jobTitle, and company are required.');
  }

  const posting = await queryOne('SELECT * FROM job_posts WHERE id::text=$1',[String(jobId)]);
  if (posting || source==='admin') {
    const allowed = await queryOne(`SELECT 1 FROM users u JOIN admin_batches b ON lower(trim(u.batch))=lower(b.name)
      WHERE u.id=$1 AND u.role='student' AND u.active AND b.workspace_id='default' AND b.id::text=$2`,[userId,posting?.batch || '']);
    if (!allowed || posting?.source!=='admin') throw new ApiError(403,'This position is not open for your batch.');
    ({ title:jobTitle,company,location,apply_url:applyUrl,source } = posting);
    status='applied';
  }
  const appStatus = status === 'demo' || source === 'demo' ? 'demo' : 'applied';
  const existingApp = await queryOne(
    'SELECT id FROM job_applications WHERE user_id = $1 AND job_id = $2',
    [userId, String(jobId)]
  );
  if (appStatus !== 'demo' && !existingApp) {
    const user = await queryOne('SELECT * FROM users WHERE id = $1', [userId]);
    if (user) {
      await consumeJobApplyQuota(user);
    }
  }

  const now = new Date().toISOString();
  const id = newId();

  await query(
    `INSERT INTO job_applications (id, user_id, job_id, job_title, company, location, apply_url, source, status, note, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     ON CONFLICT (user_id, job_id) DO UPDATE SET
       status = excluded.status,
       note = excluded.note,
       created_at = excluded.created_at`,
    [
      id,
      userId,
      String(jobId),
      String(jobTitle),
      String(company),
      String(location || ''),
      String(applyUrl || ''),
      String(source || 'real'),
      appStatus,
      String(note || ''),
      now,
    ]
  );

  await query('UPDATE users SET last_active_at = $1 WHERE id = $2', [now, userId]);

  return queryOne(
    'SELECT * FROM job_applications WHERE user_id = $1 AND job_id = $2',
    [userId, String(jobId)]
  );
}
