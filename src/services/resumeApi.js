import {apiHeaders} from './campus.js';
/**
 * Frontend service communicating with the backend /api/resume/* endpoints.
 * All LLM secrets remain strictly on the backend in environment variables.
 */

import { getCsrfToken } from './apiClient.js';

export const MAX_UPLOAD_PDF_BYTES = 2 * 1024 * 1024; // 2 MB

function authHeaders(extra = {}) {
  extra={...extra,...apiHeaders};
  const csrf = getCsrfToken();
  return csrf ? { ...extra, 'X-CSRF-Token': csrf } : extra;
}

export class ResumeApiError extends Error {
  constructor(message, status = 500, retryAfterSec = 0) {
    super(message);
    this.status = status;
    this.retryAfterSec = retryAfterSec;
  }
}

async function parseJsonResponse(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new ResumeApiError(
      `Resume API returned non-JSON response (HTTP ${response.status}). Make sure /api/resume/* backend routes are deployed.`,
      response.status
    );
  }
}

export async function importResumePdf(file) {
  if (!file) {
    throw new ResumeApiError('Please select a PDF file to upload.', 400);
  }
  const isPdfType =
    file.type === 'application/pdf' || file.name?.toLowerCase().endsWith('.pdf');
  if (!isPdfType) {
    throw new ResumeApiError('Not a PDF. Please upload a valid .pdf file.', 400);
  }
  if (file.size > MAX_UPLOAD_PDF_BYTES) {
    throw new ResumeApiError('File too large. Maximum PDF size is 2 MB.', 413);
  }

  const formData = new FormData();
  formData.append('file', file);

  let response;
  try {
    response = await fetch('/api/resume/import', {
      method: 'POST',
      headers: authHeaders(),
      credentials: 'include',
      body: formData,
    });
  } catch {
    throw new ResumeApiError(
      'Unable to reach the resume backend. Make sure the server is running.',
      503
    );
  }

  const data = await parseJsonResponse(response);

  if (!response.ok || !data?.ok) {
    throw new ResumeApiError(
      data?.error || "We couldn't read this PDF. Please fill the form manually.",
      response.status
    );
  }

  return {
    intake: data.intake,
    atsReport: data.atsReport,
    importedFields: data.importedFields || [],
    meta: data.meta || {},
  };
}

export async function generateResumeWithAI(intake, userId = 'student-default', regenerate = false) {
  let response;
  try {
    response = await fetch('/api/resume/generate', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      credentials: 'include',
      body: JSON.stringify({ intake, userId, regenerate }),
    });
  } catch {
    throw new ResumeApiError(
      'Unable to reach the resume backend. Make sure the dev/API server is running.',
      503
    );
  }

  const data = await parseJsonResponse(response);

  if (!response.ok || !data?.ok) {
    throw new ResumeApiError(
      data?.error || `Resume generation failed (HTTP ${response.status}).`,
      response.status,
      data?.retryAfterSec || 0
    );
  }

  return {
    resume: data.resume,
    atsReport: data.atsReport,
    changesSummary: data.changesSummary || data.resume?.changesSummary || [],
    meta: data.meta,
  };
}

export async function fixResumeIssueApi({
  resume,
  intake,
  issueId,
  userInput = '',
  userId = 'student-default',
}) {
  let response;
  try {
    response = await fetch('/api/resume/fix', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      credentials: 'include',
      body: JSON.stringify({ resume, intake, issueId, userInput, userId }),
    });
  } catch {
    throw new ResumeApiError(
      'Unable to reach the resume backend. Make sure the server is running.',
      503
    );
  }

  const data = await parseJsonResponse(response);

  if (!response.ok || !data?.ok) {
    throw new ResumeApiError(
      data?.error || `Fix failed (HTTP ${response.status}).`,
      response.status,
      data?.retryAfterSec || 0
    );
  }

  return {
    resume: data.resume,
    atsReport: data.atsReport,
    meta: data.meta || {},
  };
}

export async function scoreResumeLocally(resume, intake) {
  try {
    const response = await fetch('/api/resume/score', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      credentials: 'include',
      body: JSON.stringify({ resume, intake }),
    });
    const data = await response.json();
    if (response.ok && data?.ok) {
      return data.atsReport;
    }
  } catch {
    // Non-blocking fallback
  }
  return null;
}
