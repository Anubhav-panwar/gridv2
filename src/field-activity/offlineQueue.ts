import * as SQLite from 'expo-sqlite';
import { ApiError } from '../lib/api';
import { uploadUploadedFile } from '../services/files';
import { createComment, createNote } from '../services/collaboration';
import {
  attendanceCheckIn,
  attendanceCheckOut,
  recordVisitOutcome,
  visitCheckIn,
  visitCheckOut,
} from '../services/fieldActivity';
import { updateLeadSiteLocation } from '../services/leads';
import { startFieldTrackingLifecycle, stopFieldTrackingLifecycle } from './tracking';

const DB_NAME = 'grid-field-activity.db';
const MEDIA_FOLDER = 'field-queue-media';

export type OfflineMediaDraft = {
  localId: string;
  uri: string;
  name: string;
  mimeType: string;
  kind: 'photo' | 'voice';
  durationSec?: number;
  uploadedFileId?: string;
};

export type OfflineFieldActionKind =
  | 'attendance_checkin'
  | 'attendance_checkout'
  | 'site_pin'
  | 'visit_checkin'
  | 'visit_complete'
  | 'visit_media_note';

export type OfflineFieldActionRow = {
  id: string;
  kind: OfflineFieldActionKind;
  title: string;
  payloadJson: string;
  status: 'pending' | 'failed' | 'synced';
  retryCount: number;
  lastError: string | null;
  createdAt: string;
  syncedAt: string | null;
};

export type SyncPreferences = {
  syncMobileData: boolean;
  wifiPhotosOnly: boolean;
  lastSyncAt: string | null;
  lastSyncError: string | null;
};

export type OfflineFieldOverlay = {
  queuedCheckIn: {
    officeId: string;
    createdAt: string;
    latitude?: number;
    longitude?: number;
  } | null;
  queuedCheckOut: {
    createdAt: string;
  } | null;
  queuedActiveVisit: {
    clientVisitId: string;
    leadId: string;
    checkInAt: string;
    latitude: number;
    longitude: number;
    outsideRadiusReason?: string;
  } | null;
  queuedCompletedClientVisitIds: string[];
  queuedSitePinsByLead: Record<string, { latitude: number; longitude: number }>;
  pendingActionCount: number;
  failedActionCount: number;
};

export type OfflineQueueSyncSummary = {
  synced: number;
  pending: number;
  failed: number;
  lastError?: string;
};

let offlineSyncInFlight: Promise<OfflineQueueSyncSummary> | null = null;

