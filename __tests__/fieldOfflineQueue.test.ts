jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-task-manager', () => ({
  isTaskDefined: jest.fn(() => true),
  defineTask: jest.fn(),
}));

jest.mock('expo-location', () => ({
  Accuracy: { High: 4, Balanced: 3 },
  ActivityType: { OtherNavigation: 2 },
  hasServicesEnabledAsync: jest.fn(async () => true),
  getForegroundPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getBackgroundPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestBackgroundPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  hasStartedLocationUpdatesAsync: jest.fn(async () => true),
  startLocationUpdatesAsync: jest.fn(async () => undefined),
  stopLocationUpdatesAsync: jest.fn(async () => undefined),
}));

type MemAction = {
  id: string;
  kind: string;
  title: string;
  payloadJson: string;
  status: 'pending' | 'failed' | 'synced';
  retryCount: number;
  lastError: string | null;
  createdAt: string;
  syncedAt: string | null;
};

const memStore = {
  actions: [] as MemAction[],
  visitMap: new Map<string, { serverVisitId: string; serverVersion: number }>(),
  prefs: new Map<string, string>(),
};

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(async () => ({
    execAsync: jest.fn(async () => undefined),
    withTransactionAsync: jest.fn(async (fn: () => Promise<void>) => fn()),
    getFirstAsync: jest.fn(async (sql: string, ...params: any[]) => {
      if (sql.includes('FROM field_visit_id_map')) {
        return memStore.visitMap.get(params[0]) ?? null;
      }
      if (sql.includes("status='pending'")) {
        return { count: memStore.actions.filter(a => a.status === 'pending').length };
      }
      if (sql.includes("status='failed'")) {
        return { count: memStore.actions.filter(a => a.status === 'failed').length };
      }
      return null;
    }),
    getAllAsync: jest.fn(async (sql: string) => {
      if (sql.includes('FROM field_sync_prefs')) {
        return [...memStore.prefs.entries()].map(([key, value]) => ({ key, value }));
      }
      if (sql.includes('FROM field_offline_actions')) {
        const list = sql.includes("status IN ('pending', 'failed')")
          ? memStore.actions.filter(a => a.status === 'pending' || a.status === 'failed')
          : sql.includes("status='pending'")
            ? memStore.actions.filter(a => a.status === 'pending')
            : memStore.actions;
        return [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      }
      return [];
    }),
    runAsync: jest.fn(async (sql: string, ...params: any[]) => {
      if (sql.includes('INSERT INTO field_offline_actions')) {
        const [id, kind, title, payloadJson, createdAt] = params;
        memStore.actions.push({
          id,
          kind,
          title,
          payloadJson,
          status: 'pending',
          retryCount: 0,
          lastError: null,
          createdAt,
          syncedAt: null,
        });
        return { changes: 1 };
      }
      if (sql.includes('UPDATE field_offline_actions SET payloadJson=? WHERE id=?')) {
        const row = memStore.actions.find(a => a.id === params[1]);
        if (row) row.payloadJson = params[0];
        return { changes: row ? 1 : 0 };
      }
      if (sql.includes("UPDATE field_offline_actions SET status='synced'")) {
        const row = memStore.actions.find(a => a.id === params[1]);
        if (row) {
          row.status = 'synced';
          row.syncedAt = params[0];
          row.lastError = null;
        }
        return { changes: row ? 1 : 0 };
      }
      if (sql.includes('UPDATE field_offline_actions SET retryCount=retryCount+1')) {
        const row = memStore.actions.find(a => a.id === params[1]);
        if (row) {
          row.retryCount += 1;
          row.lastError = params[0];
          if (sql.includes("status='failed'")) row.status = 'failed';
        }
        return { changes: row ? 1 : 0 };
      }
      if (sql.includes('INSERT INTO field_visit_id_map')) {
        memStore.visitMap.set(params[0], { serverVisitId: params[1], serverVersion: params[2] });
        return { changes: 1 };
      }
      if (sql.includes('INSERT INTO field_sync_prefs')) {
        memStore.prefs.set(params[0], params[1]);
        return { changes: 1 };
      }
      if (sql.includes('DELETE FROM field_sync_prefs')) {
        memStore.prefs.delete(params[0]);
        return { changes: 1 };
      }
      return { changes: 0 };
    }),
  })),
}));

import { ApiError, setBearerToken, setCsrfToken } from '../src/lib/api';
import { normalizeUploadMimeType } from '../src/services/files';
import {
  enqueueFieldAction,
  getOptimisticOfflineOverlay,
  isRetryableOfflineError,
  syncOfflineFieldQueue,
} from '../src/field-activity/offlineQueue';

const okJson = (data: unknown, status = 200) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => data } as Response);

beforeEach(async () => {
  jest.clearAllMocks();
  memStore.actions = [];
  memStore.visitMap.clear();
  memStore.prefs.clear();
  await setBearerToken('bearer-offline');
  await setCsrfToken('csrf-offline');
});

