import {campus,apiHeaders} from './campus.js';
let memoryCsrfToken = '';

export function setCsrfToken(token) {
  memoryCsrfToken = String(token || '');
}

export function getCsrfToken() {
  if (memoryCsrfToken) return memoryCsrfToken;
  try {
    const match = document.cookie.match(new RegExp('(?:^|;\\s*)jr_csrf'+(campus==='main'?'':'_'+campus)+'=([^;]+)'));
    return match ? decodeURIComponent(match[1]) : '';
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
