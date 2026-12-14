jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
import * as SecureStore from 'expo-secure-store';
import { useAuthStore } from '../src/auth/store';
import { CSRF_KEY, request, setCsrfToken } from '../src/lib/api';

const user = { id: 'u1', email: 'admin@example.test', fullName: 'Admin User', roleCode: 'Admin' };
const response = (body: unknown, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body } as Response);
beforeEach(async () => {
  jest.clearAllMocks();
  (SecureStore.setItemAsync as jest.Mock).mockResolvedValue(undefined);
  (SecureStore.deleteItemAsync as jest.Mock).mockResolvedValue(undefined);
  (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
  await setCsrfToken(null);
  useAuthStore.setState({ user: null, accessToken: null, isLoading: false, error: '' });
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
