import { scoreResume } from './atsScorer.js';
import { extractTextFromPdfBuffer } from './pdfExtractor.js';

const SYSTEM_PROMPT = `You are an expert resume writer and ATS specialist. Rewrite the user's details into a one-page, ATS-friendly resume. Use strong action verbs, quantify impact where the user gave numbers, DO NOT invent companies, degrees, skills or metrics. Standard section headings only (Summary, Education, Skills, Projects, Experience, Certifications). No tables, no icons, no columns. Tailor keywords to the target role/JD.

Important writing guidelines:
- Write a crisp, compelling 3-sentence professional Summary paragraph highlighting the candidate's degree/background, core technical strengths, and readiness for MNC engineering/analyst roles.
- Even if the student entered brief or minimal notes for a Project or Experience, carefully read their title, tech stack, and short note and expand it into 2-3 clear, well-explained, MNC-grade bullet points describing the problem solved, architecture/implementation using their listed tech stack, and real engineering value (without inventing fake metrics, companies, or unmentioned technologies).

Return ONLY valid JSON matching this exact schema (no markdown fences, no commentary):
{
  "sectionOrder": ["Summary", "Education", "Skills", "Projects", "Experience", "Certifications"],
  "summary": "3-sentence tailored MNC-ready professional summary paragraph",
  "skillsGrouped": [{ "category": "Languages", "items": ["..."] }],
  "education": [{ "degree": "...", "college": "...", "year": "...", "cgpa": "..." }],
  "projects": [{ "title": "...", "techStack": "...", "link": "...", "bullets": ["Detailed MNC-grade bullet 1", "Detailed MNC-grade bullet 2", "Detailed MNC-grade bullet 3"] }],
  "experience": [{ "company": "...", "role": "...", "duration": "...", "bullets": ["..."] }],
  "certifications": ["..."],
  "achievements": ["..."],
  "extracurricular": ["..."]
}
Rules: omit empty sections from sectionOrder; keep 2-3 concise, high-clarity bullets per project/experience; never fabricate metrics, companies, degrees, or skills.`;

const RATE_LIMIT_WINDOW_MS = 10_000;
const FIX_RATE_LIMIT_MS = 2_500;
const lastRequestByUser = new Map();
const lastFixByUser = new Map();

function estimateTokens(str = '') {
  return Math.ceil(String(str).length / 4);
}

function emptyUsage(inputText = '', outputText = '') {
  const inputTokens = estimateTokens(inputText);
  const outputTokens = estimateTokens(outputText);
  return { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens };
}

