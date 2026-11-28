// Single place for API calls: base URL, bearer token, JSON, timeout and error mapping.
const BASE_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:5276').replace(/\/$/, '');
const TIMEOUT_MS = 15000;

/** Error with the server's user-facing message, field errors and correlation ID for support. */
export class ApiError extends Error {
  constructor(message, { status = 0, fieldErrors = {}, correlationId = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.correlationId = correlationId;
  }
}

let token = null;
let onUnauthorized = () => {};
const getToken = () => token;

/** Set by AuthProvider before the session state changes, so the first request after sign-in has the token. */
export function setApiToken(value) {
  token = value;
}

export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

export async function api(path, { method = 'GET', body, query } = {}) {
  const qs = Object.entries(query ?? {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  const url = `${BASE_URL}${path}${qs ? `?${qs}` : ''}`;

  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, signal: ctrl.signal });
  } catch {
    throw new ApiError('Cannot reach the bank. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
  }

  const correlationId = res.headers.get('X-Correlation-ID');
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.ok) return data;

  if (res.status === 401 && token) onUnauthorized(); // session expired or user deactivated
  const fallback = {
    401: 'Your session has expired. Please sign in again.',
    403: 'You do not have access to this.',
    404: 'Not found.',
  }[res.status] ?? 'Something went wrong. Please try again.';

  throw new ApiError(data?.title ?? fallback, {
    status: res.status,
    fieldErrors: data?.errors ?? {},
    correlationId: data?.correlationId ?? correlationId,
  });
}

/** Server field errors use PascalCase keys ("ToAccountNumber"); map them to camelCase form keys. */
export function fieldErrorsOf(err) {
  const out = {};
  Object.entries(err?.fieldErrors ?? {}).forEach(([k, msgs]) => {
    const key = k.replace(/^\$\./, '');
    out[key.charAt(0).toLowerCase() + key.slice(1)] = Array.isArray(msgs) ? msgs[0] : String(msgs);
  });
  return out;
}
