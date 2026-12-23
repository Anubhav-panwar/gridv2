import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as SQLite from 'expo-sqlite';
import { ApiError, request } from '../lib/api';

export const LOCATION_TASK = 'grid-v2-field-location';
export const DEFAULT_GPS_INTERVAL_MS = Math.max(
  5_000,
  Number(process.env.EXPO_PUBLIC_GPS_INTERVAL_MS ?? 30_000) || 30_000,
);
const DB_NAME = 'grid-field-activity.db';
const MAX_BATCH_SIZE = 250;

export type TrackingSessionRecord = {
  id: string;
  employeeId: string;
  startedAt: string;
  endedAt?: string | null;
  status: 'active' | 'stopped' | string;
  deviceId?: string | null;
};

export type TrackingStatusResponse = {
  session: TrackingSessionRecord | null;
  intervalSeconds: number;
};

export type TrackingBulkResponse = {
  accepted: number;
  duplicates: number;
  sessionId: string;
};

export type TrackingPointInput = {
  capturedAt: string;
  latitude: number;
  longitude: number;
  accuracyMetres?: number | null;
  speedMetresPerSecond?: number | null;
  headingDegrees?: number | null;
};

export type LocalPoint = {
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

export type PermissionStatusSummary = {
  foreground: boolean;
  background: boolean;
  servicesEnabled: boolean;
  allGranted: boolean;
};

export type SyncResult = {
  synchronized: number;
  duplicates: number;
  pending: number;
  error?: string;
};

export type LocalTrackingState = {
  activeSessionId: string | null;
  intervalMs: number;
  pendingCount: number;
  isTaskRunning: boolean;
};

let syncInFlight: Promise<SyncResult> | null = null;
let startInFlight: Promise<TrackingSessionRecord> | null = null;

// ─── Backend Live Tracking API Calls (via shared authenticated client) ───────

export function startTrackingSession(deviceId?: string) {
  return request<{ data: TrackingSessionRecord }>('/tracking/start', {
    method: 'POST',
    body: JSON.stringify(deviceId ? { deviceId: deviceId.slice(0, 191) } : {}),
  });
}

export async function stopTrackingSession(): Promise<{ data: TrackingSessionRecord | null }> {
  try {
    return await request<{ data: TrackingSessionRecord }>('/tracking/stop', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  } catch (err) {
    // 409 means no active session exists on the server; treat as already stopped.
    if (err instanceof ApiError && err.status === 409) {
      return { data: null };
    }
    throw err;
  }
}

export function getTrackingStatus(signal?: AbortSignal) {
  return request<{ data: TrackingStatusResponse }>('/tracking/status', { signal });
}

export function submitTrackingLocationsBulk(sessionId: string, points: TrackingPointInput[]) {
  return request<{ data: TrackingBulkResponse }>('/tracking/locations/bulk', {
    method: 'POST',
    body: JSON.stringify({
      sessionId,
      points: points.slice(0, 1000).map(p => ({
        capturedAt: p.capturedAt,
        latitude: Number(p.latitude),
        longitude: Number(p.longitude),
        ...(p.accuracyMetres != null && p.accuracyMetres >= 0
          ? { accuracyMetres: Number(p.accuracyMetres) }
          : {}),
        ...(p.speedMetresPerSecond != null && p.speedMetresPerSecond >= 0
          ? { speedMetresPerSecond: Number(p.speedMetresPerSecond) }
          : {}),
        ...(p.headingDegrees != null && p.headingDegrees >= 0 && p.headingDegrees <= 360
          ? { headingDegrees: Number(p.headingDegrees) }
          : {}),
      })),
    }),
  });
}

// ─── SQLite Local Queue ──────────────────────────────────────────────────────

async function openTrackingDb() {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS field_gps_points (
      clientEventId TEXT PRIMARY KEY NOT NULL,
      sessionId TEXT NOT NULL,
      sequenceNo INTEGER NOT NULL,
      capturedAt TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      accuracyMetres REAL,
      speedMetresPerSecond REAL,
      headingDegrees REAL,
      synchronized INTEGER NOT NULL DEFAULT 0,
      UNIQUE(sessionId, capturedAt)
    );
    CREATE INDEX IF NOT EXISTS field_gps_pending_idx
      ON field_gps_points(synchronized, sessionId, sequenceNo);
    CREATE TABLE IF NOT EXISTS field_active_session (
      singleton INTEGER PRIMARY KEY NOT NULL CHECK(singleton=1),
      sessionId TEXT NOT NULL,
      intervalMs INTEGER NOT NULL DEFAULT 30000,
      startedAt TEXT
    );
  `);
  return db;
}

export async function queueLocationObjects(
  locations: Location.LocationObject[],
): Promise<number> {
  if (!locations.length) return 0;
  const db = await openTrackingDb();
  const active = await db.getFirstAsync<{ sessionId: string }>(
    'SELECT sessionId FROM field_active_session WHERE singleton=1',
  );
  if (!active?.sessionId) return 0;

  let inserted = 0;
  await db.withTransactionAsync(async () => {
    const last = await db.getFirstAsync<{ nextSequence: number }>(
      'SELECT COALESCE(MAX(sequenceNo), -1) + 1 AS nextSequence FROM field_gps_points WHERE sessionId=?',
      active.sessionId,
    );
    let sequenceNo = last?.nextSequence ?? 0;
    for (const location of locations) {
      const coords = location.coords;
      const capturedAt = new Date(location.timestamp || Date.now()).toISOString();
      const eventId = `${active.sessionId}_${sequenceNo}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      const res = await db.runAsync(
        `INSERT OR IGNORE INTO field_gps_points(
          clientEventId, sessionId, sequenceNo, capturedAt, latitude, longitude,
          accuracyMetres, speedMetresPerSecond, headingDegrees
        ) VALUES(?,?,?,?,?,?,?,?,?)`,
        eventId,
        active.sessionId,
        sequenceNo++,
        capturedAt,
        coords.latitude,
        coords.longitude,
        coords.accuracy != null && coords.accuracy >= 0 ? coords.accuracy : null,
        coords.speed != null && coords.speed >= 0 ? coords.speed : null,
        coords.heading != null && coords.heading >= 0 && coords.heading <= 360
          ? coords.heading
          : null,
      );
      if (res.changes > 0) inserted++;
    }
  });
  return inserted;
}

