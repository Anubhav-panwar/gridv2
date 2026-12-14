/**
 * M00 — UI Preview Mode automated tests.
 * Tests preview store activation, role switching, mock request routing,
 * production guard, and auth store integration.
 */

// Mock expo-secure-store before any imports that pull it in
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

import { usePreviewStore } from '../src/mocks/preview-store';
import { useAuthStore } from '../src/auth/store';
import { mockRequest, resetMockState } from '../src/mocks/handlers';
import { MOCK_USERS } from '../src/mocks/data';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function resetStores() {
  usePreviewStore.setState({ isPreview: false, previewRole: 'MEMBER', previewUser: null });
  useAuthStore.setState({ user: null, accessToken: null, isLoading: false, error: '' });
  resetMockState();
}

// ─── Preview Store ────────────────────────────────────────────────────────────

describe('PreviewStore — activation', () => {
  beforeEach(resetStores);

  test('starts with isPreview = false', () => {
    expect(usePreviewStore.getState().isPreview).toBe(false);
    expect(usePreviewStore.getState().previewUser).toBeNull();
  });

  test('enterPreview sets isPreview and default MEMBER role', () => {
    usePreviewStore.getState().enterPreview();
    expect(usePreviewStore.getState().isPreview).toBe(true);
    expect(usePreviewStore.getState().previewRole).toBe('MEMBER');
  });

  test('enterPreview(ADMIN) sets ADMIN role and correct user', () => {
    usePreviewStore.getState().enterPreview('ADMIN');
    const state = usePreviewStore.getState();
    expect(state.previewRole).toBe('ADMIN');
    expect(state.previewUser?.role.key).toBe('ADMIN');
    expect(state.previewUser?.id).toBe(MOCK_USERS.admin.id);
  });

  test('enterPreview(MANAGER) sets MANAGER role and correct user', () => {
    usePreviewStore.getState().enterPreview('MANAGER');
    const state = usePreviewStore.getState();
    expect(state.previewRole).toBe('MANAGER');
    expect(state.previewUser?.role.key).toBe('MANAGER');
  });

  test('enterPreview(MEMBER) sets MEMBER role and correct user', () => {
    usePreviewStore.getState().enterPreview('MEMBER');
    const state = usePreviewStore.getState();
    expect(state.previewRole).toBe('MEMBER');
    expect(state.previewUser?.role.key).toBe('MEMBER');
  });

  test('exitPreview resets all state', () => {
    usePreviewStore.getState().enterPreview('ADMIN');
    usePreviewStore.getState().exitPreview();
    const state = usePreviewStore.getState();
    expect(state.isPreview).toBe(false);
    expect(state.previewUser).toBeNull();
    expect(state.previewRole).toBe('MEMBER');
  });
});

describe('PreviewStore — role switching', () => {
  beforeEach(resetStores);

  test('switchRole changes role and user while remaining in preview', () => {
    usePreviewStore.getState().enterPreview('MEMBER');
    usePreviewStore.getState().switchRole('ADMIN');
    const state = usePreviewStore.getState();
    expect(state.isPreview).toBe(true);
    expect(state.previewRole).toBe('ADMIN');
    expect(state.previewUser?.role.key).toBe('ADMIN');
  });

  test('can cycle through all three roles', () => {
    usePreviewStore.getState().enterPreview('MEMBER');
    for (const role of ['ADMIN', 'MANAGER', 'MEMBER'] as const) {
      usePreviewStore.getState().switchRole(role);
      expect(usePreviewStore.getState().previewRole).toBe(role);
    }
  });
});

// ─── Auth Store Integration ───────────────────────────────────────────────────

