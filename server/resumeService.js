import crypto from 'node:crypto';
import { scoreResume } from './atsScorer.js';
import {
  extractTextFromPdfBuffer,
  MAX_FALLBACK_PAGES,
  MAX_PDF_BYTES,
} from './pdfExtractor.js';
import { ApiError, callLlm, emptyUsage, getLlmConfig, recordLlmUsageLog } from './lib/llm.js';
import { query, queryOne } from './db.js';

export { ApiError };

const SYSTEM_PROMPT = `You are a senior MNC technical resume writer and ATS specialist.
CRITICAL REWRITE & GROUNDING RULES:
- Use ONLY facts explicitly present in the candidate's input. NEVER invent companies, degrees, skills, tools, achievements, dates, or numbers/metrics.
- DO NOT copy-paste raw input sentences verbatim: REWRITE the Summary and EVERY project/experience bullet with strong action verbs (Engineered, Built, Architected, Automated, Implemented, Optimized), clear impact framing, and role-relevant keywords while fixing all spelling and grammar mistakes.
- SKILLS GROUPING: Group skills cleanly into standard categories ("Languages", "Frameworks", "Tools", "Concepts"), keeping ONLY skills relevant to the target role (max ~18 skills total), deduplicated, with crisp standard casing (e.g., "JavaScript", "React", "Node.js", "PostgreSQL", "Docker"). Never dump an ungrouped comma list.
- Standard section headings only (Summary, Education, Skills, Projects, Experience, Certifications). Fit cleanly on 1 A4 page.
- Include "changesSummary": 3-5 short bullet points explaining exactly what sections/bullets were improved vs the candidate's draft.

Return ONLY valid JSON matching this exact schema (no markdown fences, no commentary):
{
  "sectionOrder": ["Summary", "Education", "Skills", "Projects", "Experience", "Certifications"],
  "summary": "2-3 sentence professionally rewritten summary",
  "skillsGrouped": [
    { "category": "Languages", "items": ["..."] },
    { "category": "Frameworks", "items": ["..."] },
    { "category": "Tools", "items": ["..."] },
    { "category": "Concepts", "items": ["..."] }
  ],
  "education": [{ "degree": "...", "college": "...", "year": "...", "cgpa": "..." }],
  "projects": [{ "title": "...", "techStack": "...", "link": "...", "bullets": ["..."] }],
  "experience": [{ "company": "...", "role": "...", "duration": "...", "bullets": ["..."] }],
  "certifications": ["..."],
  "achievements": ["..."],
  "extracurricular": ["..."],
  "changesSummary": ["Rewrote Summary with ...", "Grouped skills into Languages/Frameworks/Tools/Concepts"]
}`;

const RATE_LIMIT_WINDOW_MS = Number(process.env.RESUME_RATE_LIMIT_MS ?? 10_000);
const FIX_RATE_LIMIT_MS = 2_500;
const lastRequestByUser = new Map();
const lastFixByUser = new Map();

/**
 * Enforces max 1 request per 10 seconds per user.
 */
export function checkRateLimit(userKey) {
  const now = Date.now();
  const prev = lastRequestByUser.get(userKey) || 0;
  const elapsed = now - prev;
  if (RATE_LIMIT_WINDOW_MS > 0 && elapsed < RATE_LIMIT_WINDOW_MS) {
    const retryAfterSec = Math.ceil((RATE_LIMIT_WINDOW_MS - elapsed) / 1000);
    throw new ApiError(
      429,
      `Please wait ${retryAfterSec}s before generating another resume (rate limit: 1 request / 10 sec).`,
      { retryAfterSec }
    );
  }
  lastRequestByUser.set(userKey, now);
}

/**
 * Strips markdown fences and parses JSON safely.
 */
function parseJsonSafely(rawText) {
  let cleaned = String(rawText || '').trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Malformed JSON');
  }
}

const VALID_HEADINGS = new Set([
  'Summary',
  'Education',
  'Skills',
  'Projects',
  'Experience',
  'Certifications',
]);

/**
 * Normalizes and validates parsed JSON against the strict resume contract.
 */
