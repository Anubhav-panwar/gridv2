jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
import * as SecureStore from 'expo-secure-store';
import { useAuthStore } from '../src/auth/store';
import { hasModuleAccess } from '../src/auth/roles';
import {
  ANDROID_CHROME_USER_AGENT,
  parseWebPortalFallbackUrl,
  shouldUseEmbeddedWebViewForZoho,
} from '../src/auth/zoho-runtime';
import {
  changeCurrentPassword,
  confirmPasswordReset,
  getAuthConfig,
  getZohoStartUrl,
  isPasswordLoginEnabled,
  listAuthSessions,
  mapZohoErrorMessage,
  parseZohoCallbackUrl,
  requestPasswordForgot,
  revokeAuthSession,
} from '../src/services/auth';
import { CSRF_KEY, SESSION_TOKEN_KEY, request, resolveApiBase, setBearerToken, setCsrfToken } from '../src/lib/api';

const user = { id: 'u1', email: 'admin@example.test', fullName: 'Admin User', roleCode: 'Admin' };
const response = (body: unknown, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body } as Response);
beforeEach(async () => {
  jest.clearAllMocks();
  (SecureStore.setItemAsync as jest.Mock).mockResolvedValue(undefined);
  (SecureStore.deleteItemAsync as jest.Mock).mockResolvedValue(undefined);
  (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
  await setBearerToken(null);
  await setCsrfToken(null);
  useAuthStore.setState({ user: null, permissions: [], accessToken: null, isLoading: false, error: '' });
});
test('login adapts the backend session response and sends cookie credentials', async () => {
  global.fetch = jest.fn().mockResolvedValueOnce(response({ data: { user, csrfToken: 'csrf-value' } })).mockResolvedValueOnce(response({ data: user }));
  await useAuthStore.getState().signIn(user.email, 'password1');
  expect(useAuthStore.getState().user).toEqual({ id: 'u1', email: user.email, displayName: user.fullName, employeeId: null, role: { key: 'ADMIN', name: 'Admin' } });
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(CSRF_KEY, 'csrf-value');
  expect((global.fetch as jest.Mock).mock.calls[0][1].credentials).toBe('include');
});
test('nested backend errors are shown on login failure', async () => {
  global.fetch = jest.fn().mockResolvedValue(response({ error: { message: 'Invalid credentials' } }, 401));
  await expect(useAuthStore.getState().signIn(user.email, 'bad')).rejects.toThrow('Invalid credentials');
  expect(useAuthStore.getState().user).toBeNull();
});
test('restores from a stored CSRF token and the current-user endpoint', async () => {
  (SecureStore.getItemAsync as jest.Mock).mockResolvedValue('csrf-value');
  global.fetch = jest.fn().mockResolvedValue(response({ data: user }));
  await useAuthStore.getState().restoreSession();
  expect(useAuthStore.getState().user?.id).toBe(user.id);
  expect((global.fetch as jest.Mock).mock.calls[0][0]).toContain('/auth/me');
});
test('CSRF is sent for writes, cookies are included and no bearer token is fabricated', async () => {
  await setCsrfToken('csrf-value');
  global.fetch = jest.fn().mockResolvedValue(response({ data: {} }));
  await request('/tasks', { method: 'POST', body: '{}' }, 'cookie-session');
  const options = (global.fetch as jest.Mock).mock.calls[0][1];
  expect(options.headers.get('X-CSRF-Token')).toBe('csrf-value');
  expect(options.headers.get('Authorization')).toBeNull();
  expect(options.credentials).toBe('include');
});
test('logout clears local state and the CSRF token even if the request fails', async () => {
  await setCsrfToken('csrf-value');
  useAuthStore.setState({ user: { id: user.id, email: user.email, displayName: user.fullName, role: { key: 'ADMIN', name: 'Admin' } }, accessToken: 'cookie-session' });
  global.fetch = jest.fn().mockRejectedValue(new Error('offline'));
  await useAuthStore.getState().signOut();
  expect(useAuthStore.getState().user).toBeNull();
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(CSRF_KEY);
});
test('a 401 on an authenticated request clears the session and cached state', async () => {
  await setCsrfToken('current-csrf');
  useAuthStore.setState({ user: { id: user.id, email: user.email, displayName: user.fullName, role: { key: 'ADMIN', name: 'Admin' } }, accessToken: 'cookie-session' });
  global.fetch = jest.fn().mockResolvedValue(response({ error: { message: 'Unauthorized' } }, 401));
  await expect(request('/today')).rejects.toThrow('Unauthorized');
  expect(useAuthStore.getState().user).toBeNull();
  expect(useAuthStore.getState().error).toMatch(/session has expired/i);
});
test('a failed password change does not sign out the current session', async () => {
  await setCsrfToken('current-csrf');
  useAuthStore.setState({ user: { id: user.id, email: user.email, displayName: user.fullName, role: { key: 'ADMIN', name: 'Admin' } }, accessToken: 'cookie-session' });
  global.fetch = jest.fn().mockResolvedValue(response({ error: { message: 'Current password is incorrect' } }, 401));
  await expect(request('/auth/password/change', { method: 'POST', body: '{}' })).rejects.toThrow('Current password is incorrect');
  expect(useAuthStore.getState().user?.id).toBe(user.id);
});
test('resolveApiBase preserves remote API URLs on localhost web and aligns local hosts', () => {
  expect(resolveApiBase('https://gridv2api.clearenergy.ai/api/v1/', 'localhost')).toBe('https://gridv2api.clearenergy.ai/api/v1');
  expect(resolveApiBase('http://127.0.0.1:4000/api/v1/', 'localhost')).toBe('http://localhost:4000/api/v1');
});
test('modulePermissions from /auth/me are stored and checked via hasModuleAccess', async () => {
  const member = {
    id: 'u2',
    email: 'member@example.test',
    fullName: 'Field Member',
    roleCode: 'Member',
    modulePermissions: [{ moduleCode: 'leads', actions: ['read', 'write'], scope: 'own' }],
  };
  global.fetch = jest.fn()
    .mockResolvedValueOnce(response({ data: { user: member, csrfToken: 'csrf-2' } }))
    .mockResolvedValueOnce(response({ data: member }));
  await useAuthStore.getState().signIn(member.email, 'password1');
  const state = useAuthStore.getState();
  expect(state.permissions).toEqual(member.modulePermissions);
  expect(hasModuleAccess(state.permissions, state.user!.role.key, 'leads', 'write')).toBe(true);
  expect(hasModuleAccess(state.permissions, state.user!.role.key, 'leads', 'delete')).toBe(false);
  expect(hasModuleAccess([], 'ADMIN', 'settings', 'write')).toBe(true);
});
test('forgot password, reset password, sessions, revoke, and change password call exact endpoints', async () => {
  global.fetch = jest.fn().mockResolvedValue(response({ data: { accepted: true, message: 'Queued' } }));
  const forgot = await requestPasswordForgot('user@example.test');
  expect(forgot.data.accepted).toBe(true);
  expect((global.fetch as jest.Mock).mock.calls[0][0]).toContain('/auth/password/forgot');

  global.fetch = jest.fn().mockResolvedValue(response({ data: { reset: true } }));
  await confirmPasswordReset('tok123', 'newpass123');
  expect((global.fetch as jest.Mock).mock.calls[0][0]).toContain('/auth/password/reset');

  await setCsrfToken('csrf-live');
  global.fetch = jest.fn().mockResolvedValue(response({ data: [{ id: 's1', createdAt: '2026-12-15T10:00:00Z', expiresAt: '2026-12-15T18:00:00Z' }] }));
  const sessions = await listAuthSessions();
  expect(sessions.data).toHaveLength(1);
  expect((global.fetch as jest.Mock).mock.calls[0][0]).toContain('/auth/sessions');

  global.fetch = jest.fn().mockResolvedValue(response({ data: { revoked: true } }));
  await revokeAuthSession('s1');
  const revokeCall = (global.fetch as jest.Mock).mock.calls[0];
  expect(revokeCall[0]).toContain('/auth/sessions/s1');
  expect(revokeCall[1].method).toBe('DELETE');
  expect(revokeCall[1].headers.get('X-CSRF-Token')).toBe('csrf-live');

  global.fetch = jest.fn().mockResolvedValue(response({ data: { changed: true } }));
  await changeCurrentPassword('oldpass123', 'newpass123');
  const changeCall = (global.fetch as jest.Mock).mock.calls[0];
  expect(changeCall[0]).toContain('/auth/password/change');
  expect(changeCall[1].headers.get('X-CSRF-Token')).toBe('csrf-live');

  await useAuthStore.getState().clearSessionAfterPasswordChange();
  expect(useAuthStore.getState().user).toBeNull();
  expect(useAuthStore.getState().permissions).toEqual([]);
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(CSRF_KEY);
});

test('Zoho ticket sign-in isolates Bearer token, restores cleanly, and clears both tokens on 401/logout', async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce(response({ data: { token: 'zoho-bearer-1', csrfToken: 'zoho-csrf-1' } }))
    .mockResolvedValueOnce(response({ data: user }));
  await useAuthStore.getState().signInWithZohoTicket('ticket-123');
  expect(useAuthStore.getState().user?.id).toBe(user.id);
  expect(useAuthStore.getState().accessToken).toBe('zoho-bearer-1');
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(SESSION_TOKEN_KEY, 'zoho-bearer-1');
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(CSRF_KEY, 'zoho-csrf-1');

  // Verify Bearer + CSRF are sent on write
  global.fetch = jest.fn().mockResolvedValue(response({ data: {} }));
  await request('/tasks', { method: 'POST', body: '{}' });
  const writeOpts = (global.fetch as jest.Mock).mock.calls[0][1];
  expect(writeOpts.headers.get('Authorization')).toBe('Bearer zoho-bearer-1');
  expect(writeOpts.headers.get('X-CSRF-Token')).toBe('zoho-csrf-1');

  // 401 clears both Bearer and CSRF tokens
  global.fetch = jest.fn().mockResolvedValue(response({ error: { message: 'Unauthorized' } }, 401));
  await expect(request('/today')).rejects.toThrow('Unauthorized');
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(SESSION_TOKEN_KEY);
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(CSRF_KEY);
  expect(useAuthStore.getState().accessToken).toBeNull();
});