// Register background location task once in global module scope.
if (!TaskManager.isTaskDefined(LOCATION_TASK)) {
  TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(
    LOCATION_TASK,
    async ({ data, error }) => {
      if (error || !data?.locations?.length) return;
      try {
        await queueLocationObjects(data.locations);
        await syncPendingGps();
      } catch {
        // Unsent points stay persisted in SQLite for next retry.
      }
    },
  );
}

// ─── Foreground & Background Location Permissions (Android & iOS) ─────────────

export async function getFieldLocationPermissionStatus(): Promise<PermissionStatusSummary> {
  const [foreground, background, servicesEnabled] = await Promise.all([
    Location.getForegroundPermissionsAsync(),
    Location.getBackgroundPermissionsAsync(),
    Location.hasServicesEnabledAsync(),
  ]);
  const fg = foreground.status === 'granted';
  const bg = background.status === 'granted';
  return {
    foreground: fg,
    background: bg,
    servicesEnabled,
    allGranted: fg && bg && servicesEnabled,
  };
}

export async function hasFieldLocationPermissions(): Promise<boolean> {
  const status = await getFieldLocationPermissionStatus();
  return status.allGranted;
}

export async function requestFieldLocationPermissions(): Promise<PermissionStatusSummary> {
  const servicesEnabled = await Location.hasServicesEnabledAsync();
  if (!servicesEnabled) {
    throw new Error('Turn on device location services (GPS) before starting route tracking.');
  }
  const foreground = await Location.requestForegroundPermissionsAsync();
  if (foreground.status !== 'granted') {
    throw new Error('Allow location access while using Grid to check in and record your working day.');
  }
  const background = await Location.requestBackgroundPermissionsAsync();
  if (background.status !== 'granted') {
    throw new Error(
      'Allow background location ("Allow all the time" on Android / "Always" on iOS) so route tracking continues while the screen is locked.',
    );
  }
  return {
    foreground: true,
    background: true,
    servicesEnabled: true,
    allGranted: true,
  };
}