function validateAndNormalizeResume(parsed, intake) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Response is not a JSON object.');
  }

  if (typeof parsed.summary !== 'string' || parsed.summary.trim().length < 15) {
    throw new Error('Missing or invalid summary field.');
  }

  if (!Array.isArray(parsed.skillsGrouped)) {
    throw new Error('Missing skillsGrouped array.');
  }

  const projects = Array.isArray(parsed.projects)
    ? parsed.projects.map((p) => ({
        title: String(p?.title || '').trim(),
        techStack: String(p?.techStack || '').trim(),
        link: String(p?.link || '').trim(),
        bullets: Array.isArray(p?.bullets)
          ? p.bullets.map((b) => String(b).trim()).filter(Boolean).slice(0, 4)
          : [],
      })).filter((p) => p.title)
    : [];

  const experience = Array.isArray(parsed.experience)
    ? parsed.experience.map((ex) => ({
        company: String(ex?.company || '').trim(),
        role: String(ex?.role || '').trim(),
        duration: String(ex?.duration || '').trim(),
        bullets: Array.isArray(ex?.bullets)
          ? ex.bullets.map((b) => String(b).trim()).filter(Boolean).slice(0, 4)
          : [],
      })).filter((ex) => ex.company || ex.role)
    : [];

  const education = Array.isArray(parsed.education) && parsed.education.length > 0
    ? parsed.education.map((ed) => ({
        degree: String(ed?.degree || '').trim(),
        college: String(ed?.college || '').trim(),
        year: String(ed?.year || '').trim(),
        cgpa: String(ed?.cgpa || '').trim(),
      })).filter((ed) => ed.degree || ed.college)
    : (intake.education || []);

  const skillsGrouped = parsed.skillsGrouped
    .map((g) => ({
      category: String(g?.category || 'Skills').trim(),
      items: Array.isArray(g?.items)
        ? g.items.map((i) => String(i).trim()).filter(Boolean)
        : [],
    }))
    .filter((g) => g.items.length > 0);

  if (skillsGrouped.length === 0) {
    throw new Error('skillsGrouped must contain at least one skill.');
  }

  const certifications = Array.isArray(parsed.certifications)
    ? parsed.certifications.map((c) => String(c).trim()).filter(Boolean)
    : [];

  const achievements = Array.isArray(parsed.achievements)
    ? parsed.achievements.map((a) => String(a).trim()).filter(Boolean)
    : [];

  const extracurricular = Array.isArray(parsed.extracurricular)
    ? parsed.extracurricular.map((e) => String(e).trim()).filter(Boolean)
    : [];

  const changesSummary = Array.isArray(parsed.changesSummary)
    ? parsed.changesSummary.map((c) => String(c).trim()).filter(Boolean).slice(0, 6)
    : [];

  // Enforce standard headings only
  const rawOrder = Array.isArray(parsed.sectionOrder) ? parsed.sectionOrder : [];
  const filteredOrder = rawOrder
    .map((h) => String(h).trim())
    .filter((h) => VALID_HEADINGS.has(h));

  const defaultOrder = ['Summary', 'Education', 'Skills', 'Projects', 'Experience', 'Certifications'];
  const finalOrder = filteredOrder.length >= 3 ? filteredOrder : defaultOrder;

  return {
    sectionOrder: finalOrder.filter((sec) => {
      if (sec === 'Experience' && experience.length === 0) return false;
      if (sec === 'Projects' && projects.length === 0) return false;
      if (sec === 'Certifications' && certifications.length === 0 && achievements.length === 0 && extracurricular.length === 0) return false;
      return true;
    }),
    summary: parsed.summary.trim(),
    skillsGrouped: skillsGrouped.map((g) => ({
      category: g.category,
      items: g.items.slice(0, 8),
    })),
    education,
    projects,
    experience,
    certifications,
    achievements,
    extracurricular,
    changesSummary,
  };
}

/**
 * Calls LLM and parses + validates JSON, retrying once if JSON parsing/validation fails.
 */
async function generateStrictJson({ userPrompt, intake, maxTokens = 1100, temperature = 0.1, tier = 'smart' }) {
  const first = await callLlm({
    systemPrompt: SYSTEM_PROMPT,
    userPrompt,
    maxTokens,
    temperature,
    tier,
  });

  try {
    const parsed = parseJsonSafely(first.text);
    return {
      resume: validateAndNormalizeResume(parsed, intake),
      model: first.model,
      usage: first.usage,
    };
  } catch (parseErr) {
    // Automatic retry on malformed JSON or schema mismatch
    const retryPrompt = `The previous output had a JSON/schema issue (${parseErr.message}).
Fix it and return ONLY strictly valid JSON matching the required schema for this candidate:
${first.text.slice(0, 1800)}`;

    const second = await callLlm({
      systemPrompt: SYSTEM_PROMPT,
      userPrompt: retryPrompt,
      maxTokens: 950,
      temperature: 0.05,
      tier,
    });

    const combinedUsage = {
      inputTokens: (first.usage?.inputTokens || 0) + (second.usage?.inputTokens || 0),
      outputTokens: (first.usage?.outputTokens || 0) + (second.usage?.outputTokens || 0),
      totalTokens: (first.usage?.totalTokens || 0) + (second.usage?.totalTokens || 0),
    };

    try {
      const parsedRetry = parseJsonSafely(second.text);
      return {
        resume: validateAndNormalizeResume(parsedRetry, intake),
        model: second.model,
        usage: combinedUsage,
      };
    } catch (retryErr) {
      throw new ApiError(
        502,
        `AI returned invalid JSON twice (${retryErr.message}). Please try again.`
      );
    }
  }
}

/**
 * Compacts the intake object to minimize input tokens while keeping all facts intact.
 */
