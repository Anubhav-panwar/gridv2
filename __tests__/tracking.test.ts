const mockPermissions = {
  fg: 'granted' as 'granted' | 'denied',
  bg: 'granted' as 'granted' | 'denied',
  services: true,
  started: false,
};

type MemPoint = {
  clientEventId: string;
  sessionId: string;
  sequenceNo: number;
  capturedAt: string;
  latitude: number;
  longitude: number;
  accuracyMetres: number | null;
  speedMetresPerSecond: number | null;
  headingDegrees: number | null;
  synchronized: number;
};

const memDb = {
  activeSession: null as { sessionId: string; intervalMs: number; startedAt: string } | null,
  points: [] as MemPoint[],
  fieldBatchPoints: [] as Array<{
    clientEventId: string;
    sessionId: string;
    timestamp: string;
    latitude: number;
    longitude: number;
    accuracyMetres: number | null;
    speedMetresPerSecond: number | null;
    visitId: string | null;
    deviceId: string | null;
    synchronized: number;
  }>,
};

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-task-manager', () => {
  const defined = new Set<string>();
  return {
    isTaskDefined: jest.fn((name: string) => defined.has(name)),
    defineTask: jest.fn((name: string) => {
      defined.add(name);
    }),
  };
});

jest.mock('expo-location', () => ({
  Accuracy: { High: 4, Balanced: 3 },
  ActivityType: { OtherNavigation: 2 },
  hasServicesEnabledAsync: jest.fn(async () => mockPermissions.services),
  getForegroundPermissionsAsync: jest.fn(async () => ({ status: mockPermissions.fg })),
  getBackgroundPermissionsAsync: jest.fn(async () => ({ status: mockPermissions.bg })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: mockPermissions.fg })),
  requestBackgroundPermissionsAsync: jest.fn(async () => ({ status: mockPermissions.bg })),
  hasStartedLocationUpdatesAsync: jest.fn(async () => mockPermissions.started),
  startLocationUpdatesAsync: jest.fn(async () => {
    mockPermissions.started = true;
  }),
  stopLocationUpdatesAsync: jest.fn(async () => {
    mockPermissions.started = false;
  }),
}));

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(async () => ({
    execAsync: jest.fn(async () => undefined),
    withTransactionAsync: jest.fn(async (fn: () => Promise<void>) => fn()),
    getFirstAsync: jest.fn(async (sql: string, ...params: any[]) => {
      if (sql.includes('FROM field_active_session')) {
        return memDb.activeSession ? { ...memDb.activeSession } : null;
      }
      if (sql.includes('MAX(sequenceNo)')) {
        const sid = params[0];
        const rows = memDb.points.filter(p => p.sessionId === sid);
        const max = rows.reduce((m, r) => Math.max(m, r.sequenceNo), -1);
        return { nextSequence: max + 1 };
      }
      if (sql.includes('COUNT(*) AS count') && sql.includes('FROM field_report_gps_points')) {
        return { count: memDb.fieldBatchPoints.filter(p => p.synchronized === 0).length };
      }
      if (sql.includes('COUNT(*) AS count')) {
        return { count: memDb.points.filter(p => p.synchronized === 0).length };
      }
      return null;
    }),
    getAllAsync: jest.fn(async (sql: string, limit = 250) => {
      if (sql.includes('FROM field_report_gps_points WHERE synchronized=0')) {
        return memDb.fieldBatchPoints
          .filter(p => p.synchronized === 0)
          .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
          .slice(0, limit);
      }
      if (sql.includes('FROM field_gps_points WHERE synchronized=0')) {
        return memDb.points
          .filter(p => p.synchronized === 0)
          .sort((a, b) => a.sessionId.localeCompare(b.sessionId) || a.sequenceNo - b.sequenceNo)
          .slice(0, limit);
      }
      return [];
    }),
    runAsync: jest.fn(async (sql: string, ...params: any[]) => {
      if (sql.includes('INSERT INTO field_active_session')) {
        memDb.activeSession = {
          sessionId: params[0],
          intervalMs: params[1],
          startedAt: params[2],
        };
        return { changes: 1 };
      }
      if (sql.includes('DELETE FROM field_active_session')) {
        memDb.activeSession = null;
        return { changes: 1 };
      }
      if (sql.includes('INSERT OR IGNORE INTO field_gps_points')) {
        const [
          clientEventId,
          sessionId,
          sequenceNo,
          capturedAt,
          latitude,
          longitude,
          accuracyMetres,
          speedMetresPerSecond,
          headingDegrees,
        ] = params;
        const dup = memDb.points.some(
          p => p.clientEventId === clientEventId || (p.sessionId === sessionId && p.capturedAt === capturedAt),
        );
        if (dup) return { changes: 0 };
        memDb.points.push({
          clientEventId,
          sessionId,
          sequenceNo,
          capturedAt,
          latitude,
          longitude,
          accuracyMetres,
          speedMetresPerSecond,
          headingDegrees,
          synchronized: 0,
        });
        return { changes: 1 };
      }
      if (sql.includes('INSERT OR IGNORE INTO field_report_gps_points')) {
        const [
          clientEventId,
          sessionId,
          timestamp,
          latitude,
          longitude,
          accuracyMetres,
          speedMetresPerSecond,
          visitId,
          deviceId,
        ] = params;
        const dup = memDb.fieldBatchPoints.some(
          p => p.clientEventId === clientEventId || (p.sessionId === sessionId && p.timestamp === timestamp),
        );
        if (dup) return { changes: 0 };
        memDb.fieldBatchPoints.push({
          clientEventId,
          sessionId,
          timestamp,
          latitude,
          longitude,
          accuracyMetres,
          speedMetresPerSecond,
          visitId,
          deviceId,
          synchronized: 0,
        });
        return { changes: 1 };
      }
      if (sql.includes('UPDATE field_gps_points SET synchronized=1')) {
        const id = params[0];
        const row = memDb.points.find(p => p.clientEventId === id);
        if (row) row.synchronized = 1;
        return { changes: row ? 1 : 0 };
      }
      if (sql.includes('UPDATE field_report_gps_points SET synchronized=1')) {
        const id = params[0];
        const row = memDb.fieldBatchPoints.find(p => p.clientEventId === id);
        if (row) row.synchronized = 1;
        return { changes: row ? 1 : 0 };
      }
      return { changes: 0 };
    }),
  })),
}));

