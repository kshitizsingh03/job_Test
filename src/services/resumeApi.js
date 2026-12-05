/**
 * Frontend service communicating with the backend /api/resume/* endpoints.
 * All LLM secrets remain strictly on the backend in .env.
 */

export const MAX_UPLOAD_PDF_BYTES = 2 * 1024 * 1024; // 2 MB

export class ResumeApiError extends Error {
  constructor(message, status = 500, retryAfterSec = 0) {
    super(message);
    this.status = status;
    this.retryAfterSec = retryAfterSec;
  }
}

export async function importResumePdf(file) {
  if (!file) {
    throw new ResumeApiError('Please select a PDF file to upload.', 400);
  }
  const isPdfType =
    file.type === 'application/pdf' || file.name?.toLowerCase().endsWith('.pdf');
  if (!isPdfType) {
    throw new ResumeApiError('Only PDF files (.pdf) are allowed.', 400);
  }
  if (file.size > MAX_UPLOAD_PDF_BYTES) {
    throw new ResumeApiError('PDF file must be 2 MB or smaller.', 413);
  }

  const formData = new FormData();
  formData.append('file', file);

  let response;
  try {
    response = await fetch('/api/resume/import', {
      method: 'POST',
      body: formData,
    });
  } catch {
    throw new ResumeApiError(
      'Unable to reach the resume backend. Make sure the server is running.',
      503
    );
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new ResumeApiError('Server returned an unexpected non-JSON response.', response.status);
  }

  if (!response.ok || !data?.ok) {
    throw new ResumeApiError(
      data?.error || "We couldn't read this PDF. Please fill the form manually.",
      response.status
    );
  }

  return {
    intake: data.intake,
    importedFields: data.importedFields || [],
    meta: data.meta || {},
  };
}

export async function generateResumeWithAI(intake, userId = 'student-default') {
  let response;
  try {
    response = await fetch('/api/resume/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ intake, userId }),
    });
  } catch {
    throw new ResumeApiError(
      'Unable to reach the resume backend. Make sure the dev/API server is running.',
      503
    );
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new ResumeApiError('Server returned an unexpected non-JSON response.', response.status);
  }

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
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resume, intake, issueId, userInput, userId }),
    });
  } catch {
    throw new ResumeApiError(
      'Unable to reach the resume backend. Make sure the server is running.',
      503
    );
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new ResumeApiError('Server returned an unexpected non-JSON response.', response.status);
  }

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
      headers: { 'Content-Type': 'application/json' },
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