function buildCompactIntakePayload(intake) {
  return {
    targetRole: intake.target.role,
    jobDescription: (intake.target.jobDescription || '').slice(0, 1400),
    education: intake.education.map((e) => ({
      degree: e.degree,
      college: e.college,
      year: e.year,
      cgpa: e.cgpa,
    })),
    skills: {
      technical: intake.skills.technical,
      soft: intake.skills.soft,
    },
    projects: intake.projects.map((p) => ({
      title: p.title,
      techStack: p.techStack,
      description: p.description,
      link: p.link,
    })),
    experience: (intake.experience || []).map((ex) => ({
      company: ex.company,
      role: ex.role,
      duration: ex.duration,
      description: ex.description,
    })),
    extras: intake.extras,
  };
}

/**
 * Rejects obvious gibberish, keyboard-smash, or too-short inputs before spending LLM tokens.
 */
function looksLikeGibberish(raw = '', { minLength = 2, requireMultipleChars = false } = {}) {
  const clean = String(raw || '').trim();
  if (clean.length < minLength) return true;
  if (requireMultipleChars && clean.length < 10) return true;
  if (/^(.)\1{3,}$/i.test(clean)) return true; // e.g. "aaaaa"
  if (/^(?:as+|df+|qw+|zx+|hj+|kl+|dj+){2,}$/i.test(clean.replace(/\s+/g, ''))) return true;
  const words = clean.split(/\s+/).filter(Boolean);
  for (const w of words) {
    const alpha = w.replace(/[^a-zA-Z]/g, '');
    if (alpha.length >= 5 && !/[aeiouyAEIOUY]/.test(alpha)) {
      return true; // e.g. "djdjd" or "bcdfg"
    }
    if (/(.{2,3})\1{2,}/i.test(alpha)) {
      return true; // repeated bigram gibberish like "djdjd"
    }
  }
  return false;
}

/**
 * Validates required intake fields & rejects junk/gibberish before calling LLM.
 */
export function validateIntakePayload(intake) {
  if (!intake || typeof intake !== 'object') {
    throw new ApiError(400, 'Request body must contain intake form data.');
  }
  const name = intake?.personal?.name?.trim();
  const email = intake?.personal?.email?.trim();
  const phone = intake?.personal?.phone?.trim();
  const city = intake?.personal?.city?.trim();
  const role = intake?.target?.role?.trim();
  if (!name || looksLikeGibberish(name, { minLength: 2 })) {
    throw new ApiError(400, 'Please enter your real full name before generating.');
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiError(400, 'Please enter a valid email address.');
  }
  if (!phone || phone.replace(/\D/g, '').length < 7) {
    throw new ApiError(400, 'Please enter a valid phone number.');
  }
  if (!city || looksLikeGibberish(city, { minLength: 2 })) {
    throw new ApiError(400, 'Please enter a valid city name.');
  }
  if (!role || looksLikeGibberish(role, { minLength: 3 })) {
    throw new ApiError(400, 'Please enter a clear Target Role (e.g. Backend Developer, Data Analyst).');
  }

  const validEdu = (intake.education || []).find(
    (e) =>
      e.degree?.trim() &&
      e.college?.trim() &&
      e.year?.trim() &&
      !looksLikeGibberish(e.degree, { minLength: 2 }) &&
      !looksLikeGibberish(e.college, { minLength: 2 })
  );
  if (!validEdu) {
    throw new ApiError(400, 'Please fill a valid Degree, College, and Year in Education.');
  }

  const techSkills = (intake.skills?.technical || []).filter((s) => !looksLikeGibberish(s, { minLength: 2 }));
  if (techSkills.length === 0) {
    throw new ApiError(400, 'Please add valid technical skills (e.g. React, Python, SQL).');
  }

  // Projects are optional, EXCEPT if the student started filling a project, reject gibberish/too-short notes
  const nonEmptyProjects = (intake.projects || []).filter(
    (p) => p?.title?.trim() || p?.techStack?.trim() || p?.description?.trim()
  );
  for (let i = 0; i < nonEmptyProjects.length; i++) {
    const p = nonEmptyProjects[i];
    if (!p.title?.trim() || looksLikeGibberish(p.title, { minLength: 3 })) {
      throw new ApiError(
        400,
        `Project ${i + 1} title "${p.title || ''}" looks too short or unclear. Give it a real title or remove the empty project.`
      );
    }
    if (!p.description?.trim() || looksLikeGibberish(p.description, { minLength: 10, requireMultipleChars: true })) {
      throw new ApiError(
        400,
        `Project "${p.title}" description is too short or unclear. Explain what you built in at least 1 clear sentence.`
      );
    }
  }
}

/**
 * Full pipeline: generate -> score -> improve -> final
 */