import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { setBearerToken, setCsrfToken } from '../src/lib/api';
import { useAuthStore } from '../src/auth/store';
import {
  LOCATION_TASK,
  getLocalTrackingState,
  queueLocationObjects,
  queueRawGpsSample,
  reconcileTrackingOnResume,
  requestFieldLocationPermissions,
  startFieldTrackingLifecycle,
  stopFieldTrackingLifecycle,
  syncAllLocationQueues,
  syncPendingGps,
} from '../src/field-activity/tracking';

const okJson = (data: unknown, status = 200) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => data } as Response);

beforeEach(async () => {
  jest.clearAllMocks();
  mockPermissions.fg = 'granted';
  mockPermissions.bg = 'granted';
  mockPermissions.services = true;
  mockPermissions.started = false;
  memDb.activeSession = null;
  memDb.points = [];
  memDb.fieldBatchPoints = [];
  await setBearerToken('bearer-tok');
  await setCsrfToken('csrf-tok');
});

test('TaskManager task is registered and permissions enforce services, foreground, and background', async () => {
  expect(TaskManager.isTaskDefined(LOCATION_TASK)).toBe(true);

  mockPermissions.services = false;
  await expect(requestFieldLocationPermissions()).rejects.toThrow(/location services/i);

  mockPermissions.services = true;
  mockPermissions.fg = 'denied';
  await expect(requestFieldLocationPermissions()).rejects.toThrow(/location access/i);

  mockPermissions.fg = 'granted';
  mockPermissions.bg = 'denied';
  await expect(requestFieldLocationPermissions()).rejects.toThrow(/background location/i);

  mockPermissions.bg = 'granted';
  const res = await requestFieldLocationPermissions();
  expect(res.allGranted).toBe(true);
});

