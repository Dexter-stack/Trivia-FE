// Minimal JSON client for the Laravel API.
import { getToken } from './token';

export class ApiError extends Error {
  /**
   * @param {string} message  human readable, safe to show in the UI
   * @param {number} status   HTTP status, or 0 for network/timeout/config problems
   * @param {object} [errors] Laravel validation errors (422), keyed by field
   * @param {string} [code]   machine-readable reason, e.g. "account_required"
   * @param {object} [data]   the whole error body (e.g. a changed `price`)
   */
  constructor(message, status, errors = undefined, code = undefined, data = undefined) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
    this.code = code;
    this.data = data;
  }
}

const FALLBACK_MESSAGES = {
  401: 'Your session has expired. Please log in again.',
  403: 'You are not allowed to do that.',
  404: 'Not found.',
  409: 'That was already done.',
  419: 'Your session has expired. Please log in again.',
  429: 'Too many attempts. Slow down a little.',
};

const DEFAULT_TIMEOUT_MS = 10_000;

// Called when an authenticated request gets a 401 (expired or revoked token),
// or a 403 account_suspended (with reason 'suspended').
let unauthorizedHandler = null;
export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

/** A 403 for a guest on an account-only feature (e.g. the leaderboard). */
export const isAccountRequired = (err) => err?.code === 'account_required';

export function apiBaseUrl() {
  return import.meta.env.VITE_API_URL || '';
}

/**
 * @returns {Promise<any>} parsed JSON body (or null for an empty response)
 * @throws {ApiError}
 */
export async function apiRequest(
  path,
  {
    method = 'GET',
    body,
    token = getToken(),
    baseUrl = apiBaseUrl(),
    fetchImpl = globalThis.fetch,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  } = {},
) {
  const root = (baseUrl || '').replace(/\/+$/, '');
  if (!root) throw new ApiError('VITE_API_URL is not set.', 0);

  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetchImpl(`${root}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    const timedOut = err?.name === 'AbortError';
    throw new ApiError(
      timedOut ? 'The server took too long to respond.' : 'Could not reach the server. Check your connection.',
      0,
    );
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const message =
      data?.message || FALLBACK_MESSAGES[response.status] || `Server error (${response.status}).`;
    if (response.status === 401 && token) unauthorizedHandler?.();
    // Suspended by an admin: signed out everywhere, with a notice.
    if (response.status === 403 && data?.code === 'account_suspended' && token) unauthorizedHandler?.('suspended');
    throw new ApiError(message, response.status, data?.errors, data?.code, data ?? undefined);
  }

  return data;
}