export async function generateAndOptimizeResume(intake, userKey, { bypassCache = false } = {}) {
  validateIntakePayload(intake);
  checkRateLimit(userKey);

  const compactInput = buildCompactIntakePayload(intake);
  const { model: smartModel } = getLlmConfig({ tier: 'smart' });
  const contentHash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ compactInput, model: smartModel }))
    .digest('hex');
  const cacheKey = `resume_gen:${contentHash}`;

  if (!bypassCache) {
    try {
      const cached = await queryOne(
        'SELECT response_json, model, expires_at FROM llm_cache WHERE cache_key = $1',
        [cacheKey]
      );
      if (cached && new Date(cached.expires_at).getTime() > Date.now() && cached.response_json) {
        const cachedData =
          typeof cached.response_json === 'string'
            ? JSON.parse(cached.response_json)
            : cached.response_json;
        await recordLlmUsageLog({
          route: '/api/resume/generate',
          model: cached.model || smartModel,
          tier: 'smart',
          cached: true,
          success: true,
        });
        return {
          ...cachedData,
          meta: {
            ...(cachedData.meta || {}),
            cached: true,
            tokenLog: { generateTokens: 0, inputTokens: 0, outputTokens: 0 },
          },
        };
      }
    } catch {
      // Cache lookup is non-blocking if DB pool isn't active in isolated unit test
    }
  }

  // Pass 1: Initial tailored generation (low temperature for reproducible ATS scores)
  const pass1Prompt = `Tailor a 1-page ATS resume strictly from this candidate profile. NEVER invent companies, tools, numbers, or achievements. If a detail is missing, do not guess:\n${JSON.stringify(compactInput)}`;
  const { resume: draft1, model, usage: usage1 } = await generateStrictJson({
    userPrompt: pass1Prompt,
    intake,
    maxTokens: 1350,
    temperature: 0.1,
    tier: 'smart',
  });

  const report1 = scoreResume(draft1, intake);

  // Pass 2: One improvement pass based on ATS feedback (generate -> score -> improve -> final)
  const improvePrompt = `Improve this resume JSON using the ATS feedback below.
Strict rules:
- DO NOT invent companies, degrees, skills, tools, or metrics not present in the original student input.
- Make the summary paragraph crisp and honest (2-3 sentences).
- Ensure every project bullet clearly explains what was built using ONLY the given tech stack and facts, starting with strong action verbs (Engineered, Built, Architected, Optimized, Implemented, Designed).
- Align summary and existing skills/project phrasing with missing keywords ONLY if truthfully supported by the student's profile.
- Keep bullets concise (14-26 words) so the resume stays 1 page.

Original student facts:
${JSON.stringify({
    targetRole: compactInput.targetRole,
    skills: compactInput.skills,
    projects: compactInput.projects,
    experience: compactInput.experience,
  })}

ATS Feedback (Score ${report1.score}/100):
- Missing keywords: ${report1.missingKeywords.join(', ') || 'None'}
- Tips: ${report1.tips.join(' | ')}

Current draft JSON to improve:
${JSON.stringify(draft1)}`;

  let finalResume = draft1;
  let finalReport = report1;
  let improved = false;
  let totalUsage = { ...(usage1 || { inputTokens: 0, outputTokens: 0, totalTokens: 0 }) };

  try {
    const { resume: draft2, usage: usage2 } = await generateStrictJson({
      userPrompt: improvePrompt,
      intake,
      maxTokens: 1350,
      temperature: 0.1,
      tier: 'smart',
    });

    if (usage2) {
      totalUsage = {
        inputTokens: totalUsage.inputTokens + usage2.inputTokens,
        outputTokens: totalUsage.outputTokens + usage2.outputTokens,
        totalTokens: totalUsage.totalTokens + usage2.totalTokens,
      };
    }

    const report2 = scoreResume(draft2, intake);
    if (report2.score >= report1.score) {
      finalResume = draft2;
      finalReport = report2;
      improved = report2.score > report1.score;
    }
  } catch {
    // Graceful fallback: if improvement pass fails, return valid Pass 1 resume
    finalResume = draft1;
    finalReport = report1;
  }

  const output = {
    resume: finalResume,
    changesSummary:
      finalResume.changesSummary?.length > 0
        ? finalResume.changesSummary
        : [
            'Rewrote professional summary with target-role keywords and clear degree/project positioning.',
            'Categorized skills cleanly into structured groups and standardized casing.',
            ...(finalResume.projects?.length > 0
              ? ['Upgraded project descriptions into action-verb bullets aligned with ATS checks.']
              : []),
          ],
    atsReport: {
      ...finalReport,
      initialScore: report1.score,
      improved,
    },
    meta: {
      model,
      cached: false,
      pass1Score: report1.score,
      finalScore: finalReport.score,
      tokenLog: {
        generateTokens: totalUsage.totalTokens,
        inputTokens: totalUsage.inputTokens,
        outputTokens: totalUsage.outputTokens,
      },
    },
  };

  try {
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    await query(
      `INSERT INTO llm_cache (cache_key, kind, response_json, model, tokens_used, expires_at)
       VALUES ($1, 'resume_generate', $2::jsonb, $3, $4, $5)
       ON CONFLICT (cache_key) DO UPDATE SET
         response_json = excluded.response_json,
         tokens_used = excluded.tokens_used,
         expires_at = excluded.expires_at`,
      [cacheKey, JSON.stringify(output), model, totalUsage.totalTokens, expiresAt]
    );
  } catch {
    // non-blocking cache write
  }

  return output;
}

// ---------------------------------------------------------------------------
// Feature A: PDF Resume Import -> Extract into IntakeFormData (no fabrication)
// ---------------------------------------------------------------------------