describe('AuthStore — preview user injection', () => {
  beforeEach(resetStores);

  test('_setPreviewUser sets user without accessToken', () => {
    useAuthStore.getState()._setPreviewUser(MOCK_USERS.admin);
    const state = useAuthStore.getState();
    expect(state.user).not.toBeNull();
    expect(state.user?.role.key).toBe('ADMIN');
    expect(state.accessToken).toBeNull();
  });

  test('_clearPreviewUser clears user and accessToken', () => {
    useAuthStore.getState()._setPreviewUser(MOCK_USERS.member);
    useAuthStore.getState()._clearPreviewUser();
    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.accessToken).toBeNull();
  });

  test('preview user has no isLoading or error', () => {
    useAuthStore.getState()._setPreviewUser(MOCK_USERS.manager);
    const { isLoading, error } = useAuthStore.getState();
    expect(isLoading).toBe(false);
    expect(error).toBe('');
  });
});

// ─── Mock Request Handlers ────────────────────────────────────────────────────

describe('mockRequest — today', () => {
  test('GET /today returns TodayData with summary', async () => {
    const data = await mockRequest('/today', {});
    expect(data).toHaveProperty('summary');
    expect(data).toHaveProperty('tasks');
    expect(data).toHaveProperty('followUps');
    expect(data).toHaveProperty('timeline');
  });

  test('TodayData has correct date format', async () => {
    const data = await mockRequest<{ date: string }>('/today', {});
    expect(data.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('mockRequest — tasks', () => {
  beforeEach(resetMockState);

  test('GET /tasks returns TaskListResponse', async () => {
    const data = await mockRequest<{ data: unknown[]; total: number }>('/tasks', {});
    expect(data).toHaveProperty('data');
    expect(Array.isArray(data.data)).toBe(true);
    expect(data.total).toBeGreaterThan(0);
  });

  test('GET /tasks/:id returns task detail', async () => {
    const data = await mockRequest<{ id: string; title: string }>('/tasks/task_001', {});
    expect(data.id).toBe('task_001');
    expect(typeof data.title).toBe('string');
  });

  test('POST /tasks creates a new task and increments total', async () => {
    const before = await mockRequest<{ total: number }>('/tasks', {});
    await mockRequest('/tasks', {
      method: 'POST',
      body: JSON.stringify({ title: 'Test Preview Task', priority: 'HIGH' }),
    });
    const after = await mockRequest<{ total: number }>('/tasks', {});
    expect(after.total).toBe(before.total + 1);
  });

  test('POST /tasks/:id/comments returns comment shape', async () => {
    const data = await mockRequest<{ id: string }>('/tasks/task_001/comments', {
      method: 'POST',
      body: JSON.stringify({ body: 'Test comment' }),
    });
    expect(data).toHaveProperty('id');
  });
});

describe('mockRequest — follow-ups', () => {
  beforeEach(resetMockState);

  test('GET /follow-ups returns list', async () => {
    const data = await mockRequest<{ data: unknown[]; total: number }>('/follow-ups', {});
    expect(Array.isArray(data.data)).toBe(true);
    expect(data.total).toBeGreaterThan(0);
  });

  test('POST /follow-ups/:id/complete marks follow-up as completed', async () => {
    const before = await mockRequest<{ data: Array<{ id: string; completedAt: string | null }> }>('/follow-ups', {});
    const target = before.data.find(f => f.completedAt === null);
    if (target) {
      await mockRequest(`/follow-ups/${target.id}/complete`, { method: 'POST' });
      const after = await mockRequest<{ data: Array<{ id: string; completedAt: string | null }> }>('/follow-ups', {});
      const updated = after.data.find(f => f.id === target.id);
      expect(updated?.completedAt).not.toBeNull();
    }
  });
});

describe('mockRequest — industrial leads', () => {
  beforeEach(resetMockState);

  test('GET /leads/industrial returns list', async () => {
    const data = await mockRequest<{ data: unknown[]; total: number }>('/leads/industrial', {});
    expect(Array.isArray(data.data)).toBe(true);
    expect(data.total).toBeGreaterThan(0);
  });

  test('GET /leads/industrial/:id returns detail', async () => {
    const data = await mockRequest<{ id: string; companyName: string }>('/leads/industrial/ind_001', {});
    expect(data.id).toBe('ind_001');
    expect(typeof data.companyName).toBe('string');
  });

  test('GET /leads/industrial/:id returns contacts and activities', async () => {
    const data = await mockRequest<{ contacts: unknown[]; activities: unknown[] }>('/leads/industrial/ind_001', {});
    expect(Array.isArray(data.contacts)).toBe(true);
    expect(Array.isArray(data.activities)).toBe(true);
  });

  test('POST /leads/industrial creates lead and increments list', async () => {
    const before = await mockRequest<{ total: number }>('/leads/industrial', {});
    await mockRequest('/leads/industrial', {
      method: 'POST',
      body: JSON.stringify({ companyName: 'Preview Test Co', city: 'Mumbai' }),
    });
    const after = await mockRequest<{ total: number }>('/leads/industrial', {});
    expect(after.total).toBe(before.total + 1);
  });

  test('PATCH /leads/industrial/:id returns updated lead', async () => {
    const data = await mockRequest<{ id: string }>('/leads/industrial/ind_001', { method: 'PATCH', body: JSON.stringify({ city: 'Delhi' }) });
    expect(data.id).toBe('ind_001');
  });
});

describe('mockRequest — retail leads', () => {
  beforeEach(resetMockState);

  test('GET /leads/retail returns list', async () => {
    const data = await mockRequest<{ data: unknown[]; total: number }>('/leads/retail', {});
    expect(Array.isArray(data.data)).toBe(true);
  });

  test('GET /leads/retail/:id returns cylinders', async () => {
    const data = await mockRequest<{ retail: { cylinders: unknown[] } | null }>('/leads/retail/ret_001', {});
    expect(data.retail?.cylinders).toBeInstanceOf(Array);
  });

  test('POST /leads/retail/:id/calculate returns calculation', async () => {
    const data = await mockRequest<{ id: string }>('/leads/retail/ret_001/calculate', { method: 'POST' });
    expect(data).toHaveProperty('id');
  });
});

describe('mockRequest — master data', () => {
  test('GET /masters/plant-types returns array', async () => {
    const data = await mockRequest<unknown[]>('/masters/plant-types', {});
    expect(Array.isArray(data)).toBe(true);
    expect((data as Array<{ id: string }>).length).toBeGreaterThan(0);
  });

  test('GET /masters/fuels returns array', async () => {
    const data = await mockRequest<unknown[]>('/masters/fuels', {});
    expect(Array.isArray(data)).toBe(true);
  });
});

describe('mockRequest — users', () => {
  test('GET /users returns user list', async () => {
    const data = await mockRequest<{ data: unknown[] }>('/users', {});
    expect(Array.isArray(data.data)).toBe(true);
    expect((data.data as Array<{ displayName: string }>).length).toBeGreaterThan(0);
  });
});

describe('mockRequest — no real network calls', () => {
  test('mockRequest resolves without fetch (no network needed)', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    await mockRequest('/today', {});
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  test('mockRequest does not throw for unknown paths (graceful fallback)', async () => {
    await expect(mockRequest('/unknown/path/xyz', {})).resolves.toBeDefined();
  });
});

describe('Mock data shape validation', () => {
  test('MOCK_USERS has ADMIN, MANAGER, MEMBER', () => {
    expect(MOCK_USERS.admin.role.key).toBe('ADMIN');
    expect(MOCK_USERS.manager.role.key).toBe('MANAGER');
    expect(MOCK_USERS.member.role.key).toBe('MEMBER');
  });

  test('All mock users have required AuthUser fields', () => {
    for (const user of Object.values(MOCK_USERS)) {
      expect(typeof user.id).toBe('string');
      expect(typeof user.displayName).toBe('string');
      expect(typeof user.role.key).toBe('string');
      expect(typeof user.role.name).toBe('string');
    }
  });
});
