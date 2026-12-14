/**
 * Preview Mode store — development builds only.
 * Never activates in production (NODE_ENV=production / __DEV__ === false).
 *
 * Usage:
 *   const { isPreview, enterPreview, exitPreview, switchRole } = usePreviewStore();
 */

import { create } from 'zustand';
import type { AuthUser } from '../auth/store';
import { MOCK_USERS } from './data';

export type PreviewRole = 'ADMIN' | 'MANAGER' | 'MEMBER';

type PreviewStore = {
  isPreview: boolean;
  previewRole: PreviewRole;
  previewUser: AuthUser | null;
  enterPreview: (role?: PreviewRole) => void;
  exitPreview: () => void;
  switchRole: (role: PreviewRole) => void;
};

function buildPreviewUser(role: PreviewRole): AuthUser {
  return MOCK_USERS[role.toLowerCase() as keyof typeof MOCK_USERS] as AuthUser;
}

export const usePreviewStore = create<PreviewStore>((set) => ({
  isPreview: false,
  previewRole: 'MEMBER',
  previewUser: null,

  enterPreview: (role: PreviewRole = 'MEMBER') => {
    if (!__DEV__) return; // Guard: never activates in production
    const user = buildPreviewUser(role);
    set({ isPreview: true, previewRole: role, previewUser: user });
  },

  exitPreview: () => {
    set({ isPreview: false, previewRole: 'MEMBER', previewUser: null });
  },

  switchRole: (role: PreviewRole) => {
    if (!__DEV__) return;
    const user = buildPreviewUser(role);
    set({ previewRole: role, previewUser: user });
  },
}));
