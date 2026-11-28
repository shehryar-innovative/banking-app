// Single place for API calls: base URL, bearer token, JSON, and error mapping.
const BASE_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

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

let getToken = () => null;
let onUnauthorized = () => {};

/** Called once by AuthProvider so the client can read the token and react to 401s. */
export function configureApi({ tokenGetter, unauthorizedHandler }) {
  getToken = tokenGetter;
  onUnauthorized = unauthorizedHandler;
}

export async function api(path, { method = 'GET', body, query, signal } = {}) {
  const url = new URL(BASE_URL + path, window.location.origin);
  Object.entries(query ?? {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
  });

  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, signal });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError('Cannot reach the server. Check your connection and try again.');
  }

  const correlationId = res.headers.get('X-Correlation-ID');
  const data = res.status === 204 ? null : await res.json().catch(() => null);

  if (res.ok) return data;

  if (res.status === 401 && token) onUnauthorized(); // session expired or user deactivated
  const fallback = {
    401: 'Your session has expired. Please sign in again.',
    403: 'You do not have access to this page.',
    404: 'Not found.',
  }[res.status] ?? 'Something went wrong. Please try again.';

  throw new ApiError(data?.title ?? fallback, {
    status: res.status,
    fieldErrors: data?.errors ?? {},
    correlationId: data?.correlationId ?? correlationId,
  });
}
