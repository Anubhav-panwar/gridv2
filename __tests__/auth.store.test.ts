jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
import * as SecureStore from 'expo-secure-store';
import { useAuthStore } from '../src/auth/store';
import { hasModuleAccess } from '../src/auth/roles';
import {
  changeCurrentPassword,
  confirmPasswordReset,
  getAuthConfig,
  getZohoStartUrl,
  listAuthSessions,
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
