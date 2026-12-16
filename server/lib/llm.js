import { newId, query } from '../db.js';

const REQUEST_TIMEOUT_MS = 30_000;
const NETWORK_RETRIES = 1; // 1 retry on network errors (2 attempts total)
const USD_TO_INR = 85;

function estimateCostInr(model = '', inputTokens = 0, outputTokens = 0) {
  const lower = String(model || '').toLowerCase();
  const isSonnetOrPro = /sonnet|opus|pro|gpt-4o(?!-mini)/.test(lower);
  const inPerMillion = isSonnetOrPro ? 3.0 : 0.8;
  const outPerMillion = isSonnetOrPro ? 15.0 : 4.0;
  const usd = (inputTokens * inPerMillion + outputTokens * outPerMillion) / 1_000_000;
  return Number((usd * USD_TO_INR).toFixed(4));
}

/**
 * Logs every LLM call (or cache hit) to Postgres `llm_usage_logs`. Never throws on failure.
 */
export async function recordLlmUsageLog({
  route = '',
  model = '',
  tier = 'cheap',
  inputTokens = 0,
  outputTokens = 0,
  cached = false,
  success = true,
  errorMessage = '',
  userId = null,
}) {
  try {
    const inTok = Math.max(0, Number(inputTokens || 0));
    const outTok = Math.max(0, Number(outputTokens || 0));
    const totalTok = inTok + outTok;
    const costInr = cached ? 0 : estimateCostInr(model, inTok, outTok);
    await query(
      `INSERT INTO llm_usage_logs (
        id, route, model, tier, input_tokens, output_tokens, total_tokens,
        cached, estimated_cost_inr, success, error_message, user_id, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        newId(),
        String(route || 'internal').slice(0, 120),
        String(model || '').slice(0, 120),
        String(tier || 'cheap').slice(0, 20),
        inTok,
        outTok,
        totalTok,
        Boolean(cached),
        costInr,
        Boolean(success),
        String(errorMessage || '').slice(0, 300),
        userId || null,
        new Date().toISOString(),
      ]
    );
  } catch {
    // Telemetry logging is strictly non-blocking (e.g. during isolated unit tests before migration)
  }
}

export class ApiError extends Error {
  constructor(status, message, details = {}) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function estimateTokens(str = '') {
  return Math.ceil(String(str).length / 4);
}

export function emptyUsage(inputText = '', outputText = '') {
  const inputTokens = estimateTokens(inputText);
  const outputTokens = estimateTokens(outputText);
  return { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens };
}

/**
 * Masks any API key query parameter before logging a URL.
 */
function safeUrlForLog(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.searchParams.has('key')) {
      parsed.searchParams.set('key', '***');
    }
    return parsed.toString();
  } catch {
    return String(rawUrl || '').replace(/([?&]key=)[^&]+/gi, '$1***');
  }
}

/**
 * Validates that required LLM environment variables exist in process.env.
 * Never prints or includes any variable values in error messages.
 */
export function validateLlmEnv() {
  const required = ['LLM_API_KEY', 'LLM_BASE_URL', 'LLM_MODEL'];
  const missing = required.filter((name) => !(process.env[name] || '').trim());

  if (missing.length > 0) {
    throw new ApiError(
      503,
      `Missing required environment variable(s): ${missing.join(', ')}. Please set them in .env on the server.`
    );
  }
}

/**
 * Detects provider dialect from LLM_PROVIDER, LLM_BASE_URL, or LLM_API_KEY prefix.
 */
function detectProvider(apiKey, baseUrl) {
  const explicit = (process.env.LLM_PROVIDER || 'auto').trim().toLowerCase();
  if (explicit && explicit !== 'auto') {
    if (explicit === 'anthropic') return 'anthropic';
    if (explicit === 'gemini') return 'gemini';
    return 'openai_compat';
  }

  const lowerUrl = baseUrl.toLowerCase();
  if (lowerUrl.includes('anthropic.com')) return 'anthropic';
  if (lowerUrl.includes('generativelanguage.googleapis.com')) return 'gemini';
  if (
    lowerUrl.includes('openai.com') ||
    lowerUrl.includes('openrouter.ai') ||
    lowerUrl.includes('groq.com') ||
    lowerUrl.endsWith('/chat/completions')
  ) {
    return 'openai_compat';
  }

  if (apiKey.startsWith('sk-ant-')) return 'anthropic';
  if (apiKey.startsWith('AIza')) return 'gemini';
  return 'openai_compat';
}

/**
 * Resolves exact endpoint URL, headers, and model tier ('cheap' | 'smart') for the configured provider.
 */
export function getLlmConfig({ tier = 'cheap' } = {}) {
  validateLlmEnv();

  const apiKey = process.env.LLM_API_KEY.trim();
  const rawBaseUrl = process.env.LLM_BASE_URL.trim().replace(/\/+$/, '');
  const cheapModel = process.env.LLM_MODEL.trim();
  const smartModel = (process.env.LLM_MODEL_SMART || '').trim();
  const model = tier === 'smart' && smartModel ? smartModel : cheapModel;
  const provider = detectProvider(apiKey, rawBaseUrl);

  return { provider, apiKey, baseUrl: rawBaseUrl, model };
}

function buildRequest({ cfg, systemPrompt, userPrompt, pdfBase64 = '', maxTokens, temperature, jsonMode }) {
  if (cfg.provider === 'anthropic') {
    // Official Anthropic Messages API: POST https://api.anthropic.com/v1/messages
    const endpoint = cfg.baseUrl.endsWith('/messages')
      ? cfg.baseUrl
      : cfg.baseUrl.endsWith('/v1')
        ? `${cfg.baseUrl}/messages`
        : `${cfg.baseUrl}/v1/messages`;

    const userContent = pdfBase64
      ? [
          {
            type: 'document',
            source: {
              type: 'base64',
              media_type: 'application/pdf',
              data: pdfBase64,
            },
          },
          {
            type: 'text',
            text: userPrompt,
          },
        ]
      : userPrompt;

    const body = {
      model: cfg.model,
      max_tokens: maxTokens,
      temperature,
      messages: [{ role: 'user', content: userContent }],
    };
    if (systemPrompt && systemPrompt.trim()) {
      body.system = systemPrompt;
    }

    return {
      url: endpoint,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body,
    };
  }

  if (cfg.provider === 'gemini') {
    const endpoint = cfg.baseUrl.includes(':generateContent')
      ? cfg.baseUrl
      : `${cfg.baseUrl}/models/${encodeURIComponent(cfg.model)}:generateContent`;

    const urlWithKey = `${endpoint}${endpoint.includes('?') ? '&' : '?'}key=${encodeURIComponent(cfg.apiKey)}`;
    const generationConfig = {
      temperature,
      maxOutputTokens: maxTokens,
    };
    if (jsonMode) {
      generationConfig.responseMimeType = 'application/json';
    }

    const parts = pdfBase64
      ? [
          { inlineData: { mimeType: 'application/pdf', data: pdfBase64 } },
          { text: userPrompt },
        ]
      : [{ text: userPrompt }];

    const body = {
      contents: [{ role: 'user', parts }],
      generationConfig,
    };
    if (systemPrompt && systemPrompt.trim()) {
      body.systemInstruction = { parts: [{ text: systemPrompt }] };
    }

    return {
      url: urlWithKey,
      headers: {
        'Content-Type': 'application/json',
      },
      body,
    };
  }

  if (pdfBase64) {
    throw new ApiError(
      422,
      "Couldn't read text, try another file."
    );
  }

  // OpenAI / OpenRouter / Groq / OpenAI-compatible Chat Completions
  const endpoint = cfg.baseUrl.endsWith('/chat/completions')
    ? cfg.baseUrl
    : cfg.baseUrl.endsWith('/v1')
      ? `${cfg.baseUrl}/chat/completions`
      : `${cfg.baseUrl}/v1/chat/completions`;

  const messages = [];
  if (systemPrompt && systemPrompt.trim()) {
    messages.push({ role: 'system', content: systemPrompt });
  }
  messages.push({ role: 'user', content: userPrompt });

  const body = {
    model: cfg.model,
    temperature,
    max_tokens: maxTokens,
    messages,
  };
  if (jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  return {
    url: endpoint,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body,
  };
}

function parseProviderResponse(cfg, payload, systemPrompt, userPrompt) {
  if (cfg.provider === 'anthropic') {
    const text =
      payload?.content?.find((c) => c.type === 'text')?.text ||
      payload?.content?.[0]?.text ||
      '';
    if (!text) {
      throw new ApiError(502, 'AI service returned an empty response.');
    }
    const inputTokens = payload?.usage?.input_tokens;
    const outputTokens = payload?.usage?.output_tokens;
    const usage =
      typeof inputTokens === 'number'
        ? {
            inputTokens,
            outputTokens: typeof outputTokens === 'number' ? outputTokens : estimateTokens(text),
            totalTokens:
              inputTokens +
              (typeof outputTokens === 'number' ? outputTokens : estimateTokens(text)),
          }
        : emptyUsage(systemPrompt + userPrompt, text);
    return { text, usage };
  }

  if (cfg.provider === 'gemini') {
    const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!text) {
      throw new ApiError(502, 'AI service returned an empty response.');
    }
    const usageMeta = payload?.usageMetadata || {};
    const usage =
      typeof usageMeta.promptTokenCount === 'number'
        ? {
            inputTokens: usageMeta.promptTokenCount,
            outputTokens: usageMeta.candidatesTokenCount || estimateTokens(text),
            totalTokens:
              usageMeta.totalTokenCount ||
              usageMeta.promptTokenCount + (usageMeta.candidatesTokenCount || estimateTokens(text)),
          }
        : emptyUsage(systemPrompt + userPrompt, text);
    return { text, usage };
  }

  const text = payload?.choices?.[0]?.message?.content || '';
  if (!text) {
    throw new ApiError(502, 'AI service returned an empty response.');
  }
  const usage =
    typeof payload?.usage?.prompt_tokens === 'number'
      ? {
          inputTokens: payload.usage.prompt_tokens,
          outputTokens: payload.usage.completion_tokens || estimateTokens(text),
          totalTokens:
            payload.usage.total_tokens ||
            payload.usage.prompt_tokens + (payload.usage.completion_tokens || estimateTokens(text)),
        }
      : emptyUsage(systemPrompt + userPrompt, text);
  return { text, usage };
}

function friendlyHttpErrorMessage(status, providerErrorMessage) {
  if (status === 401 || status === 403) {
    return 'AI service authentication failed. Please check LLM_API_KEY on the server.';
  }
  if (status === 404) {
    return 'Configured AI model or endpoint was not found. Please check LLM_MODEL and LLM_BASE_URL.';
  }
  if (status === 429) {
    return 'AI service rate limit reached. Please wait a moment and try again.';
  }
  if (status >= 500) {
    return 'AI service is temporarily unavailable. Please try again in a moment.';
  }
  return providerErrorMessage
    ? `AI request failed (${status}). Check server logs for details.`
    : `AI service returned HTTP ${status}.`;
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Central LLM invocation used by all server routes.
 * - Validates LLM_API_KEY, LLM_BASE_URL, LLM_MODEL
 * - 30 second timeout per attempt + 1 retry on network errors
 * - Logs err.cause and non-200 status/body to server console (never logs secrets)
 */
export async function callLlm({
  systemPrompt = '',
  userPrompt,
  pdfBase64 = '',
  maxTokens = 1100,
  temperature = 0.15,
  jsonMode = true,
  tier = 'cheap',
  route = '',
  userId = null,
}) {
  const cfg = getLlmConfig({ tier });
  const { url, headers, body } = buildRequest({
    cfg,
    systemPrompt,
    userPrompt,
    pdfBase64,
    maxTokens,
    temperature,
    jsonMode,
  });
  const loggedUrl = safeUrlForLog(url);

  let res;
  let lastFetchError;

  for (let attempt = 1; attempt <= NETWORK_RETRIES + 1; attempt++) {
    try {
      res = await fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
        },
        REQUEST_TIMEOUT_MS
      );
      lastFetchError = null;
      break;
    } catch (err) {
      lastFetchError = err;
      const cause = err?.cause;
      console.error('[LLM] Network request failed:', {
        attempt,
        maxAttempts: NETWORK_RETRIES + 1,
        provider: cfg.provider,
        model: cfg.model,
        url: loggedUrl,
        name: err?.name,
        message: err?.message,
        cause: cause
          ? {
              code: cause.code,
              errno: cause.errno,
              syscall: cause.syscall,
              hostname: cause.hostname,
              address: cause.address,
              port: cause.port,
              message: cause.message,
            }
          : null,
      });

      if (attempt <= NETWORK_RETRIES) {
        continue;
      }
    }
  }

  if (lastFetchError) {
    const errMsg =
      lastFetchError?.name === 'AbortError'
        ? 'AI request timed out after 30 seconds. Please try again.'
        : 'Could not reach the AI service. Please check your internet connection or server logs.';
    await recordLlmUsageLog({
      route: route || 'callLlm',
      model: cfg.model,
      tier,
      cached: false,
      success: false,
      errorMessage: errMsg,
      userId,
    });
    if (lastFetchError?.name === 'AbortError') {
      throw new ApiError(504, errMsg);
    }
    throw new ApiError(502, errMsg);
  }

  const rawText = await res.text().catch(() => '');
  let payload = {};
  try {
    payload = rawText ? JSON.parse(rawText) : {};
  } catch {
    payload = {};
  }

  if (!res.ok) {
    console.error('[LLM] Non-200 API response:', {
      provider: cfg.provider,
      model: cfg.model,
      url: loggedUrl,
      status: res.status,
      statusText: res.statusText,
      body: rawText.slice(0, 1500),
    });

    const providerMsg = payload?.error?.message || payload?.message || '';
    const clientStatus = res.status >= 500 ? 502 : res.status;
    const friendlyMsg = friendlyHttpErrorMessage(res.status, providerMsg);
    await recordLlmUsageLog({
      route: route || 'callLlm',
      model: cfg.model,
      tier,
      cached: false,
      success: false,
      errorMessage: `HTTP ${res.status}: ${friendlyMsg}`,
      userId,
    });
    throw new ApiError(clientStatus, friendlyMsg);
  }

  const { text, usage } = parseProviderResponse(cfg, payload, systemPrompt, userPrompt);

  console.info('[LLM] Request succeeded:', {
    provider: cfg.provider,
    model: cfg.model,
    maxTokens,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    totalTokens: usage.totalTokens,
  });

  await recordLlmUsageLog({
    route: route || 'callLlm',
    model: cfg.model,
    tier,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    cached: false,
    success: true,
    userId,
  });

  return {
    text,
    model: cfg.model,
    provider: cfg.provider,
    usage,
  };
}

/**
 * Tiny smoke test used by GET /api/llm-test.
 */
export async function testLlmConnection() {
  const result = await callLlm({
    systemPrompt: '',
    userPrompt: 'Reply with OK',
    maxTokens: 16,
    temperature: 0,
    jsonMode: false,
  });

  return {
    ok: true,
    provider: result.provider,
    model: result.model,
    reply: result.text.trim(),
    usage: result.usage,
  };
}

/**
 * Repairs common LLM JSON formatting glitches (control chars inside strings,
 * unescaped inner quotes, trailing commas, missing commas between lines/items,
 * or unclosed trailing brackets) without altering valid JSON strings.
 */
function repairMalformedJson(rawSlice) {
  // Pass 1: fix unescaped control characters & unescaped double quotes inside strings
  let sanitized = '';
  let inString = false;
  let escape = false;
  for (let i = 0; i < rawSlice.length; i++) {
    const ch = rawSlice[i];
    if (inString) {
      if (escape) {
        sanitized += ch;
        escape = false;
      } else if (ch === '\\') {
        sanitized += ch;
        escape = true;
      } else if (ch === '"') {
        let j = i + 1;
        while (j < rawSlice.length && (rawSlice[j] === ' ' || rawSlice[j] === '\t' || rawSlice[j] === '\r' || rawSlice[j] === '\n')) {
          j++;
        }
        const nextCh = rawSlice[j];
        const between = rawSlice.slice(i + 1, j);
        const missingCommaNext =
          between.includes('\n') && (nextCh === '"' || nextCh === '{' || nextCh === '[' || nextCh === '}' || nextCh === ']');
        if (
          j >= rawSlice.length ||
          nextCh === ':' ||
          nextCh === ',' ||
          nextCh === '}' ||
          nextCh === ']' ||
          missingCommaNext
        ) {
          sanitized += '"';
          inString = false;
        } else {
          sanitized += '\\"';
        }
      } else if (ch === '\n') {
        sanitized += '\\n';
      } else if (ch === '\r') {
        sanitized += '\\r';
      } else if (ch === '\t') {
        sanitized += '\\t';
      } else if (ch.charCodeAt(0) < 32) {
        sanitized += ' ';
      } else {
        sanitized += ch;
      }
    } else {
      if (ch === '"') inString = true;
      sanitized += ch;
    }
  }
  if (inString) {
    if (escape) sanitized += '\\';
    sanitized += '"';
  }

  // Pass 2: insert missing commas after complete values followed by newline + next property/element
  let withCommas = '';
  inString = false;
  escape = false;
  let lastMeaningful = ''; // '', 'value', 'punct'
  let seenNewlineSinceToken = false;
  const stack = [];

  for (let i = 0; i < sanitized.length; i++) {
    const ch = sanitized[i];
    if (inString) {
      withCommas += ch;
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        inString = false;
        lastMeaningful = 'value';
        seenNewlineSinceToken = false;
      }
      continue;
    }

    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      if (ch === '\n') seenNewlineSinceToken = true;
      withCommas += ch;
      continue;
    }

    if (
      lastMeaningful === 'value' &&
      seenNewlineSinceToken &&
      (ch === '"' || ch === '{' || ch === '[' || ch === '-' || (ch >= '0' && ch <= '9') || ch === 't' || ch === 'f' || ch === 'n')
    ) {
      withCommas += ',';
    }

    if (ch === '"') {
      inString = true;
      seenNewlineSinceToken = false;
      withCommas += ch;
      continue;
    }

    if (ch === '{' || ch === '[') {
      stack.push(ch === '{' ? '}' : ']');
      lastMeaningful = 'punct';
      seenNewlineSinceToken = false;
      withCommas += ch;
      continue;
    }

    if (ch === '}' || ch === ']') {
      if (stack.length > 0) stack.pop();
      lastMeaningful = 'value';
      seenNewlineSinceToken = false;
      withCommas += ch;
      continue;
    }

    if (ch === ',' || ch === ':') {
      lastMeaningful = 'punct';
      seenNewlineSinceToken = false;
      withCommas += ch;
      continue;
    }

    // Literal token (number, true, false, null)
    const rest = sanitized.slice(i);
    const litMatch = rest.match(/^(?:true|false|null|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/);
    if (litMatch) {
      withCommas += litMatch[0];
      i += litMatch[0].length - 1;
      lastMeaningful = 'value';
      seenNewlineSinceToken = false;
      continue;
    }

    withCommas += ch;
  }

  // Pass 3: strip trailing commas outside strings
  let finalOut = '';
  inString = false;
  escape = false;
  for (let i = 0; i < withCommas.length; i++) {
    const ch = withCommas[i];
    if (inString) {
      finalOut += ch;
      if (escape) escape = false;
      else if (ch === '\\') escape = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      finalOut += ch;
      continue;
    }
    if (ch === ',') {
      let j = i + 1;
      while (j < withCommas.length && /\s/.test(withCommas[j])) j++;
      if (j >= withCommas.length || withCommas[j] === '}' || withCommas[j] === ']') {
        continue;
      }
    }
    finalOut += ch;
  }

  // Balance any unclosed containers if truncated mid-stream
  while (stack.length > 0) {
    finalOut += stack.pop();
  }

  return finalOut;
}

/**
 * Strips markdown fences, slices outermost JSON object, repairs common LLM syntax glitches,
 * and throws an ApiError(502) if unparseable.
 */
export function parseLlmJsonSafely(rawText) {
  let cleaned = String(rawText || '')
    .replace(/^\uFEFF/, '')
    .trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    // Extract object substring even if missing closing brace
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    const candidates = [];
    if (start !== -1 && end > start) {
      candidates.push(cleaned.slice(start, end + 1));
    }
    if (start !== -1) {
      candidates.push(cleaned.slice(start));
    } else {
      candidates.push(cleaned);
    }

    for (const candidate of candidates) {
      try {
        return JSON.parse(candidate);
      } catch {
        try {
          return JSON.parse(repairMalformedJson(candidate));
        } catch {
          // try next candidate
        }
      }
    }

    throw new ApiError(502, 'AI returned malformed JSON. Please retry.');
  }
}