test('startFieldTrackingLifecycle reuses active server session and starts background updates once', async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce(okJson({
      data: {
        session: { id: 'ts-1', employeeId: 'emp-1', startedAt: '2026-12-23T04:00:00Z', status: 'active' },
        intervalSeconds: 30,
      },
    }));

  const session = await startFieldTrackingLifecycle('android');
  expect(session.id).toBe('ts-1');
  expect(Location.startLocationUpdatesAsync).toHaveBeenCalledTimes(1);
  expect((global.fetch as jest.Mock).mock.calls[0][0]).toContain('/tracking/status');
  expect((global.fetch as jest.Mock).mock.calls[0][0]).not.toContain('5000');

  // Calling again does not start duplicate OS location updates
  global.fetch = jest.fn()
    .mockResolvedValueOnce(okJson({
      data: {
        session: { id: 'ts-1', employeeId: 'emp-1', startedAt: '2026-12-23T04:00:00Z', status: 'active' },
        intervalSeconds: 30,
      },
    }));
  await startFieldTrackingLifecycle('android');
  expect(Location.startLocationUpdatesAsync).toHaveBeenCalledTimes(1);
});

test('queueLocationObjects deduplicates timestamps, syncPendingGps batches safely, and retries on network failure', async () => {
  memDb.activeSession = { sessionId: 'ts-2', intervalMs: 30000, startedAt: '2026-12-23T04:00:00Z' };
  const ts = Date.parse('2026-12-23T05:00:00.000Z');
  const inserted = await queueLocationObjects([
    { timestamp: ts, coords: { latitude: 17.385, longitude: 78.4867, accuracy: 12, altitude: null, altitudeAccuracy: null, heading: 90, speed: 4.5 } },
    { timestamp: ts, coords: { latitude: 17.385, longitude: 78.4867, accuracy: 12, altitude: null, altitudeAccuracy: null, heading: 90, speed: 4.5 } },
    { timestamp: ts + 30000, coords: { latitude: 17.386, longitude: 78.487, accuracy: 10, altitude: null, altitudeAccuracy: null, heading: 95, speed: 5.0 } },
  ]);
  expect(inserted).toBe(2);

  // Network loss preserves unsent points
  global.fetch = jest.fn().mockRejectedValue(new Error('Network offline'));
  const offlineRes = await syncPendingGps();
  expect(offlineRes.synchronized).toBe(0);
  expect(offlineRes.pending).toBe(2);
  expect(offlineRes.error).toMatch(/Network offline/);

  // Network recovery uploads via /tracking/locations/bulk and marks synchronized
  global.fetch = jest.fn().mockResolvedValue(okJson({ data: { accepted: 2, duplicates: 0, sessionId: 'ts-2' } }));
  const [r1, r2] = await Promise.all([syncPendingGps(), syncPendingGps()]);
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect((global.fetch as jest.Mock).mock.calls[0][0]).toContain('/tracking/locations/bulk');
  expect((global.fetch as jest.Mock).mock.calls[0][1].headers.get('Authorization')).toBe('Bearer bearer-tok');
  expect((global.fetch as jest.Mock).mock.calls[0][1].headers.get('X-CSRF-Token')).toBe('csrf-tok');
  expect(r1.synchronized).toBe(2);
  expect(r2.synchronized).toBe(2);
  expect((await getLocalTrackingState()).pendingCount).toBe(0);
});

test('401 expiration stops local tracking while preserving unsent points; reconcile resumes/stops on restart', async () => {
  memDb.activeSession = { sessionId: 'ts-3', intervalMs: 30000, startedAt: '2026-12-23T04:00:00Z' };
  mockPermissions.started = true;
  await queueLocationObjects([
    { timestamp: Date.parse('2026-12-23T06:00:00.000Z'), coords: { latitude: 17.4, longitude: 78.5, accuracy: 8, altitude: null, altitudeAccuracy: null, heading: 0, speed: 0 } },
  ]);

  global.fetch = jest.fn().mockResolvedValue(okJson({ error: { message: 'Session expired' } }, 401));
  const res = await syncPendingGps();
  expect(res.pending).toBe(1);
  expect(mockPermissions.started).toBe(false);
  expect(memDb.activeSession).toBeNull();

  // App restart with no active session on server stops local tracking
  mockPermissions.started = true;
  global.fetch = jest.fn().mockResolvedValue(okJson({ data: { session: null, intervalSeconds: 30 } }));
  const stateAfterStop = await reconcileTrackingOnResume();
  expect(stateAfterStop.isTaskRunning).toBe(false);
  expect(stateAfterStop.pendingCount).toBe(1);
});

