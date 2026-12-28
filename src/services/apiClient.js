import {campus,apiHeaders,portal} from './campus.js';
const memoryCsrfToken = new Map();

export function setCsrfToken(token) {
  memoryCsrfToken.set(portal(),String(token||''));
}

export function getCsrfToken() {
  const key=portal();
  try {
    const match = document.cookie.match(new RegExp('(?:^|;\\s*)jr_csrf_'+key+'_'+campus+'=([^;]+)'));
    return match ? decodeURIComponent(match[1]) : memoryCsrfToken.get(key)||'';
  } catch {
    return '';
  }
}

export class ApiClientError extends Error {
  constructor(message, status = 500, data = null) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function apiFetch(url, options = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  const headers = { ...apiHeaders, ...(options.headers || {}) };

  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (!isFormData && options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (method !== 'GET' && method !== 'HEAD') {
    const csrf = getCsrfToken();
    if (csrf) {
      headers['X-CSRF-Token'] = csrf;
    }
  }

  let res;
  try {
    res = await fetch(url, {
      ...options,
      method,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new ApiClientError('Unable to reach server. Check your connection and try again.', 503);
  }

  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new ApiClientError(`Server returned non-JSON response (HTTP ${res.status}).`, res.status);
  }

  if (data?.csrfToken) {
    setCsrfToken(data.csrfToken);
  }

  if (!res.ok || data?.ok === false) {
    throw new ApiClientError(
      data?.error || `Request failed (HTTP ${res.status}).`,
      res.status,
      data
    );
  }

  return data;
}
