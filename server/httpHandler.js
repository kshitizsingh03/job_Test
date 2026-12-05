import { loadServerEnv } from './env.js';
import {
  ApiError,
  generateAndOptimizeResume,
  importResumeFromPdfBuffer,
  fixResumeIssue,
} from './resumeService.js';
import { scoreResume } from './atsScorer.js';
import { MAX_PDF_BYTES } from './pdfExtractor.js';

loadServerEnv();

const MAX_JSON_BODY_BYTES = 3 * 1024 * 1024;
const MAX_MULTIPART_BYTES = MAX_PDF_BYTES + 128 * 1024; // 2 MB + multipart overhead

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

function readRawBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    let bytes = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > maxBytes) {
        reject(new ApiError(413, 'Uploaded file exceeds the 2 MB maximum limit.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', (err) => reject(new ApiError(400, err.message)));
  });
}

async function readJsonBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      const trimmed = req.body.trim();
      if (!trimmed) return {};
      try {
        return JSON.parse(trimmed);
      } catch {
        throw new ApiError(400, 'Invalid JSON in request body.');
      }
    }
    if (Buffer.isBuffer(req.body)) {
      const trimmed = req.body.toString('utf8').trim();
      if (!trimmed) return {};
      try {
        return JSON.parse(trimmed);
      } catch {
        throw new ApiError(400, 'Invalid JSON in request body.');
      }
    }
    if (typeof req.body === 'object' && req.body !== null) {
      return req.body;
    }
  }

  const buf = await readRawBody(req, MAX_JSON_BODY_BYTES);
  const raw = buf.toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new ApiError(400, 'Invalid JSON in request body.');
  }
}

/**
 * Parses a single uploaded file from multipart/form-data using pure Buffer operations
 * so binary PDF bytes remain exact and nothing is persisted to disk.
 */
function extractMultipartFile(buffer, contentType) {
  const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  if (!boundaryMatch) {
    throw new ApiError(400, 'Missing multipart boundary.');
  }
  const boundary = boundaryMatch[1] || boundaryMatch[2];
  const boundaryBuf = Buffer.from(`--${boundary}`, 'latin1');
  const headerSep = Buffer.from('\r\n\r\n', 'latin1');

  let pos = buffer.indexOf(boundaryBuf);
  while (pos !== -1) {
    const partStart = pos + boundaryBuf.length;
    if (buffer.subarray(partStart, partStart + 2).toString('latin1') === '--') break;

    const headerEnd = buffer.indexOf(headerSep, partStart);
    if (headerEnd === -1) break;

    const headersRaw = buffer.subarray(partStart, headerEnd).toString('utf8');
    const bodyStart = headerEnd + headerSep.length;
    const nextBoundary = buffer.indexOf(boundaryBuf, bodyStart);
    if (nextBoundary === -1) break;

    // Strip trailing \r\n before the next boundary
    let bodyEnd = nextBoundary;
    if (buffer[bodyEnd - 2] === 13 && buffer[bodyEnd - 1] === 10) {
      bodyEnd -= 2;
    }

    if (/filename="/i.test(headersRaw)) {
      const fileNameMatch = headersRaw.match(/filename="([^"]*)"/i);
      const mimeMatch = headersRaw.match(/content-type:\s*([^\r\n;]+)/i);
      return {
        fileName: fileNameMatch?.[1] || 'resume.pdf',
        mimeType: mimeMatch?.[1]?.trim() || 'application/pdf',
        buffer: buffer.subarray(bodyStart, bodyEnd),
      };
    }

    pos = nextBoundary;
  }

  throw new ApiError(400, 'No PDF file found in upload.');
}

function getClientUserKey(req, bodyUserId) {
  const clientIp =
    req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    'anon';
  return String(bodyUserId || clientIp);
}

/**
 * Shared Node HTTP handler for /api/health and /api/resume/* routes.
 */
export async function handleApiRequest(req, res) {
  const url = (req.url || '').split('?')[0];
  if (!url.startsWith('/api/')) return false;

  if (!(process.env.LLM_API_KEY || '').trim()) {
    loadServerEnv();
  }

  if (req.method === 'GET' && url === '/api/health') {
    sendJson(res, 200, {
      ok: true,
      configured: Boolean((process.env.LLM_API_KEY || '').trim()),
    });
    return true;
  }

  if (req.method === 'POST' && url === '/api/resume/import') {
    try {
      const contentType = String(req.headers['content-type'] || '');
      let fileBuffer;
      let mimeType = '';
      let fileName = 'resume.pdf';

      if (contentType.toLowerCase().includes('multipart/form-data')) {
        const rawBuf = Buffer.isBuffer(req.body)
          ? req.body
          : await readRawBody(req, MAX_MULTIPART_BYTES);
        const extracted = extractMultipartFile(rawBuf, contentType);
        fileBuffer = extracted.buffer;
        mimeType = extracted.mimeType;
        fileName = extracted.fileName;
      } else {
        const body = await readJsonBody(req);
        if (!body.dataBase64) {
          throw new ApiError(400, 'Please upload a PDF file.');
        }
        fileBuffer = Buffer.from(String(body.dataBase64), 'base64');
        mimeType = String(body.mimeType || 'application/pdf');
        fileName = String(body.fileName || 'resume.pdf');
      }

      if (!fileName.toLowerCase().endsWith('.pdf') && !mimeType.toLowerCase().includes('pdf')) {
        throw new ApiError(400, 'Only PDF files are supported.');
      }

      const result = await importResumeFromPdfBuffer(fileBuffer, { mimeType, fileName });
      // Drop buffer reference explicitly for privacy
      fileBuffer = null;

      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      if (err instanceof ApiError) {
        sendJson(res, err.status, { ok: false, error: err.message, ...err.details });
      } else {
        sendJson(res, 500, {
          ok: false,
          error: err?.message || 'Failed to import PDF resume.',
        });
      }
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/resume/generate') {
    try {
      const body = await readJsonBody(req);
      const intake = body.intake || body;
      const userKey = getClientUserKey(req, body.userId);

      const result = await generateAndOptimizeResume(intake, userKey);
      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      if (err instanceof ApiError) {
        sendJson(res, err.status, {
          ok: false,
          error: err.message,
          ...err.details,
        });
      } else {
        sendJson(res, 500, {
          ok: false,
          error: err?.message || 'Unexpected server error while generating resume.',
        });
      }
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/resume/fix') {
    try {
      const body = await readJsonBody(req);
      const userKey = getClientUserKey(req, body.userId);
      const result = await fixResumeIssue({
        resume: body.resume,
        intake: body.intake,
        issueId: body.issueId,
        userInput: body.userInput || '',
        userKey,
      });
      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      if (err instanceof ApiError) {
        sendJson(res, err.status, { ok: false, error: err.message, ...err.details });
      } else {
        sendJson(res, 500, {
          ok: false,
          error: err?.message || 'Failed to apply fix.',
        });
      }
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/resume/score') {
    try {
      const body = await readJsonBody(req);
      if (!body.resume || !body.intake) {
        throw new ApiError(400, 'Both resume and intake fields are required.');
      }
      const atsReport = scoreResume(body.resume, body.intake);
      sendJson(res, 200, { ok: true, atsReport });
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 500;
      sendJson(res, status, { ok: false, error: err?.message || 'Scoring failed.' });
    }
    return true;
  }

  sendJson(res, 404, { ok: false, error: `Unknown API route: ${url}` });
  return true;
}
