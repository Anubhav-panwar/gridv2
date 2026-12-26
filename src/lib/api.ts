import * as SecureStore from 'expo-secure-store';

const DEFAULT_API_BASE = 'https://gridv2api.clearenergy.ai/api/v1';

// Local web development needs the same host as the page for a local backend's SameSite cookie.
// Never rewrite a remote API host such as gridv2api.clearenergy.ai.
export function resolveApiBase(
  configured = process.env.EXPO_PUBLIC_API_URL ?? DEFAULT_API_BASE,
  webHostname = typeof document !== 'undefined' ? window.location.hostname : undefined,
): string {
  const normalized = configured.replace(/\/$/, '');
  if (!webHostname || !['localhost', '127.0.0.1'].includes(webHostname)) return normalized;
  try {
    const url = new URL(normalized);
    if (['localhost', '127.0.0.1', '10.0.2.2'].includes(url.hostname)) {
      url.hostname = webHostname;
      return url.toString().replace(/\/$/, '');
    }
    return normalized;
  } catch { return normalized; }
}

export const API_BASE = resolveApiBase();
export const CSRF_KEY = 'grid_session_csrf';
export const SESSION_TOKEN_KEY = 'grid_session_token';
let csrfToken: string | null = null;
let bearerToken: string | null = null;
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

export async function setBearerToken(value: string | null) {
  bearerToken = value;
  try {
    if (typeof document !== 'undefined') return; // web uses cookies only
    if (value) await SecureStore.setItemAsync(SESSION_TOKEN_KEY, value);
    else await SecureStore.deleteItemAsync(SESSION_TOKEN_KEY);
  } catch {}
}

export async function restoreBearerToken() {
  try { bearerToken = typeof document !== 'undefined' ? null : await SecureStore.getItemAsync(SESSION_TOKEN_KEY); } catch { bearerToken = null; }
  return bearerToken;
}

export function getBearerTokenSync(): string | null {
  return bearerToken && bearerToken !== csrfToken ? bearerToken : null;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
    public readonly fields?: unknown,
  ) { super(message); }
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
  const bearerAtStart = bearerToken;
  if (options.body && !(typeof FormData !== 'undefined' && options.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const method = (options.method ?? 'GET').toUpperCase();
  if (bearerToken && bearerToken !== csrfToken && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${bearerToken}`);
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && csrfToken) headers.set('X-CSRF-Token', csrfToken);
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (options.signal?.aborted) controller.abort();
  else options.signal?.addEventListener('abort', onAbort);
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`${API_BASE}${path}`, { ...options, headers, credentials: 'include', signal: controller.signal });
    if (!response.ok) {
      const body = await response.json().catch(() => null) as { message?: string; error?: { code?: string; message?: string | string[]; fields?: unknown } } | null;
      const message = body?.error?.message ?? body?.message;
      // Public login and password endpoints may return 401 for bad credentials, not an expired session.
      const hadActiveSession = (sessionAtStart && sessionAtStart === csrfToken) || (bearerAtStart && bearerAtStart === bearerToken);
      if (response.status === 401 && hadActiveSession && !path.startsWith('/auth/password/') && path !== '/auth/login' && path !== '/auth/logout') onUnauthorized?.();
      throw new ApiError(
        Array.isArray(message) ? message.join(', ') : message ?? `Request failed (${response.status}).`,
        response.status,
        body?.error?.code,
        body?.error?.fields,
      );
    }
    if (response.status === 204) return undefined as T;
    return await response.json() as T;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError' && !options.signal?.aborted) {
      throw new Error('Request timed out. Check your internet connection and try again.');
    }
    throw error;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onAbort);
  }
}
