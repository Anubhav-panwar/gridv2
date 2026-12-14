import * as SecureStore from 'expo-secure-store';

const configuredBase = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:4000/api/v1';
// Local web development needs the same host as the page for the backend's SameSite cookie.
export const API_BASE = (() => {
  if (typeof document === 'undefined' || !['localhost', '127.0.0.1'].includes(window.location.hostname)) return configuredBase;
  try { const url = new URL(configuredBase); url.hostname = window.location.hostname; return url.toString().replace(/\/$/, ''); }
  catch { return configuredBase; }
})();
export const CSRF_KEY = 'grid_session_csrf';
let csrfToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setUnauthorizedHandler(handler: () => void) { onUnauthorized = handler; }

export async function setCsrfToken(value: string | null) {
  csrfToken = value;
  try {
    if (typeof document !== 'undefined') {
      if (value) sessionStorage.setItem(CSRF_KEY, value);
      else sessionStorage.removeItem(CSRF_KEY);
      return;
    }
    if (value) await SecureStore.setItemAsync(CSRF_KEY, value);
    else await SecureStore.deleteItemAsync(CSRF_KEY);
  } catch { /* If storage is unavailable, this session remains in memory only. */ }
}

export async function restoreCsrfToken() {
  try { csrfToken = typeof document !== 'undefined' ? sessionStorage.getItem(CSRF_KEY) : await SecureStore.getItemAsync(CSRF_KEY); } catch { csrfToken = null; }
  return csrfToken;
}

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) { super(message); }
}

export async function request<T>(path: string, options: RequestInit = {}, _legacyToken?: string): Promise<T> {
  if (__DEV__) {
    const { usePreviewStore } = await import('../mocks/preview-store');
    if (usePreviewStore.getState().isPreview) {
      const { mockRequest } = await import('../mocks/handlers');
      return mockRequest(path, options) as Promise<T>;
    }
  }
  const headers = new Headers(options.headers);
  const sessionAtStart = csrfToken;
  if (options.body && !(typeof FormData !== 'undefined' && options.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const method = (options.method ?? 'GET').toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && csrfToken) headers.set('X-CSRF-Token', csrfToken);
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (options.signal?.aborted) controller.abort();
  else options.signal?.addEventListener('abort', onAbort);
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`${API_BASE}${path}`, { ...options, headers, credentials: 'include', signal: controller.signal });
    if (!response.ok) {
      const body = await response.json().catch(() => null) as { message?: string; error?: { message?: string | string[] } } | null;
      const message = body?.error?.message ?? body?.message;
      // Public login and password endpoints may return 401 for bad credentials, not an expired session.
      if (response.status === 401 && sessionAtStart && sessionAtStart === csrfToken && !path.startsWith('/auth/password/') && path !== '/auth/login' && path !== '/auth/logout') onUnauthorized?.();
      throw new ApiError(Array.isArray(message) ? message.join(', ') : message ?? `Request failed (${response.status}).`, response.status);
    }
    if (response.status === 204) return undefined as T;
    return await response.json() as T;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onAbort);
  }
}