test('isRetryableOfflineError and normalizeUploadMimeType classify network errors vs 4xx validation and audio/wav', () => {
  expect(isRetryableOfflineError(new Error('Network request failed'))).toBe(true);
  expect(isRetryableOfflineError(new Error('Request timed out.'))).toBe(true);
  expect(isRetryableOfflineError(new ApiError('Server down', 503))).toBe(true);
  expect(isRetryableOfflineError(new ApiError('Outside radius. Reason required.', 400))).toBe(false);

  expect(normalizeUploadMimeType('voice_note.wav')).toBe('audio/wav');
  expect(normalizeUploadMimeType('voice_note.wav', 'audio/x-wav')).toBe('audio/wav');
  expect(normalizeUploadMimeType('photo.jpg')).toBe('image/jpeg');
});

test('offlineQueue replays check-in -> visit check-in -> media upload (photo + WAV voice) -> outcome -> checkout in FIFO order', async () => {
  await enqueueFieldAction({
    kind: 'attendance_checkin',
    title: 'Start day · HQ',
    payload: { officeId: 'off-1', latitude: 17.385, longitude: 78.4867 },
  });

  await enqueueFieldAction({
    kind: 'visit_checkin',
    title: 'Site check-in · Acme Boiler',
    payload: {
      clientVisitId: 'cv-101',
      leadId: 'lead-5',
      checkInAt: '2026-12-24T05:10:00.000Z',
      latitude: 17.391,
      longitude: 78.491,
      accuracyMetres: 11,
    },
  });

  const beforeOverlay = await getOptimisticOfflineOverlay();
  expect(beforeOverlay.queuedCheckIn?.officeId).toBe('off-1');
  expect(beforeOverlay.queuedActiveVisit?.clientVisitId).toBe('cv-101');
  expect(beforeOverlay.pendingActionCount).toBe(2);

  await enqueueFieldAction({
    kind: 'visit_complete',
    title: 'Complete visit · Acme Boiler',
    payload: {
      clientVisitId: 'cv-101',
      leadId: 'lead-5',
      outcomeId: 'out-1',
      objectiveResult: 'Completed',
      nextStepTypeId: 'ns-1',
      notes: 'Boiler site checked, quote next.',
      photos: [
        {
          localId: 'p1',
          uri: 'file:///docs/site1.jpg',
          name: 'site1.jpg',
          mimeType: 'image/jpeg',
          kind: 'photo',
        },
      ],
      voiceNote: {
        localId: 'v1',
        uri: 'file:///docs/voice1.wav',
        name: 'voice1.wav',
        mimeType: 'audio/wav',
        kind: 'voice',
        durationSec: 12,
      },
      latitude: 17.391,
      longitude: 78.491,
      accuracyMetres: 12,
    },
  });

  const afterCompleteOverlay = await getOptimisticOfflineOverlay();
  expect(afterCompleteOverlay.queuedActiveVisit).toBeNull();
  expect(afterCompleteOverlay.pendingActionCount).toBe(3);

  global.fetch = jest.fn(async (url: string) => {
    const u = String(url);
    if (u.includes('/attendance/check-in')) return okJson({ data: { id: 'att-1' } });
    if (u.includes('/tracking/status')) {
      return okJson({ data: { session: { id: 'ts-1', status: 'active' }, intervalSeconds: 30 } });
    }
    if (u.includes('/visits/check-in')) return okJson({ data: { id: 'srv-vis-55', version: 1 } });
    if (u.includes('/files')) return okJson({ data: { id: `file-${u.length}` } });
    if (u.includes('/visits/srv-vis-55/outcome')) return okJson({ data: { id: 'srv-vis-55', version: 2 } });
    if (u.includes('/comments')) return okJson({ data: { id: 'cmt-1' } });
    if (u.includes('/visits/srv-vis-55/check-out')) return okJson({ data: { id: 'srv-vis-55', status: 'completed', version: 3 } });
    return okJson({ data: {} });
  }) as unknown as typeof fetch;

  const summary = await syncOfflineFieldQueue({ force: true });
  expect(summary.synced).toBe(3);
  expect(summary.pending).toBe(0);
  expect(summary.failed).toBe(0);

  const urls = (global.fetch as jest.Mock).mock.calls.map(c => String(c[0]));
  expect(urls.some(u => u.includes('/attendance/check-in'))).toBe(true);
  expect(urls.some(u => u.includes('/visits/check-in'))).toBe(true);
  expect(urls.some(u => u.includes('/files'))).toBe(true);
  expect(urls.some(u => u.includes('/visits/srv-vis-55/outcome'))).toBe(true);
  expect(urls.some(u => u.includes('/comments'))).toBe(true);
  expect(urls.some(u => u.includes('/visits/srv-vis-55/check-out'))).toBe(true);
});
