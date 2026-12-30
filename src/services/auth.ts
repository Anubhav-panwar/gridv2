import { extractSessionCookieFromHeaders, request, requestWithMeta, API_BASE } from '../lib/api';

export type ModulePermission = {
  moduleCode: string;
  actions: string[];
  scope: 'own' | 'team' | 'all' | 'none' | string;
};

export type BackendUser = {
  id: string;
  email: string;
  fullName: string;
  roleCode: string;
  employeeId?: string | null;
  modulePermissions?: ModulePermission[];
};

export type Envelope<T> = { data: T };

export type LoginResponse = Partial<BackendUser> & {
  user?: BackendUser;
  csrfToken?: string;
  token?: string;
  accessToken?: string;
  sessionToken?: string;
};

export type UserSession = {
  id: string;
  createdAt: string;
  expiresAt: string;
};

export type ForgotPasswordResponse = {
  accepted: boolean;
  message: string;
};

export type ResetPasswordResponse = {
  reset: boolean;
};

export type ChangePasswordResponse = {
  changed: boolean;
};

export type LogoutResponse = {
  loggedOut: boolean;
};

export type RevokeSessionResponse = {
  revoked: boolean;
};

export async function loginWithPassword(
  email: string,
  password: string,
): Promise<{ data: LoginResponse; sessionCookieToken: string | null }> {
  const { body, headers } = await requestWithMeta<Envelope<LoginResponse> | LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  const data =
    body && typeof body === 'object' && 'data' in body && body.data
      ? body.data
      : (body as LoginResponse);
  return {
    data,
    sessionCookieToken: extractSessionCookieFromHeaders(headers, 'grid_session'),
  };
}

export function logoutSession() {
  return request<Envelope<LogoutResponse>>('/auth/logout', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function fetchCurrentUser(signal?: AbortSignal) {
  return request<Envelope<BackendUser>>('/auth/me', { signal });
}

export function listAuthSessions(signal?: AbortSignal) {
  return request<Envelope<UserSession[]>>('/auth/sessions', { signal });
}

export function revokeAuthSession(sessionId: string) {
  return request<Envelope<RevokeSessionResponse>>(`/auth/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
  });
}

export function requestPasswordForgot(email: string) {
  return request<Envelope<ForgotPasswordResponse>>('/auth/password/forgot', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function confirmPasswordReset(resetToken: string, newPassword: string) {
  return request<Envelope<ResetPasswordResponse>>('/auth/password/reset', {
    method: 'POST',
    body: JSON.stringify({ resetToken, newPassword }),
  });
}

export function changeCurrentPassword(currentPassword: string, newPassword: string) {
  return request<Envelope<ChangePasswordResponse>>('/auth/password/change', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export type AuthConfig = {
  authMode: 'password' | 'zoho_only' | 'hybrid';
  zohoConfigured: boolean;
  passwordLoginEnabled?: boolean;
  allowedDomains: string[];
  webIdleMinutes: number;
};

export function isPasswordLoginEnabled(config?: Partial<AuthConfig> | null): boolean {
  return config?.passwordLoginEnabled === true;
}

export function getAuthConfig(signal?: AbortSignal) {
  return request<{ data?: AuthConfig } | AuthConfig>('/auth/config', { signal })
    .then(res => ({
      data:
        res && typeof res === 'object' && 'data' in res && res.data
          ? res.data
          : (res as AuthConfig),
    }))
    .catch(() => ({
      data: {
        authMode: 'zoho_only' as const,
        zohoConfigured: false,
        passwordLoginEnabled: false,
        allowedDomains: ['clearenergy.ai'],
        webIdleMinutes: 480,
      },
    }));
}

export const APP_CALLBACK_URL = 'gridv2://auth/callback';

/** Returns the full URL to open in WebBrowser for Zoho OAuth (mobile app flow). */
export function getZohoStartUrl(): string {
  return `${API_BASE}/auth/zoho/start?platform=app`;
}

/** Parses `ticket`, `error`, and `domain` from a Zoho callback URL without relying on native URL scheme support. */
export function parseZohoCallbackUrl(rawUrl: string): {
  isCallback: boolean;
  ticket?: string;
  error?: string;
  domain?: string;
} {
  if (!rawUrl || typeof rawUrl !== 'string') return { isCallback: false };
  const withoutHash = rawUrl.split('#')[0];
  const isCallback =
    withoutHash.startsWith(APP_CALLBACK_URL) ||
    /^(?:[a-z][a-z\d+\-.]*):\/\/auth\/callback(?:[/?]|$)/i.test(withoutHash) ||
    withoutHash.includes('/--/auth/callback') ||
    withoutHash.includes('/auth/callback?');
  if (!isCallback) return { isCallback: false };

  const qIdx = withoutHash.indexOf('?');
  if (qIdx < 0) return { isCallback: true };
  const queryStr = withoutHash.slice(qIdx + 1);
  const params: Record<string, string> = {};
  for (const part of queryStr.split('&')) {
    if (!part) continue;
    const eqIdx = part.indexOf('=');
    const k = eqIdx >= 0 ? part.slice(0, eqIdx) : part;
    const v = eqIdx >= 0 ? part.slice(eqIdx + 1) : '';
    try {
      params[decodeURIComponent(k.replace(/\+/g, ' '))] = decodeURIComponent(v.replace(/\+/g, ' '));
    } catch {
      params[k] = v;
    }
  }
  return {
    isCallback: true,
    ticket: params.ticket?.trim() || undefined,
    error: params.error?.trim() || undefined,
    domain: params.domain?.trim() || undefined,
  };
}

export function mapZohoErrorMessage(error?: string, allowedDomain = 'clearenergy.ai'): string {
  if (error === 'cancelled') return 'Sign-in was cancelled.';
  if (error === 'wrong_domain') return `Only @${allowedDomain} Zoho accounts are allowed.`;
  if (error === 'not_added') return 'Your account has not been added to this workspace yet.';
  if (error === 'turned_off') return 'Your Grid access is turned off. Contact your administrator.';
  if (error === 'unverified') return 'Your Zoho email is not verified or organization membership could not be verified.';
  if (error === 'expired') return 'Sign-in session expired. Please try again.';
  return 'Zoho sign-in failed. Please try again.';
}

/** Exchanges a one-time Zoho ticket (from deep link callback) for a session token. */
export async function exchangeAppTicket(ticket: string) {
  let device = null;
  try {
    const mod = await import('../lib/deviceIdentity');
    device = await mod.getDeviceIdentity().catch(() => null);
  } catch {
    device = null;
  }
  return request<{ data: { token: string; csrfToken: string } }>('/auth/app/exchange', {
    method: 'POST',
    body: JSON.stringify({ ticket, ...(device ? { device } : {}) }),
  });
}
