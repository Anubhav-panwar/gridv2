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

// Single-flight deduplication for one-time Zoho OAuth app tickets so parallel handlers
// (e.g. WebBrowser.openAuthSessionAsync returning at the same time as Linking/callback)
// never exchange the same single-use ticket twice.
let inFlightTicket: { ticket: string; promise: Promise<void> } | null = null;
let consumedTicket: { ticket: string; userId: string } | null = null;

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
    const cleanEmail = String(email || '').trim();
    if (!cleanEmail || !password) {
      const msg = 'Please enter both email and password.';
      set({ error: msg });
      throw new Error(msg);
    }
    set({ isLoading: true, error: '' });
    try {
      if (__DEV__) {
        const { usePreviewStore } = await import('../mocks/preview-store');
        if (usePreviewStore.getState().isPreview) usePreviewStore.getState().exitPreview();
      }
      queryClient.clear();
      await import('../services/notificationEvents')
        .then(m => m.clearNotificationEventsCache())
        .catch(() => undefined);
      await setBearerToken(null);
      await setCsrfToken(null);
      const { data, sessionCookieToken } = await loginWithPassword(cleanEmail, password);
      const loginUser = data?.user ?? (data?.id ? data : null);
      const returnedToken =
        data?.token || data?.accessToken || data?.sessionToken || sessionCookieToken || null;
      if (!data || (!loginUser?.id && !returnedToken) || (!returnedToken && !data.csrfToken)) {
        throw new Error('Invalid login response.');
      }
      if (returnedToken) {
        await setBearerToken(returnedToken);
      }
      if (data.csrfToken) {
        await setCsrfToken(data.csrfToken);
      }
      let current;
      try {
        current = await fetchCurrentUser();
      } catch (verifyError) {
        await setBearerToken(null);
        await setCsrfToken(null);
        if (verifyError instanceof ApiError && verifyError.status === 401) {
          throw new Error(
            returnedToken
              ? 'Signed in, but the session token could not be verified. Please try again.'
              : 'Signed in, but the session cookie could not be verified. Check HTTPS/cookie support and try again.',
          );
        }
        throw verifyError;
      }
      if (!current.data?.id || (loginUser?.id && current.data.id !== loginUser.id)) {
        await setBearerToken(null);
        await setCsrfToken(null);
        throw new Error('Unable to verify the signed-in session.');
      }
      // Compatibility flag for existing screens when the server session uses an HTTP-only cookie.
      set({
        user: adaptUser(current.data),
        permissions: current.data.modulePermissions ?? loginUser?.modulePermissions ?? [],
        accessToken: returnedToken || 'cookie-session',
      });
    } catch (cause) {
      await setBearerToken(null);
      await setCsrfToken(null);
      set({ user: null, permissions: [], accessToken: null });
      let message = cause instanceof Error ? cause.message : 'Unable to sign in.';
      if (
        cause instanceof ApiError &&
        cause.status === 401 &&
        (!cause.message || /^unauthorized$/i.test(cause.message) || cause.message.startsWith('Request failed'))
      ) {
        message = 'Invalid email or password.';
      } else if (
        cause instanceof ApiError &&
        cause.status === 403 &&
        (!cause.message || /^forbidden$/i.test(cause.message) || cause.message.startsWith('Request failed'))
      ) {
        message = 'Password sign-in is disabled; use Sign in with Zoho.';
      }
      set({ error: message });
      throw cause instanceof Error && cause.message === message ? cause : new Error(message);
    } finally { set({ isLoading: false }); }
  },
  signInWithZohoTicket: async (ticket: string) => {
    const cleanTicket = String(ticket || '').trim();
    if (!cleanTicket) throw new Error('Invalid Zoho ticket.');
    const existingUser = get().user;
    if (
      existingUser &&
      get().accessToken &&
      consumedTicket?.ticket === cleanTicket &&
      consumedTicket?.userId === existingUser.id
    ) {
      return;
    }
    if (inFlightTicket && inFlightTicket.ticket === cleanTicket) {
      return inFlightTicket.promise;
    }

    const run = (async () => {
      set({ isLoading: true, error: '' });
      try {
        if (__DEV__) {
          const { usePreviewStore } = await import('../mocks/preview-store');
          if (usePreviewStore.getState().isPreview) usePreviewStore.getState().exitPreview();
        }
        queryClient.clear();
        const { data } = await exchangeAppTicket(cleanTicket);
        if (!data?.token || !data.csrfToken) throw new Error('Invalid ticket exchange response.');
        await setBearerToken(data.token);
        await setCsrfToken(data.csrfToken);
        const current = await fetchCurrentUser();
        if (!current.data?.id) throw new Error('Unable to verify session after Zoho sign-in.');
        const adapted = adaptUser(current.data);
        consumedTicket = { ticket: cleanTicket, userId: adapted.id };
        set({
          user: adapted,
          permissions: current.data.modulePermissions ?? [],
          accessToken: data.token,
        });
      } catch (cause) {
        await setBearerToken(null);
        await setCsrfToken(null);
        consumedTicket = null;
        set({ user: null, permissions: [], accessToken: null });
        set({ error: cause instanceof Error ? cause.message : 'Zoho sign-in failed.' });
        throw cause;
      } finally {
        set({ isLoading: false });
      }
    })();

    inFlightTicket = { ticket: cleanTicket, promise: run };
    try {
      await run;
    } finally {
      if (inFlightTicket?.ticket === cleanTicket) {
        inFlightTicket = null;
      }
    }
  },
  signOut: async () => {
    try {
      const tracking = await import('../field-activity/tracking').catch(() => null);
      if (tracking) {
        if (get().accessToken) await tracking.stopFieldTrackingLifecycle().catch(() => tracking.stopLocalTrackingOnly());
        else await tracking.stopLocalTrackingOnly();
      }
      if (get().accessToken) {
        const bridge = await import('../lib/notificationsBridge').catch(() => null);
        if (bridge) {
          await bridge.unregisterExpoPushToken().catch(() => undefined);
          bridge.clearPushBridgeMemory();
        }
        await logoutSession();
      }
    }
    catch { /* Local logout remains available offline. */ }
    finally {
      consumedTicket = null;
      await import('../services/notificationEvents')
        .then(m => m.clearNotificationEventsCache())
        .catch(() => undefined);
      await setBearerToken(null);
      await setCsrfToken(null);
      queryClient.clear();
      set({ user: null, permissions: [], accessToken: null, error: '' });
    }
  },
  restoreSession: async () => {
    set({ isLoading: true });
    try {
      let restoredBearer = await restoreBearerToken(); // loads Bearer token into memory (may be null)
      const restoredCsrf = await restoreCsrfToken();
      if (restoredBearer && restoredCsrf && restoredBearer === restoredCsrf) {
        // Never treat a CSRF token as a Bearer token.
        await setBearerToken(null);
        restoredBearer = null;
      }
      if (!restoredCsrf && !restoredBearer) return;
      const { data } = await fetchCurrentUser();
      if (!data?.id) throw new Error('Invalid session response.');
      set({
        user: adaptUser(data),
        permissions: data.modulePermissions ?? [],
        accessToken: restoredBearer || 'cookie-session',
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await setBearerToken(null);
        await setCsrfToken(null);
        const tracking = await import('../field-activity/tracking').catch(() => null);
        if (tracking) await tracking.stopLocalTrackingOnly().catch(() => undefined);
      }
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
      accessToken: get().accessToken || 'cookie-session',
    });
  },
  clearSessionAfterPasswordChange: async () => {
    consumedTicket = null;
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
  void setBearerToken(null);
  void setCsrfToken(null);
  void import('../field-activity/tracking')
    .then(t => t.stopLocalTrackingOnly())
    .catch(() => undefined);
});