test('restoreSession never sends CSRF token as Bearer token and defaults offline authConfig to zoho_only', async () => {
  (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
    key === CSRF_KEY ? 'same-csrf-val' : key === SESSION_TOKEN_KEY ? 'same-csrf-val' : null,
  );
  global.fetch = jest.fn().mockResolvedValue(response({ data: user }));
  await useAuthStore.getState().restoreSession();
  expect(useAuthStore.getState().accessToken).toBe('cookie-session');
  const meCallOpts = (global.fetch as jest.Mock).mock.calls[0][1];
  expect(meCallOpts.headers.get('Authorization')).toBeNull();

  global.fetch = jest.fn().mockRejectedValue(new Error('network down'));
  const cfg = await getAuthConfig();
  expect(cfg.data.authMode).toBe('zoho_only');
  expect(getZohoStartUrl()).toContain('/auth/zoho/start?platform=app');
});

test('parseZohoCallbackUrl parses custom scheme, Expo Go URLs, and Zoho error messages', () => {
  expect(parseZohoCallbackUrl('gridv2://auth/callback?ticket=abc%2B123')).toEqual({
    isCallback: true,
    ticket: 'abc+123',
    error: undefined,
    domain: undefined,
  });
  expect(parseZohoCallbackUrl('exp://192.168.1.5:8081/--/auth/callback?error=wrong_domain&domain=gmail.com')).toEqual({
    isCallback: true,
    ticket: undefined,
    error: 'wrong_domain',
    domain: 'gmail.com',
  });
  expect(parseZohoCallbackUrl('https://directory.zoho.in/login')).toEqual({ isCallback: false });
  expect(mapZohoErrorMessage('wrong_domain', 'clearenergy.ai')).toContain('@clearenergy.ai');
  expect(mapZohoErrorMessage('cancelled')).toBe('Sign-in was cancelled.');
});