const IMPORT_SYSTEM_PROMPT = `You are a strict resume parser. Extract ONLY facts explicitly present in the provided resume text into our JSON schema.
CRITICAL RULES:
- DO NOT invent, infer, or guess any missing field. If a field is not explicitly present in the text, leave it as "" or [].
- Never fabricate companies, degrees, CGPA, dates, links, tools, skills, achievements, or numbers.
- Keep project/experience descriptions faithful to the text (2-3 concise lines).

Return ONLY valid JSON matching this exact schema:
{
  "personal": {
    "name": "",
    "email": "",
    "phone": "",
    "city": "",
    "linkedin": "",
    "github": "",
    "portfolio": ""
  },
  "target": {
    "role": "",
    "jobDescription": ""
  },
  "education": [
    { "degree": "", "college": "", "year": "", "cgpa": "" }
  ],
  "skills": {
    "technical": [],
    "soft": []
  },
  "projects": [
    { "title": "", "techStack": "", "description": "", "link": "" }
  ],
  "experience": [
    { "company": "", "role": "", "duration": "", "description": "" }
  ],
  "extras": {
    "certifications": [],
    "achievements": [],
    "extracurricular": []
  }
}`;

function cleanExtractedUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  // Reject bare link label words like "LinkedIn", "GitHub", "Portfolio"
  if (/^(linkedin|github|portfolio|website|link|url|profile)$/i.test(val)) {
    return '';
  }
  if (/^https?:\/\//i.test(val)) return val;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(val)) {
    return `https://${val}`;
  }
  return '';
}

