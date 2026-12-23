import { request, API_BASE } from '../lib/api';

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

export type LoginResponse = {
  user: BackendUser;
  csrfToken: string;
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

export function loginWithPassword(email: string, password: string) {
  return request<Envelope<LoginResponse>>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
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
  allowedDomains: string[];
  webIdleMinutes: number;
};

export function getAuthConfig(signal?: AbortSignal) {
  return request<{ data: AuthConfig }>('/auth/config', { signal }).catch(
    () => ({
      data: {
        authMode: 'zoho_only' as const,
        zohoConfigured: false,
        allowedDomains: ['clearenergy.ai'],
        webIdleMinutes: 480,
      },
    }),
  );
}

/** Returns the full URL to open in WebBrowser for Zoho OAuth (mobile app flow). */
export function getZohoStartUrl(): string {
  return `${API_BASE}/auth/zoho/start?platform=app`;
}

/** Exchanges a one-time Zoho ticket (from deep link callback) for a session token. */
export function exchangeAppTicket(ticket: string) {
  return request<{ data: { token: string; csrfToken: string } }>('/auth/app/exchange', {
    method: 'POST',
    body: JSON.stringify({ ticket }),
  });
}