export class ApiError extends Error {
  constructor(status, message, details = {}) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/**
 * Enforces max 1 request per 10 seconds per user.
 */
export function checkRateLimit(userKey) {
  const now = Date.now();
  const prev = lastRequestByUser.get(userKey) || 0;
  const elapsed = now - prev;
  if (elapsed < RATE_LIMIT_WINDOW_MS) {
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
 * Resolves provider endpoint + cheapest good model from LLM_API_KEY and optional env overrides.
 */
function resolveProviderConfig() {
  const apiKey = (
    process.env.LLM_API_KEY ||
    process.env.ANTHROPIC_API_KEY ||
    process.env.OPENAI_API_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.OPENROUTER_API_KEY ||
    process.env.GROQ_API_KEY ||
    ''
  ).trim();
  if (!apiKey) {
    throw new ApiError(
      503,
      'LLM_API_KEY is not configured in .env on the server. Add your API key to .env and restart the server.'
    );
  }

  let provider = (process.env.LLM_PROVIDER || 'auto').trim().toLowerCase();
  if (provider === 'auto') {
    if (apiKey.startsWith('sk-ant-')) provider = 'anthropic';
    else if (apiKey.startsWith('AIza')) provider = 'gemini';
    else if (apiKey.startsWith('sk-or-')) provider = 'openrouter';
    else if (apiKey.startsWith('gsk_')) provider = 'groq';
    else provider = 'openai';
  }

  const customBase = (process.env.LLM_BASE_URL || '').trim();
  const customModel = (process.env.LLM_MODEL || '').trim();

  if (provider === 'anthropic') {
    return {
      provider: 'anthropic',
      apiKey,
      model: customModel || 'claude-haiku-5-5',
      fallbackModels: ['claude-haiku-4-5', 'claude-3-5-haiku-20241022'],
      baseUrl: customBase || 'https://api.anthropic.com/v1/messages',
    };
  }

  if (provider === 'gemini') {
    return {
      provider: 'gemini',
      apiKey,
      model: customModel || 'gemini-2.5-flash-lite',
      baseUrl: customBase || 'https://generativelanguage.googleapis.com/v1beta',
    };
  }

  if (provider === 'openrouter') {
    return {
      provider: 'openai_compat',
      apiKey,
      model: customModel || 'openai/gpt-4o-mini',
      baseUrl: customBase || 'https://openrouter.ai/api/v1/chat/completions',
    };
  }

  if (provider === 'groq') {
    return {
      provider: 'openai_compat',
      apiKey,
      model: customModel || 'llama-3.1-8b-instant',
      baseUrl: customBase || 'https://api.groq.com/openai/v1/chat/completions',
    };
  }

  return {
    provider: 'openai_compat',
    apiKey,
    model: customModel || 'gpt-4o-mini',
    baseUrl: customBase || 'https://api.openai.com/v1/chat/completions',
  };
}

/**
 * Low-level LLM invocation with strict max_tokens cap to minimize API cost.
 */
async function callLlm({ systemPrompt, userPrompt, maxTokens = 1100, temperature = 0.25 }) {
  const cfg = resolveProviderConfig();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35_000);

  try {
    if (cfg.provider === 'gemini') {
      const url = `${cfg.baseUrl}/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature,
            maxOutputTokens: maxTokens,
            responseMimeType: 'application/json',
          },
        }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = payload?.error?.message || `Gemini API returned HTTP ${res.status}`;
        throw new ApiError(res.status >= 500 ? 502 : res.status, msg);
      }

      const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!text) throw new ApiError(502, 'LLM returned an empty response.');
      const usageMeta = payload?.usageMetadata || {};
      const usage = usageMeta.promptTokenCount
        ? {
            inputTokens: usageMeta.promptTokenCount,
            outputTokens: usageMeta.candidatesTokenCount || estimateTokens(text),
            totalTokens: usageMeta.totalTokenCount || (usageMeta.promptTokenCount + estimateTokens(text)),
          }
        : emptyUsage(systemPrompt + userPrompt, text);
      return { text, model: cfg.model, usage };
    }

    if (cfg.provider === 'anthropic') {
      const candidateModels = (process.env.LLM_MODEL || '').trim()
        ? [cfg.model]
        : [cfg.model, ...(cfg.fallbackModels || [])];

      let lastErrMsg = '';
      let lastStatus = 502;

      for (const modelId of candidateModels) {
        const res = await fetch(cfg.baseUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': cfg.apiKey,
            'anthropic-version': '2023-06-01',
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: modelId,
            max_tokens: maxTokens,
            temperature,
            system: systemPrompt,
            messages: [{ role: 'user', content: userPrompt }],
          }),
        });

        const payload = await res.json().catch(() => ({}));
        if (res.ok) {
          const text =
            payload?.content?.find((c) => c.type === 'text')?.text ||
            payload?.content?.[0]?.text ||
            '';
          if (!text) throw new ApiError(502, 'Anthropic returned an empty response.');
          const usage = payload?.usage?.input_tokens
            ? {
                inputTokens: payload.usage.input_tokens,
                outputTokens: payload.usage.output_tokens || estimateTokens(text),
                totalTokens:
                  (payload.usage.input_tokens || 0) +
                  (payload.usage.output_tokens || estimateTokens(text)),
              }
            : emptyUsage(systemPrompt + userPrompt, text);
          return { text, model: modelId, usage };
        }

        lastStatus = res.status >= 500 ? 502 : res.status;
        lastErrMsg = payload?.error?.message || `Anthropic API returned HTTP ${res.status}`;
        const isModelNotFound =
          res.status === 404 ||
          payload?.error?.type === 'not_found_error' ||
          /model/i.test(lastErrMsg);
        if (!isModelNotFound) {
          throw new ApiError(lastStatus, lastErrMsg);
        }
      }

      throw new ApiError(lastStatus, lastErrMsg || 'No compatible Anthropic Haiku model found.');
    }

    // OpenAI / OpenRouter / Groq / compatible Chat Completions endpoint
    const res = await fetch(cfg.baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: cfg.model,
        temperature,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = payload?.error?.message || `LLM API returned HTTP ${res.status}`;
      throw new ApiError(res.status >= 500 ? 502 : res.status, msg);
    }

    const text = payload?.choices?.[0]?.message?.content || '';
    if (!text) throw new ApiError(502, 'LLM returned an empty response.');
    const usage = payload?.usage?.prompt_tokens
      ? {
          inputTokens: payload.usage.prompt_tokens,
          outputTokens: payload.usage.completion_tokens || estimateTokens(text),
          totalTokens:
            payload.usage.total_tokens ||
            payload.usage.prompt_tokens + estimateTokens(text),
        }
      : emptyUsage(systemPrompt + userPrompt, text);
    return { text, model: cfg.model, usage };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err?.name === 'AbortError') {
      throw new ApiError(504, 'LLM request timed out. Please try again.');
    }
    throw new ApiError(502, `Could not reach LLM service: ${err?.message || 'Network error'}`);
  } finally {
    clearTimeout(timeout);
  }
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
    skillsGrouped,
    education,
    projects,
    experience,
    certifications,
    achievements,
    extracurricular,
  };
}

/**
 * Calls LLM and parses + validates JSON, retrying once if JSON parsing/validation fails.
 */
async function generateStrictJson({ userPrompt, intake, maxTokens = 1100, temperature = 0.25 }) {
  const first = await callLlm({
    systemPrompt: SYSTEM_PROMPT,
    userPrompt,
    maxTokens,
    temperature,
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
      temperature: 0.1,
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
 * Validates required intake fields before calling LLM.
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
  if (!name) throw new ApiError(400, 'Full name is required.');
  if (!email) throw new ApiError(400, 'Email address is required.');
  if (!phone) throw new ApiError(400, 'Phone number is required.');
  if (!city) throw new ApiError(400, 'City is required.');
  if (!role) throw new ApiError(400, 'Target role is required.');

  const hasEducation = Array.isArray(intake.education) && intake.education.some((e) => e.degree?.trim() && e.college?.trim() && e.year?.trim());
  if (!hasEducation) throw new ApiError(400, 'Please fill Degree, College, and Year in Education.');

  const hasSkills = (intake.skills?.technical?.length || 0) > 0;
  if (!hasSkills) throw new ApiError(400, 'Please add at least one technical skill.');

  const hasValidProject = Array.isArray(intake.projects) && intake.projects.some((p) => p.title?.trim() && p.techStack?.trim() && p.description?.trim());
  if (!hasValidProject) {
    throw new ApiError(400, 'Please add at least one Project with Title, Tech Stack, and Description.');
  }
}

/**
 * Full pipeline: generate -> score -> improve -> final
 */
export async function generateAndOptimizeResume(intake, userKey) {
  validateIntakePayload(intake);
  checkRateLimit(userKey);

  const compactInput = buildCompactIntakePayload(intake);

  // Pass 1: Initial tailored generation
  const pass1Prompt = `Tailor a 1-page MNC-ready ATS resume for this student profile. If any project or summary note is brief, expand it clearly using only the student's real tech stack and facts without inventing metrics or companies:\n${JSON.stringify(compactInput)}`;
  const { resume: draft1, model, usage: usage1 } = await generateStrictJson({
    userPrompt: pass1Prompt,
    intake,
    maxTokens: 1350,
    temperature: 0.25,
  });

  const report1 = scoreResume(draft1, intake);

  // Pass 2: One improvement pass based on ATS feedback (generate -> score -> improve -> final)
  const improvePrompt = `Improve this resume JSON using the ATS feedback below.
Strict rules:
- DO NOT invent companies, degrees, skills, or metrics not present in the original student input.
- Make the summary paragraph crisp and MNC-ready (2-3 sentences).
- Ensure every project bullet clearly explains what was built, how it works using the given tech stack, and its engineering impact, starting with strong action verbs (Engineered, Built, Architected, Optimized, Implemented, Designed).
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
      temperature: 0.2,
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

  return {
    resume: finalResume,
    atsReport: {
      ...finalReport,
      initialScore: report1.score,
      improved,
    },
    meta: {
      model,
      pass1Score: report1.score,
      finalScore: finalReport.score,
      tokenLog: {
        generateTokens: totalUsage.totalTokens,
        inputTokens: totalUsage.inputTokens,
        outputTokens: totalUsage.outputTokens,
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Feature A: PDF Resume Import -> Extract into IntakeFormData (no fabrication)
// ---------------------------------------------------------------------------

const IMPORT_SYSTEM_PROMPT = `You are a strict resume parser. Extract ONLY facts explicitly present in the provided resume text into our JSON schema.
CRITICAL RULES:
- DO NOT invent, infer, or guess any missing field. If a field is not explicitly present in the text, leave it as "" or [].
- Never fabricate companies, degrees, CGPA, dates, links, skills, or metrics.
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

function normalizeImportedIntake(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Parsed import is not a JSON object.');
  }

  const p = parsed.personal || {};
  const t = parsed.target || {};
  const sk = parsed.skills || {};
  const ex = parsed.extras || {};

  const personal = {
    name: String(p.name || '').trim(),
    email: String(p.email || '').trim(),
    phone: String(p.phone || '').trim(),
    city: String(p.city || '').trim(),
    linkedin: String(p.linkedin || '').trim(),
    github: String(p.github || '').trim(),
    portfolio: String(p.portfolio || '').trim(),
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
 * Extracts text from uploaded PDF buffer, parses via one cheap LLM call (with 1 retry),
 * and discards the PDF/text immediately without storing it.
 */
export async function importResumeFromPdfBuffer(buffer, { mimeType = '' } = {}) {
  const extraction = await extractTextFromPdfBuffer(buffer, mimeType);
  if (!extraction.ok) {
    throw new ApiError(extraction.status || 422, extraction.error);
  }

  // Cap input text at ~6000 chars (~1.5k tokens) to keep cost minimal
  const clippedText = extraction.text.slice(0, 6000);
  const userPrompt = `Extract only the fields explicitly present in this resume text:\n\n${clippedText}`;

  const first = await callLlm({
    systemPrompt: IMPORT_SYSTEM_PROMPT,
    userPrompt,
    maxTokens: 1000,
    temperature: 0.1,
  });

  let totalUsage = { ...(first.usage || emptyUsage(userPrompt, first.text)) };

  try {
    const parsed = parseJsonSafely(first.text);
    const normalized = normalizeImportedIntake(parsed);
    return {
      ...normalized,
      meta: {
        model: first.model,
        tokenLog: {
          importTokens: totalUsage.totalTokens,
          inputTokens: totalUsage.inputTokens,
          outputTokens: totalUsage.outputTokens,
        },
      },
    };
  } catch (err) {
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
      const normalized = normalizeImportedIntake(parsedRetry);
      return {
        ...normalized,
        meta: {
          model: second.model,
          tokenLog: {
            importTokens: totalUsage.totalTokens,
            inputTokens: totalUsage.inputTokens,
            outputTokens: totalUsage.outputTokens,
          },
        },
      };
    } catch {
      throw new ApiError(502, "We couldn't parse structured fields from this PDF. Please fill the form manually.");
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
NEVER invent companies, degrees, tools, skills, or numbers. Return ONLY valid JSON.`;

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