async function openOfflineDb() {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS field_offline_actions (
      id TEXT PRIMARY KEY NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      payloadJson TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      retryCount INTEGER NOT NULL DEFAULT 0,
      lastError TEXT,
      createdAt TEXT NOT NULL,
      syncedAt TEXT
    );
    CREATE INDEX IF NOT EXISTS field_offline_status_idx
      ON field_offline_actions(status, createdAt);
    CREATE TABLE IF NOT EXISTS field_visit_id_map (
      clientVisitId TEXT PRIMARY KEY NOT NULL,
      serverVisitId TEXT NOT NULL,
      serverVersion INTEGER NOT NULL DEFAULT 1,
      createdAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS field_sync_prefs (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
  `);
  return db;
}

export function isRetryableOfflineError(err: unknown): boolean {
  if (err instanceof ApiError) {
    return err.status >= 500 || err.status === 408 || err.status === 429 || err.status === 0;
  }
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    return (
      msg.includes('network') ||
      msg.includes('timed out') ||
      msg.includes('timeout') ||
      msg.includes('abort') ||
      msg.includes('failed to fetch') ||
      msg.includes('offline') ||
      msg.includes('socket') ||
      msg.includes('connection')
    );
  }
  return false;
}

export async function persistMediaToDocuments(input: {
  uri: string;
  name: string;
  mimeType: string;
  kind: 'photo' | 'voice';
  durationSec?: number;
}): Promise<OfflineMediaDraft> {
  const localId = `med_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  let persistentUri = input.uri;
  try {
    const fs = await import('expo-file-system');
    const dir = new fs.Directory(fs.Paths.document, MEDIA_FOLDER);
    if (!dir.exists) {
      dir.create({ intermediates: true, idempotent: true });
    }
    const cleanName = `${localId}_${input.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const dest = new fs.File(dir, cleanName);
    if (!input.uri.includes(`/${MEDIA_FOLDER}/`) && !input.uri.includes(`\\${MEDIA_FOLDER}\\`)) {
      const src = new fs.File(input.uri);
      if (src.exists) {
        await src.copy(dest);
        persistentUri = dest.uri;
      }
    }
  } catch {
    // Fallback to source URI in test/web environments without native file system
  }
  return {
    localId,
    uri: persistentUri,
    name: input.name,
    mimeType: input.mimeType,
    kind: input.kind,
    durationSec: input.durationSec,
  };
}

export async function enqueueFieldAction(input: {
  kind: OfflineFieldActionKind;
  title: string;
  payload: Record<string, unknown>;
}): Promise<OfflineFieldActionRow> {
  const db = await openOfflineDb();
  const id = `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const createdAt = new Date().toISOString();
  const payloadJson = JSON.stringify(input.payload);
  await db.runAsync(
    `INSERT INTO field_offline_actions(id, kind, title, payloadJson, status, retryCount, createdAt)
     VALUES(?, ?, ?, ?, 'pending', 0, ?)`,
    id,
    input.kind,
    input.title,
    payloadJson,
    createdAt,
  );
  return {
    id,
    kind: input.kind,
    title: input.title,
    payloadJson,
    status: 'pending',
    retryCount: 0,
    lastError: null,
    createdAt,
    syncedAt: null,
  };
}

export async function listOfflineFieldActions(includeSynced = false): Promise<OfflineFieldActionRow[]> {
  const db = await openOfflineDb();
  const sql = includeSynced
    ? 'SELECT * FROM field_offline_actions ORDER BY createdAt ASC LIMIT 200'
    : "SELECT * FROM field_offline_actions WHERE status IN ('pending', 'failed') ORDER BY createdAt ASC LIMIT 200";
  return db.getAllAsync<OfflineFieldActionRow>(sql);
}

export async function retryFailedOfflineActions(): Promise<void> {
  const db = await openOfflineDb();
  await db.runAsync("UPDATE field_offline_actions SET status='pending', lastError=NULL WHERE status='failed'");
}

export async function clearSyncedOfflineActions(): Promise<void> {
  const db = await openOfflineDb();
  await db.runAsync("DELETE FROM field_offline_actions WHERE status='synced'");
}

export async function getSyncPreferences(): Promise<SyncPreferences> {
  const db = await openOfflineDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM field_sync_prefs');
  const map = new Map(rows.map(r => [r.key, r.value]));
  return {
    syncMobileData: map.get('syncMobileData') !== 'false',
    wifiPhotosOnly: map.get('wifiPhotosOnly') === 'true',
    lastSyncAt: map.get('lastSyncAt') || null,
    lastSyncError: map.get('lastSyncError') || null,
  };
}

export async function setSyncPreference(
  key: 'syncMobileData' | 'wifiPhotosOnly' | 'lastSyncAt' | 'lastSyncError',
  value: string | boolean | null,
): Promise<void> {
  const db = await openOfflineDb();
  if (value === null) {
    await db.runAsync('DELETE FROM field_sync_prefs WHERE key=?', key);
    return;
  }
  await db.runAsync(
    `INSERT INTO field_sync_prefs(key, value) VALUES(?, ?)
     ON CONFLICT(key) DO UPDATE SET value=excluded.value`,
    key,
    String(value),
  );
}

export async function getCachedMediaBytes(): Promise<number> {
  try {
    const fs = await import('expo-file-system');
    const dir = new fs.Directory(fs.Paths.document, MEDIA_FOLDER);
    if (!dir.exists) return 0;
    let total = 0;
    for (const entry of dir.list()) {
      if (entry instanceof fs.File && entry.exists) {
        total += entry.size ?? 0;
      }
    }
    return total;
  } catch {
    return 0;
  }
}

export async function clearSyncedMediaCache(): Promise<number> {
  try {
    const pendingRows = await listOfflineFieldActions(false);
    const activeUris = new Set<string>();
    for (const row of pendingRows) {
      const payload = JSON.parse(row.payloadJson || '{}') as {
        media?: OfflineMediaDraft[];
        photos?: OfflineMediaDraft[];
        voiceNote?: OfflineMediaDraft | null;
      };
      for (const m of [...(payload.media || []), ...(payload.photos || [])]) {
        if (m?.uri) activeUris.add(m.uri);
      }
      if (payload.voiceNote?.uri) activeUris.add(payload.voiceNote.uri);
    }

    const fs = await import('expo-file-system');
    const dir = new fs.Directory(fs.Paths.document, MEDIA_FOLDER);
    if (!dir.exists) return 0;
    let removed = 0;
    for (const entry of dir.list()) {
      if (entry instanceof fs.File && entry.exists && !activeUris.has(entry.uri)) {
        entry.delete();
        removed++;
      }
    }
    return removed;
  } catch {
    return 0;
  }
}

export async function getOptimisticOfflineOverlay(): Promise<OfflineFieldOverlay> {
  const rows = await listOfflineFieldActions(false);
  let queuedCheckIn: OfflineFieldOverlay['queuedCheckIn'] = null;
  let queuedCheckOut: OfflineFieldOverlay['queuedCheckOut'] = null;
  let queuedActiveVisit: OfflineFieldOverlay['queuedActiveVisit'] = null;
  const queuedCompletedClientVisitIds: string[] = [];
  const queuedSitePinsByLead: Record<string, { latitude: number; longitude: number }> = {};
  let pendingActionCount = 0;
  let failedActionCount = 0;

  for (const row of rows) {
    if (row.status === 'pending') pendingActionCount++;
    if (row.status === 'failed') failedActionCount++;

    let payload: Record<string, any> = {};
    try {
      payload = JSON.parse(row.payloadJson || '{}');
    } catch {
      continue;
    }

    if (row.kind === 'attendance_checkin') {
      queuedCheckIn = {
        officeId: String(payload.officeId || ''),
        createdAt: row.createdAt,
        latitude: typeof payload.latitude === 'number' ? payload.latitude : undefined,
        longitude: typeof payload.longitude === 'number' ? payload.longitude : undefined,
      };
      queuedCheckOut = null;
    } else if (row.kind === 'attendance_checkout') {
      queuedCheckOut = { createdAt: row.createdAt };
    } else if (row.kind === 'site_pin' && payload.leadId) {
      queuedSitePinsByLead[String(payload.leadId)] = {
        latitude: Number(payload.latitude),
        longitude: Number(payload.longitude),
      };
    } else if (row.kind === 'visit_checkin') {
      queuedActiveVisit = {
        clientVisitId: String(payload.clientVisitId || row.id),
        leadId: String(payload.leadId || ''),
        checkInAt: String(payload.checkInAt || row.createdAt),
        latitude: Number(payload.latitude || 0),
        longitude: Number(payload.longitude || 0),
        outsideRadiusReason: payload.outsideRadiusReason,
      };
    } else if (row.kind === 'visit_complete') {
      const targetId = String(payload.clientVisitId || payload.visitId || '');
      if (targetId) queuedCompletedClientVisitIds.push(targetId);
      if (queuedActiveVisit && (queuedActiveVisit.clientVisitId === targetId || queuedActiveVisit.leadId === payload.leadId)) {
        queuedActiveVisit = null;
      }
    }
  }

  return {
    queuedCheckIn,
    queuedCheckOut,
    queuedActiveVisit,
    queuedCompletedClientVisitIds,
    queuedSitePinsByLead,
    pendingActionCount,
    failedActionCount,
  };
}

async function resolveVisitReference(
  db: SQLite.SQLiteDatabase,
  payload: Record<string, any>,
): Promise<{ visitId: string; version: number }> {
  if (payload.clientVisitId) {
    const mapped = await db.getFirstAsync<{ serverVisitId: string; serverVersion: number }>(
      'SELECT serverVisitId, serverVersion FROM field_visit_id_map WHERE clientVisitId=?',
      String(payload.clientVisitId),
    );
    if (mapped?.serverVisitId) {
      return { visitId: mapped.serverVisitId, version: mapped.serverVersion || 1 };
    }
    throw new Error('Queued visit check-in must sync before completing visit checkout.');
  }
  return {
    visitId: String(payload.visitId || ''),
    version: Number(payload.version || 1),
  };
}

async function uploadPendingDraftMedia(
  db: SQLite.SQLiteDatabase,
  row: OfflineFieldActionRow,
  payload: Record<string, any>,
  visitId: string,
): Promise<{ attachmentIds: string[]; voiceFileId?: string }> {
  const photos: OfflineMediaDraft[] = Array.isArray(payload.photos) ? payload.photos : [];
  const voiceNote: OfflineMediaDraft | null = payload.voiceNote || null;
  const attachmentIds: string[] = [];
  let changed = false;

  for (const photo of photos) {
    if (photo.uploadedFileId) {
      attachmentIds.push(photo.uploadedFileId);
      continue;
    }
    const up = await uploadUploadedFile({
      uri: photo.uri,
      name: photo.name,
      mimeType: photo.mimeType,
      purpose: 'visit-photo',
      entityType: 'visits',
      entityId: visitId,
    });
    photo.uploadedFileId = up.data.id;
    attachmentIds.push(up.data.id);
    changed = true;
  }

  let voiceFileId: string | undefined;
  if (voiceNote) {
    if (voiceNote.uploadedFileId) {
      voiceFileId = voiceNote.uploadedFileId;
    } else {
      const up = await uploadUploadedFile({
        uri: voiceNote.uri,
        name: voiceNote.name,
        mimeType: voiceNote.mimeType,
        purpose: 'visit-voice-note',
        entityType: 'visits',
        entityId: visitId,
      });
      voiceNote.uploadedFileId = up.data.id;
      voiceFileId = up.data.id;
      changed = true;
    }
  }

  if (changed) {
    await db.runAsync(
      'UPDATE field_offline_actions SET payloadJson=? WHERE id=?',
      JSON.stringify({ ...payload, photos, voiceNote }),
      row.id,
    );
  }

  return { attachmentIds, voiceFileId };
}

export async function syncOfflineFieldQueue(options: { force?: boolean } = {}): Promise<OfflineQueueSyncSummary> {
  if (offlineSyncInFlight) return offlineSyncInFlight;

  const run = (async (): Promise<OfflineQueueSyncSummary> => {
    const db = await openOfflineDb();
    const sql = options.force
      ? "SELECT * FROM field_offline_actions WHERE status IN ('pending', 'failed') ORDER BY createdAt ASC LIMIT 100"
      : "SELECT * FROM field_offline_actions WHERE status='pending' ORDER BY createdAt ASC LIMIT 100";
    const rows = await db.getAllAsync<OfflineFieldActionRow>(sql);

    if (!rows.length) {
      const failedRow = await db.getFirstAsync<{ count: number }>(
        "SELECT COUNT(*) AS count FROM field_offline_actions WHERE status='failed'",
      );
      return { synced: 0, pending: 0, failed: failedRow?.count ?? 0 };
    }

    let synced = 0;
    let lastError: string | undefined;

    for (const row of rows) {
      const payload = JSON.parse(row.payloadJson || '{}') as Record<string, any>;
      try {
        if (row.kind === 'attendance_checkin') {
          try {
            await attendanceCheckIn({
              officeId: payload.officeId,
              latitude: payload.latitude,
              longitude: payload.longitude,
              accuracyMetres: payload.accuracyMetres,
              outsideRadiusReason: payload.outsideRadiusReason,
              locationUnavailableReason: payload.locationUnavailableReason,
            });
          } catch (e) {
            if (!(e instanceof ApiError && e.status === 409 && /already/i.test(e.message))) {
              throw e;
            }
          }
          await startFieldTrackingLifecycle(payload.deviceId).catch(() => undefined);
        } else if (row.kind === 'attendance_checkout') {
          try {
            await attendanceCheckOut({
              latitude: payload.latitude,
              longitude: payload.longitude,
              accuracyMetres: payload.accuracyMetres,
              locationUnavailableReason: payload.locationUnavailableReason,
            });
          } catch (e) {
            if (!(e instanceof ApiError && e.status === 409)) {
              throw e;
            }
          }
          await stopFieldTrackingLifecycle().catch(() => undefined);
        } else if (row.kind === 'site_pin') {
          await updateLeadSiteLocation(payload.leadId, {
            latitude: payload.latitude,
            longitude: payload.longitude,
            accuracyMetres: payload.accuracyMetres,
            address: payload.address,
            version: Number(payload.version || 1),
          });
        } else if (row.kind === 'visit_checkin') {
          const res = await visitCheckIn({
            leadId: payload.leadId,
            latitude: payload.latitude,
            longitude: payload.longitude,
            accuracyMetres: payload.accuracyMetres,
            outsideRadiusReason: payload.outsideRadiusReason,
            objective: payload.objective,
          });
          if (payload.clientVisitId && res.data?.id) {
            await db.runAsync(
              `INSERT INTO field_visit_id_map(clientVisitId, serverVisitId, serverVersion, createdAt)
               VALUES(?, ?, ?, ?)
               ON CONFLICT(clientVisitId) DO UPDATE SET
                 serverVisitId=excluded.serverVisitId,
                 serverVersion=excluded.serverVersion`,
              String(payload.clientVisitId),
              res.data.id,
              res.data.version || 1,
              new Date().toISOString(),
            );
          }
        } else if (row.kind === 'visit_complete') {
          const { visitId, version } = await resolveVisitReference(db, payload);
          const { attachmentIds, voiceFileId } = await uploadPendingDraftMedia(db, row, payload, visitId);
          const outcomeRes = await recordVisitOutcome(visitId, {
            outcomeId: payload.outcomeId,
            objectiveResult: payload.objectiveResult || 'Completed',
            nextStepTypeId: payload.nextStepTypeId,
            nextStepText: payload.nextStepText,
            followUpDate: payload.followUpDate,
            notes: payload.notes,
            attachmentIds,
            version,
          });
          const nextVer = outcomeRes.data?.version || version + 1;

          if (voiceFileId || attachmentIds.length > 0 || (payload.notes && String(payload.notes).trim())) {
            await createComment({
              entityType: 'visits',
              entityId: visitId,
              text: String(payload.notes || '').trim() || (voiceFileId ? 'Voice note attached' : 'Visit photo attached'),
              attachmentIds: attachmentIds.length > 0 ? attachmentIds : undefined,
              voiceFileId,
            }).catch(() => undefined);
          }

          await visitCheckOut(visitId, {
            latitude: payload.latitude,
            longitude: payload.longitude,
            accuracyMetres: payload.accuracyMetres,
            locationUnavailableReason: payload.locationUnavailableReason,
            version: nextVer,
          });
        } else if (row.kind === 'visit_media_note') {
          const { visitId } = await resolveVisitReference(db, payload);
          const { attachmentIds, voiceFileId } = await uploadPendingDraftMedia(db, row, payload, visitId);
          const text = String(payload.text || '').trim();
          if (voiceFileId) {
            await createComment({
              entityType: 'visits',
              entityId: visitId,
              text: text || 'Visit voice note',
              attachmentIds: attachmentIds.length > 0 ? attachmentIds : undefined,
              voiceFileId,
            });
          } else {
            await createNote({
              entityType: 'visits',
              entityId: visitId,
              text: text || 'Visit attachment',
              attachmentIds: attachmentIds.length > 0 ? attachmentIds : undefined,
            });
          }
        }

        await db.runAsync(
          "UPDATE field_offline_actions SET status='synced', syncedAt=?, lastError=NULL WHERE id=?",
          new Date().toISOString(),
          row.id,
        );
        synced++;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Offline sync error';
        lastError = msg;
        if (isRetryableOfflineError(err)) {
          await db.runAsync(
            'UPDATE field_offline_actions SET retryCount=retryCount+1, lastError=? WHERE id=?',
            msg,
            row.id,
          );
          break; // Preserve FIFO ordering while offline
        }
        await db.runAsync(
          "UPDATE field_offline_actions SET status='failed', retryCount=retryCount+1, lastError=? WHERE id=?",
          msg,
          row.id,
        );
      }
    }

    const pendingRow = await db.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) AS count FROM field_offline_actions WHERE status='pending'",
    );
    const failedRow = await db.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) AS count FROM field_offline_actions WHERE status='failed'",
    );
    const nowIso = new Date().toISOString();
    await setSyncPreference('lastSyncAt', nowIso);
    await setSyncPreference('lastSyncError', lastError ?? null);

    return {
      synced,
      pending: pendingRow?.count ?? 0,
      failed: failedRow?.count ?? 0,
      ...(lastError ? { lastError } : {}),
    };
  })();

  offlineSyncInFlight = run;
  try {
    return await run;
  } finally {
    offlineSyncInFlight = null;
  }
}
