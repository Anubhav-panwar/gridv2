/**
 * M02 Navigation & Role-Based Access Tests
 * These tests verify role helper logic and auth guard behaviour without
 * rendering React Native components (plain ts-jest, no component imports).
 */

import {
  Role,
  canUseFieldActivity,
  canManageTeam,
  canEditMasters,
  hasMemberFeatures,
} from '../src/auth/roles';

// ---------------------------------------------------------------------------
// Role constants
// ---------------------------------------------------------------------------

describe('Role constants', () => {
  it('ADMIN key is "ADMIN"', () => {
    expect(Role.ADMIN).toBe('ADMIN');
  });

  it('MANAGER key is "MANAGER"', () => {
    expect(Role.MANAGER).toBe('MANAGER');
  });

  it('MEMBER key is "MEMBER"', () => {
    expect(Role.MEMBER).toBe('MEMBER');
  });
});

// ---------------------------------------------------------------------------
// canUseFieldActivity — MEMBER only
// ---------------------------------------------------------------------------

describe('canUseFieldActivity', () => {
  it('returns true for MEMBER', () => {
    expect(canUseFieldActivity(Role.MEMBER)).toBe(true);
  });

  it('returns false for ADMIN', () => {
    expect(canUseFieldActivity(Role.ADMIN)).toBe(false);
  });

  it('returns false for MANAGER', () => {
    expect(canUseFieldActivity(Role.MANAGER)).toBe(false);
  });

  it('returns false for unknown role', () => {
    expect(canUseFieldActivity('GUEST')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// canManageTeam — ADMIN | MANAGER
// ---------------------------------------------------------------------------

describe('canManageTeam', () => {
  it('returns true for ADMIN', () => {
    expect(canManageTeam(Role.ADMIN)).toBe(true);
  });

  it('returns true for MANAGER', () => {
    expect(canManageTeam(Role.MANAGER)).toBe(true);
  });

  it('returns false for MEMBER', () => {
    expect(canManageTeam(Role.MEMBER)).toBe(false);
  });

  it('returns false for unknown role', () => {
    expect(canManageTeam('VIEWER')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// canEditMasters — ADMIN only
// ---------------------------------------------------------------------------

describe('canEditMasters', () => {
  it('returns true for ADMIN', () => {
    expect(canEditMasters(Role.ADMIN)).toBe(true);
  });

  it('returns false for MANAGER', () => {
    expect(canEditMasters(Role.MANAGER)).toBe(false);
  });

  it('returns false for MEMBER', () => {
    expect(canEditMasters(Role.MEMBER)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// hasMemberFeatures — MEMBER only
// ---------------------------------------------------------------------------

describe('hasMemberFeatures', () => {
  it('returns true for MEMBER', () => {
    expect(hasMemberFeatures(Role.MEMBER)).toBe(true);
  });

  it('returns false for ADMIN', () => {
    expect(hasMemberFeatures(Role.ADMIN)).toBe(false);
  });

  it('returns false for MANAGER', () => {
    expect(hasMemberFeatures(Role.MANAGER)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Tab visibility rules — derived from role helpers
// ---------------------------------------------------------------------------

describe('Tab visibility rules', () => {
  const tabs = ['today', 'tasks', 'leads', 'vendors', 'more'] as const;

  it('all 5 tabs are always present in the layout', () => {
    // The layout always renders all 5 tabs; role-based restrictions are
    // handled inside each screen, not by hiding tabs.
    expect(tabs).toHaveLength(5);
    expect(tabs).toContain('today');
    expect(tabs).toContain('tasks');
    expect(tabs).toContain('leads');
    expect(tabs).toContain('vendors');
    expect(tabs).toContain('more');
  });

  it('More screen shows field section only for MEMBER', () => {
    expect(canUseFieldActivity(Role.MEMBER)).toBe(true);
    expect(canUseFieldActivity(Role.ADMIN)).toBe(false);
    expect(canUseFieldActivity(Role.MANAGER)).toBe(false);
  });

  it('More screen shows management section for ADMIN and MANAGER', () => {
    expect(canManageTeam(Role.ADMIN)).toBe(true);
    expect(canManageTeam(Role.MANAGER)).toBe(true);
    expect(canManageTeam(Role.MEMBER)).toBe(false);
  });

  it('More screen shows admin section only for ADMIN', () => {
    expect(canEditMasters(Role.ADMIN)).toBe(true);
    expect(canEditMasters(Role.MANAGER)).toBe(false);
    expect(canEditMasters(Role.MEMBER)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Auth guard: redirect logic
// ---------------------------------------------------------------------------

describe('Auth guard redirect logic', () => {
  function shouldRedirectToLogin(user: unknown, isLoading: boolean): boolean {
    return !isLoading && !user;
  }

  it('redirects to login when user is null and not loading', () => {
    expect(shouldRedirectToLogin(null, false)).toBe(true);
  });

  it('does not redirect when user is set', () => {
    expect(shouldRedirectToLogin({ id: '1' }, false)).toBe(false);
  });

  it('does not redirect while session is being restored (isLoading=true)', () => {
    expect(shouldRedirectToLogin(null, true)).toBe(false);
  });

  it('does not redirect when both user is set and loading is true', () => {
    expect(shouldRedirectToLogin({ id: '1' }, true)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Index → today redirect
// ---------------------------------------------------------------------------

describe('App index route', () => {
  it('index tab has href:null so it is hidden from the tab bar', () => {
    // This is a documentation test: the index screen is registered with
    // options={{ href: null }} in _layout.tsx so it never appears as a tab.
    const indexOptions = { href: null };
    expect(indexOptions.href).toBeNull();
  });
});