test('stopFieldTrackingLifecycle and signOut stop active tracking cleanly', async () => {
  memDb.activeSession = { sessionId: 'ts-4', intervalMs: 30000, startedAt: '2026-12-23T04:00:00Z' };
  mockPermissions.started = true;
  global.fetch = jest.fn()
    .mockResolvedValueOnce(okJson({ data: { id: 'ts-4', status: 'stopped', endedAt: '2026-12-23T09:00:00Z' } }));

  await stopFieldTrackingLifecycle();
  expect(mockPermissions.started).toBe(false);
  expect(memDb.activeSession).toBeNull();
  expect((global.fetch as jest.Mock).mock.calls[0][0]).toContain('/tracking/stop');

  // Logout triggers tracking stop & logout
  memDb.activeSession = { sessionId: 'ts-5', intervalMs: 30000, startedAt: '2026-12-23T09:10:00Z' };
  mockPermissions.started = true;
  useAuthStore.setState({
    user: { id: 'u1', email: 'rep@clearenergy.ai', displayName: 'Rep', employeeId: 'e1', role: { key: 'MEMBER', name: 'Member' } },
    permissions: [],
    accessToken: 'bearer-tok',
    isLoading: false,
    error: '',
  });
  global.fetch = jest.fn()
    .mockResolvedValueOnce(okJson({ data: { id: 'ts-5', status: 'stopped' } }))
    .mockResolvedValueOnce(okJson({ data: { loggedOut: true } }));

  await useAuthStore.getState().signOut();
  expect(mockPermissions.started).toBe(false);
  expect(useAuthStore.getState().user).toBeNull();
});

test('queueRawGpsSample and syncAllLocationQueues push to both /tracking/locations/bulk and /field/location-batches', async () => {
  memDb.activeSession = { sessionId: 'ts-dual', intervalMs: 30000, startedAt: '2026-12-24T04:00:00Z' };
  await queueRawGpsSample({
    latitude: 17.385,
    longitude: 78.4867,
    accuracyMetres: 10,
    speedMetresPerSecond: 3.2,
    visitId: 'vis-9',
    deviceId: 'android',
    timestampMs: Date.parse('2026-12-24T05:30:00.000Z'),
  });

  global.fetch = jest.fn(async (url: string) => {
    if (String(url).includes('/tracking/locations/bulk')) {
      return okJson({ data: { accepted: 1, duplicates: 0, sessionId: 'ts-dual' } });
    }
    return okJson({ data: { accepted: 1 } });
  }) as unknown as typeof fetch;

  const res = await syncAllLocationQueues();
  expect(res.synchronized).toBe(1);
  expect(res.fieldAccepted).toBe(1);
  expect(res.fieldPending).toBe(0);

  const calls = (global.fetch as jest.Mock).mock.calls.map(c => String(c[0]));
  expect(calls.some(u => u.includes('/tracking/locations/bulk'))).toBe(true);
  expect(calls.some(u => u.includes('/field/location-batches'))).toBe(true);

  // Confirm budget-Android locked-pocket flags were passed to startLocationUpdatesAsync
  mockPermissions.started = false;
  global.fetch = jest.fn().mockResolvedValueOnce(
    okJson({
      data: {
        session: { id: 'ts-dual', employeeId: 'emp-1', startedAt: '2026-12-24T04:00:00Z', status: 'active' },
        intervalSeconds: 30,
      },
    }),
  );
  await startFieldTrackingLifecycle('android');
  const locOpts = (Location.startLocationUpdatesAsync as jest.Mock).mock.calls.at(-1)?.[1];
  expect(locOpts?.deferredUpdatesInterval).toBe(0);
  expect(locOpts?.deferredUpdatesDistance).toBe(0);
  expect(locOpts?.distanceInterval).toBe(0);
  expect(locOpts?.foregroundService?.killServiceOnDestroy).toBe(false);
});
