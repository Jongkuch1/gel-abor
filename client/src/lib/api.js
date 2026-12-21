/* Small fetch client. Adds the JWT, renews it from X-Session-Token and turns errors into ApiError. */

const TOKEN_KEY = 'gelabor.token';
export const LOGOUT_EVENT = 'gelabor:logout';

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'error', body = null } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage can be blocked; the session then lasts until the tab closes.
  }
}

/**
 * api('/reports', { method: 'POST', body: {...} })   JSON body
 * api('/reports', { method: 'POST', form: formData }) multipart body
 */
export async function api(path, { method = 'GET', body, form, signal, raw = false } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: payload, signal });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError('No connection. Check your network and try again.', { code: 'network' });
  }

  const renewed = res.headers.get('X-Session-Token');
  if (renewed) setToken(renewed);

  if (res.status === 401 && token) {
    setToken(null);
    window.dispatchEvent(new Event(LOGOUT_EVENT));
  }

  if (raw && res.ok) return res;
  const type = res.headers.get('Content-Type') || '';
  const data = type.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) {
    const message = (data && data.message) || `Request failed (${res.status})`;
    throw new ApiError(message, { status: res.status, code: (data && data.error) || 'error', body: data });
  }
  return data;
}
