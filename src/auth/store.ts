import { create } from 'zustand';
import { ApiError, request, restoreCsrfToken, setCsrfToken, setUnauthorizedHandler } from '../lib/api';
import { queryClient } from '../lib/queryClient';

export type AuthUser = { id: string; email: string | null; displayName: string; employeeId?: string | null; role: { key: string; name: string } };
type BackendUser = { id: string; email: string; fullName: string; roleCode: string; employeeId?: string | null };
type Envelope<T> = { data: T };
function adaptUser(user: BackendUser): AuthUser {
  return { id: user.id, email: user.email, displayName: user.fullName, employeeId: user.employeeId ?? null, role: { key: user.roleCode.toUpperCase(), name: user.roleCode } };
}
type AuthStore = {
  user: AuthUser | null; accessToken: string | null; isLoading: boolean; error: string;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>; restoreSession: () => Promise<void>; clearError: () => void;
  _setPreviewUser: (user: AuthUser) => void; _clearPreviewUser: () => void;
};
export const useAuthStore = create<AuthStore>((set, get) => ({
  user: null, accessToken: null, isLoading: true, error: '',
  clearError: () => set({ error: '' }),
  signIn: async (email, password) => {
    set({ isLoading: true, error: '' });
    try {
      queryClient.clear();
      const { data } = await request<Envelope<{ user: BackendUser; csrfToken: string }>>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      if (!data?.user?.id || !data.csrfToken) throw new Error('Invalid login response.');
      await setCsrfToken(data.csrfToken);
      const current = await request<Envelope<BackendUser>>('/auth/me');
      if (!current.data?.id || current.data.id !== data.user.id) throw new Error('Unable to verify the signed-in session.');
      // Compatibility flag for existing screens; the server session is an HTTP-only cookie.
      set({ user: adaptUser(current.data), accessToken: 'cookie-session' });
    } catch (cause) {
      await setCsrfToken(null);
      set({ user: null, accessToken: null });
      set({ error: cause instanceof Error ? cause.message : 'Unable to sign in.' });
      throw cause;
    } finally { set({ isLoading: false }); }
  },
  signOut: async () => {
    try { if (get().accessToken) await request('/auth/logout', { method: 'POST' }); }
    catch { /* Local logout remains available offline. */ }
    finally { await setCsrfToken(null); queryClient.clear(); set({ user: null, accessToken: null, error: '' }); }
  },
  restoreSession: async () => {
    set({ isLoading: true });
    try {
      if (!await restoreCsrfToken()) return;
      const { data } = await request<Envelope<BackendUser>>('/auth/me');
      if (!data?.id) throw new Error('Invalid session response.');
      set({ user: adaptUser(data), accessToken: 'cookie-session' });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) await setCsrfToken(null);
      set({ user: null, accessToken: null, error: error instanceof ApiError && error.status === 401 ? '' : 'Unable to restore session. Check your connection and sign in again.' });
    } finally { set({ isLoading: false }); }
  },
  _setPreviewUser: user => { if (__DEV__) set({ user, accessToken: null, isLoading: false, error: '' }); },
  _clearPreviewUser: () => { if (__DEV__) set({ user: null, accessToken: null }); },
}));

setUnauthorizedHandler(() => {
  useAuthStore.setState({ user: null, accessToken: null, isLoading: false, error: 'Your session has expired. Please sign in again.' });
  queryClient.clear();
  void setCsrfToken(null);
});