test('signInWithZohoTicket deduplicates concurrent and duplicate single-use ticket callbacks', async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce(response({ data: { token: 'zoho-dedup-tok', csrfToken: 'zoho-dedup-csrf' } }))
    .mockResolvedValueOnce(response({ data: user }));

  await Promise.all([
    useAuthStore.getState().signInWithZohoTicket('single-use-ticket-1'),
    useAuthStore.getState().signInWithZohoTicket('single-use-ticket-1'),
  ]);
  // Sequential repeat callback with same ticket must also reuse the active session without hitting /auth/app/exchange again
  await useAuthStore.getState().signInWithZohoTicket('single-use-ticket-1');

  expect(global.fetch).toHaveBeenCalledTimes(2);
  expect(useAuthStore.getState().user?.id).toBe(user.id);
  expect(useAuthStore.getState().accessToken).toBe('zoho-dedup-tok');
});

test('shouldUseEmbeddedWebViewForZoho keeps Android inside in-app WebView and preserves iOS AuthSession', () => {
  expect(ANDROID_CHROME_USER_AGENT).not.toContain('; wv');

  // iOS keeps ASWebAuthenticationSession (works even inside Expo Go)
  expect(
    shouldUseEmbeddedWebViewForZoho({
      platform: 'ios',
      appOwnership: 'expo',
      executionEnvironment: 'storeClient',
      hasExpoGoConfig: true,
      canHandleCallbackUrl: false,
    }),
  ).toBe(false);

  // Android always uses the embedded WebView (Expo Go, dev-client, and standalone APKs)
  expect(
    shouldUseEmbeddedWebViewForZoho({
      platform: 'android',
      appOwnership: 'expo',
      executionEnvironment: 'storeClient',
      hasExpoGoConfig: true,
      canHandleCallbackUrl: false,
    }),
  ).toBe(true);

  expect(
    shouldUseEmbeddedWebViewForZoho({
      platform: 'android',
      appOwnership: null,
      executionEnvironment: 'standalone',
      hasExpoGoConfig: false,
      canHandleCallbackUrl: true,
    }),
  ).toBe(true);
});