// ─── Background Tracking Lifecycle ───────────────────────────────────────────

async function startOsLocationUpdates(sessionId: string, intervalMs: number, startedAt?: string) {
  const db = await openTrackingDb();
  await db.runAsync(
    `INSERT INTO field_active_session(singleton, sessionId, intervalMs, startedAt)
     VALUES(1, ?, ?, ?)
     ON CONFLICT(singleton) DO UPDATE SET
       sessionId=excluded.sessionId,
       intervalMs=excluded.intervalMs,
       startedAt=COALESCE(excluded.startedAt, field_active_session.startedAt)`,
    sessionId,
    intervalMs,
    startedAt || new Date().toISOString(),
  );

  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) {
    return;
  }
  try {
    await Location.startLocationUpdatesAsync(LOCATION_TASK, {
      accuracy: Location.Accuracy.High,
      timeInterval: intervalMs,
      distanceInterval: 0,
      pausesUpdatesAutomatically: false,
      activityType: Location.ActivityType.OtherNavigation,
      foregroundService: {
        notificationTitle: 'Grid · on duty',
        notificationBody: 'Recording your field route while you are checked in.',
      },
      showsBackgroundLocationIndicator: true,
    });
  } catch (error) {
    await db.runAsync('DELETE FROM field_active_session WHERE singleton=1');
    throw error;
  }
}

export async function stopLocalTrackingOnly(): Promise<void> {
  try {
    if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) {
      await Location.stopLocationUpdatesAsync(LOCATION_TASK);
    }
  } catch {
    // Ignore platform errors when stopping unstarted updates.
  }
  try {
    const db = await openTrackingDb();
    await db.runAsync('DELETE FROM field_active_session WHERE singleton=1');
  } catch {
    // Ignore storage cleanup errors on shutdown.
  }
}

export async function startFieldTrackingLifecycle(deviceId?: string): Promise<TrackingSessionRecord> {
  if (startInFlight) return startInFlight;

  const task = (async () => {
    await requestFieldLocationPermissions();

    const statusRes = await getTrackingStatus().catch(() => null);
    const intervalMs = Math.max(
      5_000,
      (statusRes?.data?.intervalSeconds ?? 30) * 1000 || DEFAULT_GPS_INTERVAL_MS,
    );
    const existing = statusRes?.data?.session;
    const session = existing?.status === 'active'
      ? existing
      : (await startTrackingSession(deviceId)).data;

    await startOsLocationUpdates(session.id, intervalMs, session.startedAt);
    return session;
  })();

  startInFlight = task;
  try {
    return await task;
  } finally {
    startInFlight = null;
  }
}

export async function stopFieldTrackingLifecycle(): Promise<void> {
  try {
    await syncPendingGps();
  } catch {
    // Best-effort flush before stopping; remaining points stay in SQLite.
  }
  try {
    await stopTrackingSession();
  } finally {
    await stopLocalTrackingOnly();
  }
}

export async function reconcileTrackingOnResume(): Promise<LocalTrackingState> {
  const statusRes = await getTrackingStatus();
  const session = statusRes.data?.session;
  const intervalMs = Math.max(
    5_000,
    (statusRes.data?.intervalSeconds ?? 30) * 1000 || DEFAULT_GPS_INTERVAL_MS,
  );

  if (session && session.status === 'active') {
    const perms = await getFieldLocationPermissionStatus();
    if (perms.allGranted) {
      await startOsLocationUpdates(session.id, intervalMs, session.startedAt);
    }
    await syncPendingGps().catch(() => undefined);
  } else {
    await stopLocalTrackingOnly();
  }

  return getLocalTrackingState();
}

