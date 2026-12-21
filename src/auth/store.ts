import { create } from 'zustand';
import { ApiError, restoreBearerToken, restoreCsrfToken, setBearerToken, setCsrfToken, setUnauthorizedHandler } from '../lib/api';
import { queryClient } from '../lib/queryClient';
import {
  exchangeAppTicket,
  fetchCurrentUser,
  loginWithPassword,
  logoutSession,
  type BackendUser,
  type ModulePermission,
} from '../services/auth';

export type AuthUser = { id: string; email: string | null; displayName: string; employeeId?: string | null; role: { key: string; name: string } };

function adaptUser(user: BackendUser): AuthUser {
  return { id: user.id, email: user.email, displayName: user.fullName, employeeId: user.employeeId ?? null, role: { key: user.roleCode.toUpperCase(), name: user.roleCode } };
}

type AuthStore = {
  user: AuthUser | null;
  permissions: ModulePermission[];
  accessToken: string | null;
  isLoading: boolean;
  error: string;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithZohoTicket: (ticket: string) => Promise<void>;
  signOut: () => Promise<void>;
  restoreSession: () => Promise<void>;
  refreshCurrentUser: () => Promise<void>;
  clearSessionAfterPasswordChange: () => Promise<void>;
  clearError: () => void;
  _setPreviewUser: (user: AuthUser) => void;
  _clearPreviewUser: () => void;
};

export const useAuthStore = create<AuthStore>((set, get) => ({
  user: null,
  permissions: [],
  accessToken: null,
  isLoading: true,
  error: '',
  clearError: () => set({ error: '' }),
  signIn: async (email, password) => {
    set({ isLoading: true, error: '' });
    try {
      if (__DEV__) {
        const { usePreviewStore } = await import('../mocks/preview-store');
        if (usePreviewStore.getState().isPreview) usePreviewStore.getState().exitPreview();
      }
      queryClient.clear();
      const { data } = await loginWithPassword(email, password);
      if (!data?.user?.id || !data.csrfToken) throw new Error('Invalid login response.');
      await setCsrfToken(data.csrfToken);
      let current;
      try {
        current = await fetchCurrentUser();
      } catch (verifyError) {
        if (verifyError instanceof ApiError && verifyError.status === 401) {
          throw new Error('Signed in, but the session cookie could not be verified. Check HTTPS/cookie support and try again.');
        }
        throw verifyError;
      }
      if (!current.data?.id || current.data.id !== data.user.id) throw new Error('Unable to verify the signed-in session.');
      // Compatibility flag for existing screens; the server session is an HTTP-only cookie.
      set({
        user: adaptUser(current.data),
        permissions: current.data.modulePermissions ?? data.user.modulePermissions ?? [],
        accessToken: 'cookie-session',
      });
    } catch (cause) {
      await setCsrfToken(null);
      set({ user: null, permissions: [], accessToken: null });
      set({ error: cause instanceof Error ? cause.message : 'Unable to sign in.' });
      throw cause;
    } finally { set({ isLoading: false }); }
  },
  signInWithZohoTicket: async (ticket: string) => {
    set({ isLoading: true, error: '' });
    try {
      queryClient.clear();
      const { data } = await exchangeAppTicket(ticket);
      if (!data?.token || !data.csrfToken) throw new Error('Invalid ticket exchange response.');
      await setBearerToken(data.token);
      await setCsrfToken(data.csrfToken);
      const current = await fetchCurrentUser();
      if (!current.data?.id) throw new Error('Unable to verify session after Zoho sign-in.');
      set({
        user: adaptUser(current.data),
        permissions: current.data.modulePermissions ?? [],
        accessToken: data.token,
      });
    } catch (cause) {
      await setBearerToken(null);
      await setCsrfToken(null);
      set({ user: null, permissions: [], accessToken: null });
      set({ error: cause instanceof Error ? cause.message : 'Zoho sign-in failed.' });
      throw cause;
    } finally { set({ isLoading: false }); }
  },
  signOut: async () => {
    try { if (get().accessToken) await logoutSession(); }
    catch { /* Local logout remains available offline. */ }
    finally {
      await setBearerToken(null);
      await setCsrfToken(null);
      queryClient.clear();
      set({ user: null, permissions: [], accessToken: null, error: '' });
    }
  },
  restoreSession: async () => {
    set({ isLoading: true });
    try {
      await restoreBearerToken(); // loads Bearer token into memory (may be null)
      if (!await restoreCsrfToken()) return;
      const { data } = await fetchCurrentUser();
      if (!data?.id) throw new Error('Invalid session response.');
      set({
        user: adaptUser(data),
        permissions: data.modulePermissions ?? [],
        accessToken: 'cookie-session',
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) await setCsrfToken(null);
      set({
        user: null,
        permissions: [],
        accessToken: null,
        error: error instanceof ApiError && error.status === 401 ? '' : 'Unable to restore session. Check your connection and sign in again.',
      });
    } finally { set({ isLoading: false }); }
  },
  refreshCurrentUser: async () => {
    const { data } = await fetchCurrentUser();
    if (!data?.id) throw new Error('Invalid session response.');
    set({
      user: adaptUser(data),
      permissions: data.modulePermissions ?? [],
      accessToken: 'cookie-session',
    });
  },
  clearSessionAfterPasswordChange: async () => {
    await setBearerToken(null);
    await setCsrfToken(null);
    queryClient.clear();
    set({ user: null, permissions: [], accessToken: null, isLoading: false, error: '' });
  },
  _setPreviewUser: user => { if (__DEV__) set({ user, permissions: [], accessToken: null, isLoading: false, error: '' }); },
  _clearPreviewUser: () => { if (__DEV__) set({ user: null, permissions: [], accessToken: null }); },
}));

setUnauthorizedHandler(() => {
  useAuthStore.setState({ user: null, permissions: [], accessToken: null, isLoading: false, error: 'Your session has expired. Please sign in again.' });
  queryClient.clear();
  void setCsrfToken(null);
});