test('parseWebPortalFallbackUrl detects Grid web portal redirects and ignores Zoho/API URLs', () => {
  expect(
    parseWebPortalFallbackUrl('https://gridv2.clearenergy.ai/login?error=expired&domain=clearenergy.ai'),
  ).toEqual({
    isWebFallback: true,
    error: 'expired',
    domain: 'clearenergy.ai',
  });
  expect(parseWebPortalFallbackUrl('https://gridv2.clearenergy.ai/today')).toEqual({
    isWebFallback: true,
    error: undefined,
    domain: undefined,
  });
  expect(parseWebPortalFallbackUrl('https://gridv2.com/')).toEqual({
    isWebFallback: true,
    error: undefined,
    domain: undefined,
  });
  expect(parseWebPortalFallbackUrl('https://gridv2api.clearenergy.ai/api/v1/auth/zoho/start?platform=app')).toEqual({
    isWebFallback: false,
  });
  expect(parseWebPortalFallbackUrl('https://accounts.zoho.in/signin')).toEqual({
    isWebFallback: false,
  });
});

test('getAuthConfig and isPasswordLoginEnabled respect opt-in passwordLoginEnabled flag', async () => {
  global.fetch = jest.fn().mockResolvedValueOnce(
    response({
      data: {
        authMode: 'hybrid',
        zohoConfigured: true,
        passwordLoginEnabled: true,
        allowedDomains: ['clearenergy.ai'],
        webIdleMinutes: 480,
      },
    }),
  );
  const enabledCfg = await getAuthConfig();
  expect((global.fetch as jest.Mock).mock.calls[0][0]).toContain('/auth/config');
  expect(enabledCfg.data.passwordLoginEnabled).toBe(true);
  expect(isPasswordLoginEnabled(enabledCfg.data)).toBe(true);

  global.fetch = jest.fn().mockResolvedValueOnce(
    response({
      data: {
        authMode: 'zoho_only',
        zohoConfigured: true,
        passwordLoginEnabled: false,
        allowedDomains: ['clearenergy.ai'],
        webIdleMinutes: 480,
      },
    }),
  );
  const disabledCfg = await getAuthConfig();
  expect(isPasswordLoginEnabled(disabledCfg.data)).toBe(false);
  expect(isPasswordLoginEnabled(null)).toBe(false);
  expect(isPasswordLoginEnabled({ authMode: 'zoho_only' })).toBe(false);
});