function normalizeImportedIntake(parsed, extractedLinks = []) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Parsed import is not a JSON object.');
  }

  const p = parsed.personal || {};
  const t = parsed.target || {};
  const sk = parsed.skills || {};
  const ex = parsed.extras || {};

  const httpLinks = (Array.isArray(extractedLinks) ? extractedLinks : []).filter((u) =>
    /^https?:\/\//i.test(String(u || ''))
  );
  const mailtoEmail =
    (Array.isArray(extractedLinks) ? extractedLinks : [])
      .find((u) => /^mailto:/i.test(String(u || '')))
      ?.replace(/^mailto:/i, '')
      .trim() || '';

  const linkedinFromAnnot = httpLinks.find((u) => /linkedin\.com\//i.test(u)) || '';
  const githubFromAnnot = httpLinks.find((u) => /github\.com\//i.test(u)) || '';

  const personal = {
    name: String(p.name || '').trim(),
    email: String(p.email || mailtoEmail || '').trim(),
    phone: String(p.phone || '').trim(),
    city: String(p.city || '').trim(),
    linkedin: cleanExtractedUrl(p.linkedin) || linkedinFromAnnot,
    github: cleanExtractedUrl(p.github) || githubFromAnnot,
    portfolio: cleanExtractedUrl(p.portfolio),
  };

  const target = {
    role: String(t.role || '').trim(),
    jobDescription: '',
  };

  const educationRaw = Array.isArray(parsed.education) ? parsed.education : [];
  const education = educationRaw
    .map((ed, idx) => ({
      id: `edu-imp-${Date.now()}-${idx}`,
      degree: String(ed?.degree || '').trim(),
      college: String(ed?.college || '').trim(),
      year: String(ed?.year || '').trim(),
      cgpa: String(ed?.cgpa || '').trim(),
    }))
    .filter((ed) => ed.degree || ed.college || ed.year || ed.cgpa);

  const technical = Array.isArray(sk.technical)
    ? sk.technical.map((s) => String(s).trim()).filter(Boolean)
    : [];
  const soft = Array.isArray(sk.soft)
    ? sk.soft.map((s) => String(s).trim()).filter(Boolean)
    : [];

  const projectsRaw = Array.isArray(parsed.projects) ? parsed.projects : [];
  const projects = projectsRaw
    .map((pr, idx) => ({
      id: `proj-imp-${Date.now()}-${idx}`,
      title: String(pr?.title || '').trim(),
      techStack: String(pr?.techStack || '').trim(),
      description: String(pr?.description || '').trim(),
      link: String(pr?.link || '').trim(),
    }))
    .filter((pr) => pr.title || pr.description);

  const experienceRaw = Array.isArray(parsed.experience) ? parsed.experience : [];
  const experience = experienceRaw
    .map((xp, idx) => ({
      id: `exp-imp-${Date.now()}-${idx}`,
      company: String(xp?.company || '').trim(),
      role: String(xp?.role || '').trim(),
      duration: String(xp?.duration || '').trim(),
      description: String(xp?.description || '').trim(),
    }))
    .filter((xp) => xp.company || xp.role || xp.description);

  const extras = {
    certifications: Array.isArray(ex.certifications)
      ? ex.certifications.map((c) => String(c).trim()).filter(Boolean)
      : [],
    achievements: Array.isArray(ex.achievements)
      ? ex.achievements.map((a) => String(a).trim()).filter(Boolean)
      : [],
    extracurricular: Array.isArray(ex.extracurricular)
      ? ex.extracurricular.map((e) => String(e).trim()).filter(Boolean)
      : [],
  };

  // Track which fields were genuinely populated for UI "Imported" badges
  const importedFields = [];
  for (const key of ['name', 'email', 'phone', 'city', 'linkedin', 'github', 'portfolio']) {
    if (personal[key]) importedFields.push(`personal.${key}`);
  }
  if (target.role) importedFields.push('target.role');
  if (education.length > 0) importedFields.push('education');
  if (technical.length > 0) importedFields.push('skills.technical');
  if (soft.length > 0) importedFields.push('skills.soft');
  if (projects.length > 0) importedFields.push('projects');
  if (experience.length > 0) importedFields.push('experience');
  if (extras.certifications.length > 0) importedFields.push('extras.certifications');
  if (extras.achievements.length > 0) importedFields.push('extras.achievements');
  if (extras.extracurricular.length > 0) importedFields.push('extras.extracurricular');

  return {
    intake: {
      personal,
      target,
      education:
        education.length > 0
          ? education
          : [{ id: 'edu-1', degree: '', college: '', year: '', cgpa: '' }],
      skills: { technical, soft },
      projects:
        projects.length > 0
          ? projects
          : [{ id: 'proj-1', title: '', techStack: '', description: '', link: '' }],
      experience,
      extras,
    },
    importedFields,
  };
}

/**
 * Two-step PDF import:
 * Step 1: Extract text via pdfjs-dist (>= 200 chars -> cheap text LLM call).
 * Step 2: Fallback for scanned/image/Canva PDFs (<= 2 MB and <= 3 pages -> base64 document LLM call).
 * Discards the PDF buffer, base64, and extracted text immediately without storing anything.
 */
export async function importResumeFromPdfBuffer(buffer, { mimeType = '', fileName = '' } = {}) {
  const extraction = await extractTextFromPdfBuffer(buffer, { mimeType, fileName });

  if (!extraction.ok && !extraction.shouldFallback) {
    throw new ApiError(extraction.status || 422, extraction.error);
  }

  let first;
  let method = 'text';
  let userPrompt = '';

  if (extraction.ok) {
    // Step 1: Cheap text path (>= 200 chars extracted)
    // Cap input text at ~6000 chars (~1.5k tokens) to keep cost minimal
    const clippedText = extraction.text.slice(0, 6000);
    userPrompt = `Extract only the fields explicitly present in this resume text:\n\n${clippedText}`;

    try {
      first = await callLlm({
        systemPrompt: IMPORT_SYSTEM_PROMPT,
        userPrompt,
        maxTokens: 1000,
        temperature: 0.1,
      });
    } catch (err) {
      console.error('[PDF Import] Step 1 LLM call failed:', {
        step: 'llm_call',
        method,
        pages: extraction.pages,
        extractedTextLength: extraction.extractedLength,
        error: err?.message || String(err),
      });
      throw err;
    }
  } else {
    // Step 2: Fallback direct PDF document path (scanned/image/Canva PDF)
    method = 'document_fallback';

    if (buffer.length > MAX_PDF_BYTES) {
      throw new ApiError(413, 'File too large. Maximum PDF size is 2 MB.');
    }
    if (typeof extraction.pages === 'number' && extraction.pages > MAX_FALLBACK_PAGES) {
      console.warn('[PDF Import] Fallback skipped (exceeds page limit):', {
        step: 'fallback_guard',
        pages: extraction.pages,
        maxFallbackPages: MAX_FALLBACK_PAGES,
        extractedTextLength: extraction.extractedLength || 0,
      });
      throw new ApiError(
        422,
        "Couldn't read text, try another file. (Image/scanned PDFs are limited to 3 pages.)"
      );
    }

    console.info('[PDF Import] Triggering Step 2 document fallback:', {
      step: 'llm_fallback_call',
      reason: extraction.reason,
      fileSizeBytes: buffer.length,
      pages: extraction.pages,
      extractedTextLength: extraction.extractedLength || 0,
    });

    userPrompt =
      'Extract only the fields explicitly present in this PDF resume into our JSON schema. Never invent or guess missing fields. Return ONLY valid JSON.';
    let pdfBase64 = buffer.toString('base64');
    try {
      first = await callLlm({
        systemPrompt: IMPORT_SYSTEM_PROMPT,
        userPrompt,
        pdfBase64,
        maxTokens: 1000,
        temperature: 0.1,
      });
    } catch (err) {
      console.error('[PDF Import] Step 2 fallback LLM call failed:', {
        step: 'llm_fallback_call',
        pages: extraction.pages,
        fileSizeBytes: buffer.length,
        error: err?.message || String(err),
      });
      throw err;
    } finally {
      pdfBase64 = null;
    }
  }

  let totalUsage = { ...(first.usage || emptyUsage(userPrompt, first.text)) };

  try {
    const parsed = parseJsonSafely(first.text);
    const normalized = normalizeImportedIntake(parsed, extraction.links || []);
    console.info('[PDF Import] Completed:', {
      step: 'complete',
      method,
      pages: extraction.pages,
      extractedTextLength: extraction.extractedLength || 0,
      importedFieldCount: normalized.importedFields.length,
      totalTokens: totalUsage.totalTokens,
    });
    return {
      ...normalized,
      meta: {
        model: first.model,
        method,
        pages: extraction.pages,
        extractedTextLength: extraction.extractedLength || 0,
        tokenLog: {
          importTokens: totalUsage.totalTokens,
          inputTokens: totalUsage.inputTokens,
          outputTokens: totalUsage.outputTokens,
        },
      },
    };
  } catch (err) {
    console.warn('[PDF Import] JSON parse/validation retry triggered:', {
      step: 'json_parse',
      method,
      error: err?.message || String(err),
    });

    const retryPrompt = `Fix the invalid JSON (${err.message}) and return ONLY strictly valid JSON matching the schema:\n${first.text.slice(0, 1800)}`;
    const second = await callLlm({
      systemPrompt: IMPORT_SYSTEM_PROMPT,
      userPrompt: retryPrompt,
      maxTokens: 950,
      temperature: 0.05,
    });

    totalUsage = {
      inputTokens: totalUsage.inputTokens + (second.usage?.inputTokens || 0),
      outputTokens: totalUsage.outputTokens + (second.usage?.outputTokens || 0),
      totalTokens: totalUsage.totalTokens + (second.usage?.totalTokens || 0),
    };

    try {
      const parsedRetry = parseJsonSafely(second.text);
      const normalized = normalizeImportedIntake(parsedRetry, extraction.links || []);
      console.info('[PDF Import] Completed after JSON retry:', {
        step: 'complete',
        method,
        pages: extraction.pages,
        extractedTextLength: extraction.extractedLength || 0,
        importedFieldCount: normalized.importedFields.length,
        totalTokens: totalUsage.totalTokens,
      });
      return {
        ...normalized,
        meta: {
          model: second.model,
          method,
          pages: extraction.pages,
          extractedTextLength: extraction.extractedLength || 0,
          tokenLog: {
            importTokens: totalUsage.totalTokens,
            inputTokens: totalUsage.inputTokens,
            outputTokens: totalUsage.outputTokens,
          },
        },
      };
    } catch (retryErr) {
      console.error('[PDF Import] JSON parse failed after retry:', {
        step: 'json_parse',
        method,
        error: retryErr?.message || String(retryErr),
      });
      throw new ApiError(
        502,
        "We couldn't read this PDF. Please fill the form manually."
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Feature B: Targeted "Fix This" Issue Rewriter (never fabricates facts)
// ---------------------------------------------------------------------------

const LANG_WORDS = new Set([
  'javascript', 'typescript', 'python', 'java', 'c++', 'c', 'c#', 'go', 'rust',
  'sql', 'html', 'css', 'html5', 'css3', 'php', 'ruby', 'kotlin', 'swift',
]);
const FRAMEWORK_WORDS = new Set([
  'react', 'next.js', 'node.js', 'express', 'tailwind', 'tailwind css', 'django',
  'fastapi', 'flask', 'spring', 'spring boot', 'angular', 'vue', 'redux',
]);
const DATA_TOOL_WORDS = new Set([
  'postgresql', 'mysql', 'mongodb', 'redis', 'git', 'github', 'docker', 'kubernetes',
  'aws', 'linux', 'rest api', 'rest apis', 'graphql', 'postman', 'pandas', 'numpy',
  'power bi', 'tableau', 'excel',
]);

function groupSkillsDeterministically(resume) {
  const all = (resume.skillsGrouped || []).flatMap((g) => g.items || []);
  const softSet = new Set(['communication', 'leadership', 'problem solving', 'team collaboration', 'agile', 'ownership', 'time management']);
  const groups = {
    Languages: [],
    'Frameworks & Libraries': [],
    'Databases & Tools': [],
    'Core & Soft Skills': [],
  };

  for (const raw of all) {
    const clean = String(raw).trim();
    if (!clean) continue;
    const lw = clean.toLowerCase();
    if (LANG_WORDS.has(lw)) groups.Languages.push(clean);
    else if (FRAMEWORK_WORDS.has(lw)) groups['Frameworks & Libraries'].push(clean);
    else if (DATA_TOOL_WORDS.has(lw)) groups['Databases & Tools'].push(clean);
    else if (softSet.has(lw)) groups['Core & Soft Skills'].push(clean);
    else groups['Databases & Tools'].push(clean);
  }

  return Object.entries(groups)
    .filter(([, items]) => items.length > 0)
    .map(([category, items]) => ({ category, items }));
}

const FIX_SYSTEM_PROMPT = `You are a surgical resume editor. Rewrite ONLY the requested field using ONLY the user's real existing facts (plus any real metric the user explicitly provided).
NEVER invent companies, degrees, tools, skills, achievements, or numbers. If a detail is missing, say "not enough information" rather than guessing. Return ONLY valid JSON.`;

/**
 * Applies a targeted fix to a single ATS issue (deterministic if possible, or small LLM rewrite).
 */
export async function fixResumeIssue({ resume, intake, issueId, userInput = '', userKey = 'anon' }) {
  if (!resume || !intake || !issueId) {
    throw new ApiError(400, 'resume, intake, and issueId are required.');
  }

  // Deterministic fix for skills grouping (0 LLM cost!)
  if (issueId === 'skills_ungrouped') {
    const grouped = groupSkillsDeterministically(resume);
    const nextResume = { ...resume, skillsGrouped: grouped };
    const atsReport = scoreResume(nextResume, intake);
    return {
      resume: nextResume,
      atsReport,
      meta: { model: 'deterministic', tokenLog: { fixTokens: 0, inputTokens: 0, outputTokens: 0 } },
    };
  }

  if (issueId === 'no_metrics' && !String(userInput || '').trim()) {
    throw new ApiError(400, 'Please enter a real number/metric you achieved so AI never invents metrics.');
  }

  // Short cooldown on AI fix calls to prevent accidental double-charges
  const now = Date.now();
  const prevFix = lastFixByUser.get(userKey) || 0;
  if (now - prevFix < FIX_RATE_LIMIT_MS) {
    throw new ApiError(429, 'Please wait a moment before applying the next AI fix.', {
      retryAfterSec: Math.ceil((FIX_RATE_LIMIT_MS - (now - prevFix)) / 1000),
    });
  }
  lastFixByUser.set(userKey, now);

  const currentReport = scoreResume(resume, intake);
  const targetRole = intake?.target?.role || 'Software Developer';
  let userPrompt = '';

  if (issueId === 'generic_summary' || issueId === 'missing_keywords') {
    userPrompt = `Issue: ${issueId === 'generic_summary' ? 'Summary is too generic' : `Missing role keywords: ${currentReport.missingKeywords.join(', ')}`}.
Target role: ${targetRole}
User's real skills: ${(intake?.skills?.technical || []).join(', ')}
Current summary: ${resume.summary}

Rewrite ONLY "summary" (2-3 sharp MNC-ready sentences using ONLY skills the user actually has).
Return JSON: { "summary": "..." }`;
  } else if (issueId === 'weak_bullets' || issueId === 'no_metrics') {
    userPrompt = `Issue: ${issueId === 'no_metrics' ? `Incorporate the user's real measurable outcome ("${userInput.trim()}") naturally into the most relevant project bullet` : 'Replace weak/passive verbs with strong action verbs (Engineered, Implemented, Built, Optimized)'}.
Target role: ${targetRole}
Original project notes (do not invent new facts): ${JSON.stringify(intake.projects || [])}
Current projects JSON: ${JSON.stringify(resume.projects || [])}

Rewrite ONLY the "projects" array bullets (keep titles/links/techStack intact, 2-3 bullets each).
Return JSON: { "projects": [...] }`;
  } else if (issueId === 'too_long') {
    userPrompt = `Issue: Resume is ${currentReport.wordCount} words (>520 words). Tighten summary and project bullets so it fits comfortably on 1 A4 page while keeping real metrics and keywords.
Current summary: ${resume.summary}
Current projects: ${JSON.stringify(resume.projects || [])}
Return JSON: { "summary": "...", "projects": [...] }`;
  } else {
    throw new ApiError(400, `Issue "${issueId}" requires adding real details manually rather than AI rewriting.`);
  }

  const llmOut = await callLlm({
    systemPrompt: FIX_SYSTEM_PROMPT,
    userPrompt,
    maxTokens: 650,
    temperature: 0.2,
  });

  let patch;
  try {
    patch = parseJsonSafely(llmOut.text);
  } catch {
    throw new ApiError(502, 'AI returned malformed JSON for this fix. Please try again.');
  }

  const nextResume = { ...resume };
  if (typeof patch.summary === 'string' && patch.summary.trim().length >= 20) {
    nextResume.summary = patch.summary.trim();
  }
  if (Array.isArray(patch.projects) && patch.projects.length > 0) {
    nextResume.projects = patch.projects.map((p, idx) => ({
      title: String(p?.title || resume.projects?.[idx]?.title || '').trim(),
      techStack: String(p?.techStack || resume.projects?.[idx]?.techStack || '').trim(),
      link: String(p?.link || resume.projects?.[idx]?.link || '').trim(),
      bullets: Array.isArray(p?.bullets)
        ? p.bullets.map((b) => String(b).trim()).filter(Boolean).slice(0, 3)
        : resume.projects?.[idx]?.bullets || [],
    }));
  }

  const nextReport = scoreResume(nextResume, intake);

  return {
    resume: nextResume,
    atsReport: {
      ...nextReport,
      initialScore: currentReport.score,
      improved: nextReport.score > currentReport.score,
    },
    meta: {
      model: llmOut.model,
      tokenLog: {
        fixTokens: llmOut.usage?.totalTokens || 0,
        inputTokens: llmOut.usage?.inputTokens || 0,
        outputTokens: llmOut.usage?.outputTokens || 0,
      },
    },
  };
}