export async function getLocalTrackingState(): Promise<LocalTrackingState> {
  const [db, isTaskRunning] = await Promise.all([
    openTrackingDb(),
    Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false),
  ]);
  const active = await db.getFirstAsync<{ sessionId: string; intervalMs: number }>(
    'SELECT sessionId, intervalMs FROM field_active_session WHERE singleton=1',
  );
  const pendingRow = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM field_gps_points WHERE synchronized=0',
  );
  return {
    activeSessionId: active?.sessionId ?? null,
    intervalMs: active?.intervalMs ?? DEFAULT_GPS_INTERVAL_MS,
    pendingCount: pendingRow?.count ?? 0,
    isTaskRunning,
  };
}

// ─── Batch Sync with Deduplication & Safe Retry ──────────────────────────────

async function countPendingPoints(): Promise<number> {
  const db = await openTrackingDb();
  const row = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM field_gps_points WHERE synchronized=0',
  );
  return row?.count ?? 0;
}

export async function syncPendingGps(): Promise<SyncResult> {
  if (syncInFlight) return syncInFlight;

  const run = (async (): Promise<SyncResult> => {
    const db = await openTrackingDb();
    const pendingRows = await db.getAllAsync<LocalPoint>(
      'SELECT * FROM field_gps_points WHERE synchronized=0 ORDER BY sessionId, sequenceNo LIMIT ?',
      MAX_BATCH_SIZE,
    );
    if (!pendingRows.length) {
      return { synchronized: 0, duplicates: 0, pending: 0 };
    }

    const groups = new Map<string, LocalPoint[]>();
    for (const row of pendingRows) {
      const list = groups.get(row.sessionId) ?? [];
      list.push(row);
      groups.set(row.sessionId, list);
    }

    let synchronized = 0;
    let duplicates = 0;
    let lastError: string | undefined;

    for (const [sessionId, rows] of groups) {
      try {
        const res = await submitTrackingLocationsBulk(
          sessionId,
          rows.map(r => ({
            capturedAt: r.capturedAt,
            latitude: r.latitude,
            longitude: r.longitude,
            accuracyMetres: r.accuracyMetres,
            speedMetresPerSecond: r.speedMetresPerSecond,
            headingDegrees: r.headingDegrees,
          })),
        );
        await db.withTransactionAsync(async () => {
          for (const row of rows) {
            await db.runAsync(
              'UPDATE field_gps_points SET synchronized=1 WHERE clientEventId=?',
              row.clientEventId,
            );
          }
        });
        synchronized += res.data?.accepted ?? rows.length;
        duplicates += res.data?.duplicates ?? 0;
      } catch (err) {
        if (err instanceof ApiError && err.status === 403) {
          // Stopped or foreign tracking session: discard stale session points and stop local task if active.
          await db.withTransactionAsync(async () => {
            for (const row of rows) {
              await db.runAsync(
                'UPDATE field_gps_points SET synchronized=1 WHERE clientEventId=?',
                row.clientEventId,
              );
            }
          });
          const active = await db.getFirstAsync<{ sessionId: string }>(
            'SELECT sessionId FROM field_active_session WHERE singleton=1',
          );
          if (active?.sessionId === sessionId) {
            await stopLocalTrackingOnly();
          }
          lastError = err.message;
          continue;
        }
        if (err instanceof ApiError && err.status === 401) {
          // Session expired: stop background updates, preserve unsent points for retry after sign-in.
          await stopLocalTrackingOnly();
          lastError = err.message;
          break;
        }
        // Network or transient server error: preserve unsent points in SQLite for retry.
        lastError = err instanceof Error ? err.message : 'Unable to sync pending GPS points.';
      }
    }

    return {
      synchronized,
      duplicates,
      pending: await countPendingPoints(),
      ...(lastError ? { error: lastError } : {}),
    };
  })();

  syncInFlight = run;
  try {
    return await run;
  } finally {
    syncInFlight = null;
  }
}