test('signIn handles Bearer token responses and surfaces clear failure messages', async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce(response({ data: { user, token: 'pw-bearer-1', csrfToken: 'pw-csrf-1' } }))
    .mockResolvedValueOnce(response({ data: user }));

  await useAuthStore.getState().signIn('  admin@example.test  ', 'secret123');

  const [loginUrl, loginOpts] = (global.fetch as jest.Mock).mock.calls[0];
  expect(loginUrl).toContain('/auth/login');
  expect(JSON.parse(loginOpts.body as string)).toEqual({
    email: 'admin@example.test',
    password: 'secret123',
  });
  const [, meOpts] = (global.fetch as jest.Mock).mock.calls[1];
  expect(meOpts.headers.get('Authorization')).toBe('Bearer pw-bearer-1');
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(SESSION_TOKEN_KEY, 'pw-bearer-1');
  expect(useAuthStore.getState().user?.id).toBe(user.id);
  expect(useAuthStore.getState().accessToken).toBe('pw-bearer-1');

  // Clear error message on 401 with generic server text
  global.fetch = jest.fn().mockResolvedValueOnce(response({ message: 'Unauthorized' }, 401));
  await expect(useAuthStore.getState().signIn('admin@example.test', 'wrong')).rejects.toThrow(
    'Invalid email or password.',
  );
  expect(useAuthStore.getState().user).toBeNull();
  expect(useAuthStore.getState().error).toBe('Invalid email or password.');
  expect(useAuthStore.getState().isLoading).toBe(false);

  // Preserves explicit backend 403 error message
  global.fetch = jest.fn().mockResolvedValueOnce(
    response({ error: { message: 'Password sign-in is disabled; use Sign in with Zoho' } }, 403),
  );
  await expect(useAuthStore.getState().signIn('admin@example.test', 'secret123')).rejects.toThrow(
    'Password sign-in is disabled; use Sign in with Zoho',
  );
  expect(useAuthStore.getState().error).toBe('Password sign-in is disabled; use Sign in with Zoho');
});

test('signIn accepts flat backend /auth/login response and extracts grid_session Set-Cookie on native mobile', async () => {
  const flatMember = {
    id: 'u-flat-1',
    email: 'member@clearenergy.ai',
    fullName: 'Field Member',
    roleCode: 'Member',
    employeeId: 'emp-77',
    modulePermissions: [{ moduleCode: 'field', actions: ['read', 'write'], scope: 'own' }],
  };
  const headersWithCookie = new Headers({
    'set-cookie': 'grid_session=native-sess-token-xyz; Path=/; HttpOnly; Secure; SameSite=None',
  });
  global.fetch = jest.fn()
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: headersWithCookie,
      json: async () => ({ data: { ...flatMember, csrfToken: 'flat-csrf-1' } }),
    } as Response)
    .mockResolvedValueOnce(response({ data: flatMember }));

  await useAuthStore.getState().signIn(flatMember.email, 'password123');

  const [, meOpts] = (global.fetch as jest.Mock).mock.calls[1];
  expect(meOpts.headers.get('Authorization')).toBe('Bearer native-sess-token-xyz');
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(SESSION_TOKEN_KEY, 'native-sess-token-xyz');
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(CSRF_KEY, 'flat-csrf-1');
  expect(useAuthStore.getState().user).toEqual({
    id: 'u-flat-1',
    email: 'member@clearenergy.ai',
    displayName: 'Field Member',
    employeeId: 'emp-77',
    role: { key: 'MEMBER', name: 'Member' },
  });
  expect(useAuthStore.getState().permissions).toEqual(flatMember.modulePermissions);
  expect(useAuthStore.getState().accessToken).toBe('native-sess-token-xyz');
});

test('signIn accepts flat backend /auth/login response in cookie-only browser mode when Set-Cookie is hidden', async () => {
  const flatUser = {
    id: 'u-flat-2',
    email: 'web@clearenergy.ai',
    fullName: 'Web User',
    roleCode: 'Manager',
    employeeId: null,
  };
  global.fetch = jest.fn()
    .mockResolvedValueOnce(response({ data: { ...flatUser, csrfToken: 'flat-csrf-2' } }))
    .mockResolvedValueOnce(response({ data: flatUser }));

  await useAuthStore.getState().signIn(flatUser.email, 'password123');

  expect(useAuthStore.getState().user?.id).toBe('u-flat-2');
  expect(useAuthStore.getState().accessToken).toBe('cookie-session');
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(CSRF_KEY, 'flat-csrf-2');
});
