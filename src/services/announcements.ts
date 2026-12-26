import * as SecureStore from 'expo-secure-store';
import { ApiError, request } from '../lib/api';
import {
  listAllEmployees,
  type EmployeeProfile,
  type OfficeRecord,
  type RoleRecord,
} from './directory';
import { getFile, getFilePreviewSource, uploadUploadedFile, type ServerFile } from './files';

// ─── Types ────────────────────────────────────────────────────────────────────

export type AnnouncementChannel = 'App' | 'Email' | 'WhatsApp';
export type AnnouncementAudienceType = 'all' | 'roles' | 'offices' | 'people';
export type AnnouncementStatus = 'draft' | 'scheduled' | 'published';

export type ServerAnnouncementRecord = {
  id: string;
  code?: string | null;
  title: string;
  content: string;
  audienceType: AnnouncementAudienceType | string;
  audienceUserIds?: string[];
  audienceOfficeIds?: string[];
  audienceRoleIds?: string[];
  channels: Array<AnnouncementChannel | string>;
  scheduledAt?: string | null;
  publishedAt?: string | null;
  publishAt?: string | null;
  attachmentIds?: string[];
  remindUnreadAfterHours?: string | null;
  status: AnnouncementStatus | string;
  ownerId?: string | null;
  createdBy?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  version: number;
};

export type AnnouncementReadStatusRow = {
  id: string;
  employeeId: string;
  recipientIds?: string[];
  readAt?: string | null;
  parentId?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type AnnouncementDeliveryRow = {
  id: string;
  code?: string;
  channel: AnnouncementChannel | string;
  recipientId: string;
  status: string;
  providerMessageId?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export type CreateAnnouncementInput = {
  title: string;
  content: string;
  audienceType: AnnouncementAudienceType;
  audienceUserIds?: string[];
  audienceOfficeIds?: string[];
  audienceRoleIds?: string[];
  channels: AnnouncementChannel[];
  scheduledAt?: string;
  attachmentIds?: string[];
  remindUnreadAfterHours?: string;
};

export type AnnouncementLookups = {
  employees: EmployeeProfile[];
  roles: RoleRecord[];
  offices: OfficeRecord[];
};

export type RecipientReceiptItem = {
  employeeId: string;
  fullName: string;
  subtitle: string;
  readAt: string | null;
  channelState: Record<AnnouncementChannel, 'read' | 'delivered' | 'pending' | 'failed' | 'off'>;
};

export type AnnouncementReceiptSummary = {
  totalRecipients: number;
  readCount: number;
  unreadCount: number;
  readPercent: number;
  channelStats: Array<{
    channel: AnnouncementChannel;
    enabled: boolean;
    deliveredCount: number;
    readCount: number;
    failedCount: number;
    total: number;
  }>;
  recipients: RecipientReceiptItem[];
};

// ─── Payload Sanitization (Matches Backend Zod `.strict()`) ─────────────────

function cleanIdList(values?: string[]): string[] | undefined {
  if (!Array.isArray(values)) return undefined;
  const cleaned = [...new Set(values.map(v => String(v || '').trim()).filter(Boolean))];
  return cleaned.length > 0 ? cleaned : undefined;
}

export function normalizeScheduledIso(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) throw new Error('Select a scheduled date and time.');
  // Accept YYYY-MM-DD HH:MM or YYYY-MM-DDTHH:MM (local time) and normalize to ISO with offset
  let candidate = trimmed.replace(' ', 'T');
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(candidate)) {
    candidate = `${candidate}:00`;
  }
  const hasZone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(candidate);
  const dt = new Date(candidate);
  if (Number.isNaN(dt.getTime())) {
    throw new Error('Use YYYY-MM-DDTHH:MM format (e.g. 2026-12-28T09:30).');
  }
  if (dt.getTime() <= Date.now()) {
    throw new Error('Scheduled time must be in the future.');
  }
  if (hasZone) return candidate;
  const offsetMin = -dt.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `${candidate}${sign}${hh}:${mm}`;
}

export function sanitizeAnnouncementPayload(
  input: Partial<CreateAnnouncementInput>,
  opts: { isPatch?: boolean; version?: number } = {},
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (input.title !== undefined) payload.title = String(input.title).trim();
  if (input.content !== undefined) payload.content = String(input.content).trim();
  if (input.audienceType !== undefined) payload.audienceType = input.audienceType;

  if (input.audienceType === 'people' || (opts.isPatch && input.audienceUserIds !== undefined)) {
    const ids = cleanIdList(input.audienceUserIds);
    if (ids) payload.audienceUserIds = ids;
  }
  if (input.audienceType === 'offices' || (opts.isPatch && input.audienceOfficeIds !== undefined)) {
    const ids = cleanIdList(input.audienceOfficeIds);
    if (ids) payload.audienceOfficeIds = ids;
  }
  if (input.audienceType === 'roles' || (opts.isPatch && input.audienceRoleIds !== undefined)) {
    const ids = cleanIdList(input.audienceRoleIds);
    if (ids) payload.audienceRoleIds = ids;
  }

  if (input.channels !== undefined) {
    const chans = [...new Set(input.channels.map(c => String(c).trim()).filter(Boolean))];
    payload.channels = chans;
  }
  if (input.scheduledAt) {
    payload.scheduledAt = normalizeScheduledIso(input.scheduledAt);
  }
  const attachments = cleanIdList(input.attachmentIds);
  if (attachments) payload.attachmentIds = attachments;
  if (input.remindUnreadAfterHours !== undefined && String(input.remindUnreadAfterHours).trim()) {
    payload.remindUnreadAfterHours = String(input.remindUnreadAfterHours).trim();
  }
  if (opts.isPatch && opts.version != null) {
    payload.version = opts.version;
  }
  return payload;
}

// ─── API Operations ───────────────────────────────────────────────────────────

async function fetchAllPages<T>(pathPrefix: string, signal?: AbortSignal, maxPages = 6): Promise<T[]> {
  const sep = pathPrefix.includes('?') ? '&' : '?';
  const rows: T[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const res = await request<{ data: T[]; meta?: { page?: number; pageSize?: number; total?: number } }>(
      `${pathPrefix}${sep}page=${page}&pageSize=200`,
      { signal },
    );
    const batch = Array.isArray(res?.data) ? res.data : [];
    rows.push(...batch);
    const total = res?.meta?.total;
    if (total != null ? rows.length >= total : batch.length < 200) break;
    if (batch.length === 0) break;
  }
  return rows;
}

export async function listAnnouncements(signal?: AbortSignal): Promise<ServerAnnouncementRecord[]> {
  const rows = await fetchAllPages<ServerAnnouncementRecord>(
    '/announcements?sortBy=createdAt&sortOrder=desc',
    signal,
  );
  return rows.sort((a, b) => {
    const aTime = String(a.publishedAt || a.scheduledAt || a.createdAt || '');
    const bTime = String(b.publishedAt || b.scheduledAt || b.createdAt || '');
    return bTime.localeCompare(aTime);
  });
}

export async function getAnnouncement(id: string, signal?: AbortSignal): Promise<ServerAnnouncementRecord> {
  const res = await request<{ data: ServerAnnouncementRecord }>(
    `/announcements/${encodeURIComponent(id)}`,
    { signal },
  );
  return res.data;
}

export async function createAnnouncementDraft(
  input: CreateAnnouncementInput,
): Promise<ServerAnnouncementRecord> {
  const cleanTitle = input.title.trim();
  const cleanContent = input.content.trim();
  if (!cleanTitle || !cleanContent) {
    throw new Error('Enter both an announcement title and message.');
  }
  if (!input.channels?.length) {
    throw new Error('Select at least one delivery channel (App, Email, or WhatsApp).');
  }
  if (input.audienceType === 'roles' && !cleanIdList(input.audienceRoleIds)) {
    throw new Error('Select at least one target role.');
  }
  if (input.audienceType === 'offices' && !cleanIdList(input.audienceOfficeIds)) {
    throw new Error('Select at least one target office.');
  }
  if (input.audienceType === 'people' && !cleanIdList(input.audienceUserIds)) {
    throw new Error('Select at least one recipient.');
  }

  const body = sanitizeAnnouncementPayload({
    ...input,
    title: cleanTitle,
    content: cleanContent,
  });
  const res = await request<{ data: ServerAnnouncementRecord }>('/announcements', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return res.data;
}

export async function updateAnnouncementDraft(
  id: string,
  patch: Partial<CreateAnnouncementInput>,
  version: number,
): Promise<ServerAnnouncementRecord> {
  const body = sanitizeAnnouncementPayload(patch, { isPatch: true, version });
  const res = await request<{ data: ServerAnnouncementRecord }>(
    `/announcements/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    },
  );
  return res.data;
}

export async function deleteAnnouncement(id: string, version: number): Promise<void> {
  await request(`/announcements/${encodeURIComponent(id)}?version=${encodeURIComponent(String(version))}`, {
    method: 'DELETE',
  });
}

export async function publishAnnouncement(
  id: string,
  version: number,
): Promise<ServerAnnouncementRecord> {
  const res = await request<{ data: ServerAnnouncementRecord }>(
    `/announcements/${encodeURIComponent(id)}/publish`,
    {
      method: 'POST',
      body: JSON.stringify({ version }),
    },
  );
  return res.data;
}

export async function scheduleAnnouncement(
  id: string,
  scheduledAtRaw: string,
  version: number,
): Promise<ServerAnnouncementRecord> {
  const scheduledAt = normalizeScheduledIso(scheduledAtRaw);
  const res = await request<{ data: ServerAnnouncementRecord }>(
    `/announcements/${encodeURIComponent(id)}/schedule`,
    {
      method: 'POST',
      body: JSON.stringify({ scheduledAt, version }),
    },
  );
  return res.data;
}

export async function cancelAnnouncementSchedule(
  id: string,
  version: number,
): Promise<ServerAnnouncementRecord> {
  const res = await request<{ data: ServerAnnouncementRecord }>(
    `/announcements/${encodeURIComponent(id)}/cancel-schedule`,
    {
      method: 'POST',
      body: JSON.stringify({ version }),
    },
  );
  return res.data;
}

export async function createAndSendAnnouncement(
  input: CreateAnnouncementInput,
  mode: 'draft' | 'now' | 'schedule',
): Promise<ServerAnnouncementRecord> {
  const normalizedScheduledAt =
    mode === 'schedule' ? normalizeScheduledIso(input.scheduledAt || '') : undefined;

  const created = await createAnnouncementDraft({
    ...input,
    scheduledAt: normalizedScheduledAt,
  });

  if (mode === 'draft') return created;
  if (mode === 'now') {
    return publishAnnouncement(created.id, created.version);
  }
  return scheduleAnnouncement(created.id, normalizedScheduledAt!, created.version);
}

/**
 * Records read receipt for the current signed-in user on the backend.
 * Note: backend `/announcements/{id}/read` accepts zero body fields under strict Zod validation.
 */
export async function markAnnouncementRead(id: string): Promise<AnnouncementReadStatusRow> {
  const res = await request<{ data: AnnouncementReadStatusRow }>(
    `/announcements/${encodeURIComponent(id)}/read`,
    { method: 'POST' },
  );
  return res.data;
}

export async function getAnnouncementReadStatus(
  id: string,
  signal?: AbortSignal,
): Promise<AnnouncementReadStatusRow[]> {
  return fetchAllPages<AnnouncementReadStatusRow>(
    `/announcements/${encodeURIComponent(id)}/read-status`,
    signal,
  );
}

export async function getAnnouncementDeliveries(
  id: string,
  signal?: AbortSignal,
): Promise<AnnouncementDeliveryRow[]> {
  return fetchAllPages<AnnouncementDeliveryRow>(
    `/announcements/${encodeURIComponent(id)}/deliveries`,
    signal,
  );
}

export async function remindUnreadRecipients(
  id: string,
  channels: AnnouncementChannel[] = ['App'],
  message?: string,
) {
  const chans = channels.length > 0 ? channels : (['App'] as AnnouncementChannel[]);
  const body: Record<string, unknown> = { channels: chans };
  if (message?.trim()) body.message = message.trim();
  return request<{ data: Record<string, unknown> }>(
    `/announcements/${encodeURIComponent(id)}/remind-unread`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );
}

export async function getAnnouncementLookups(signal?: AbortSignal): Promise<AnnouncementLookups> {
  const safe = async <T,>(fn: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await fn();
    } catch {
      return fallback;
    }
  };
  const [employees, roles, offices] = await Promise.all([
    safe(() => listAllEmployees(signal), [] as EmployeeProfile[]),
    safe(() => fetchAllPages<RoleRecord>('/roles', signal), [] as RoleRecord[]),
    safe(() => fetchAllPages<OfficeRecord>('/offices', signal), [] as OfficeRecord[]),
  ]);
  return { employees, roles, offices };
}

export async function uploadAnnouncementAttachment(input: {
  uri: string;
  name: string;
  mimeType?: string;
}): Promise<ServerFile> {
  const res = await uploadUploadedFile({
    ...input,
    purpose: 'announcement',
  });
  return {
    id: res.data.id,
    originalName: res.data.originalName,
    mimeType: res.data.mimeType,
    sizeBytes: res.data.sizeBytes,
  };
}

export async function fetchAnnouncementFiles(fileIds: string[] = []): Promise<ServerFile[]> {
  if (!fileIds.length) return [];
  const results = await Promise.allSettled(fileIds.map(id => getFile(id)));
  return results
    .filter((r): r is PromiseFulfilledResult<{ data: ServerFile }> => r.status === 'fulfilled')
    .map(r => r.value.data);
}

export { getFilePreviewSource };

// ─── Local Device Read-State Cache (Pairs with POST /announcements/:id/read) ───

const READ_CACHE_PREFIX = 'grid.ann.read.v1.';

export async function loadLocalReadReceipts(userId?: string | null): Promise<Record<string, string>> {
  if (!userId) return {};
  try {
    const raw = await SecureStore.getItemAsync(`${READ_CACHE_PREFIX}${userId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export async function persistLocalReadReceipt(
  userId: string | undefined | null,
  announcementId: string,
  readAt: string,
): Promise<Record<string, string>> {
  const current = await loadLocalReadReceipts(userId);
  const next = { ...current, [announcementId]: readAt };
  if (userId) {
    try {
      await SecureStore.setItemAsync(`${READ_CACHE_PREFIX}${userId}`, JSON.stringify(next));
    } catch {
      // Non-fatal SecureStore limit
    }
  }
  return next;
}

// ─── Presentation, Audience & Receipt Computation Helpers ────────────────────

export function matchingEmployeesForAudience(
  audience: {
    audienceType: AnnouncementAudienceType | string;
    audienceRoleIds?: string[];
    audienceOfficeIds?: string[];
    audienceUserIds?: string[];
  },
  employees: EmployeeProfile[],
): EmployeeProfile[] {
  const activeEmps = employees.filter(e => e.active !== false);
  const type = String(audience.audienceType || 'all').toLowerCase();
  if (type === 'all') return activeEmps;
  if (type === 'roles') {
    const roleSet = new Set((audience.audienceRoleIds || []).map(String));
    return activeEmps.filter(e => e.roleId && roleSet.has(String(e.roleId)));
  }
  if (type === 'offices') {
    const offSet = new Set((audience.audienceOfficeIds || []).map(String));
    return activeEmps.filter(e => e.officeId && offSet.has(String(e.officeId)));
  }
  if (type === 'people') {
    const idSet = new Set((audience.audienceUserIds || []).map(String));
    return activeEmps.filter(
      e => idSet.has(String(e.id)) || (e.userId && idSet.has(String(e.userId))),
    );
  }
  return activeEmps;
}

export function formatAudienceSummary(
  ann: Pick<
    ServerAnnouncementRecord,
    'audienceType' | 'audienceRoleIds' | 'audienceOfficeIds' | 'audienceUserIds'
  >,
  lookups: Partial<AnnouncementLookups> = {},
): string {
  const roles = lookups.roles || [];
  const offices = lookups.offices || [];
  const employees = lookups.employees || [];
  const targetCount = employees.length
    ? matchingEmployeesForAudience(ann, employees).length
    : null;

  let base = 'Everyone';
  if (ann.audienceType === 'roles') {
    const names = (ann.audienceRoleIds || [])
      .map(id => roles.find(r => r.id === id)?.name || id)
      .filter(Boolean);
    base = names.length ? names.join(', ') : 'Selected roles';
  } else if (ann.audienceType === 'offices') {
    const names = (ann.audienceOfficeIds || [])
      .map(id => offices.find(o => o.id === id)?.name || id)
      .filter(Boolean);
    base = names.length ? names.join(', ') : 'Selected offices';
  } else if (ann.audienceType === 'people') {
    const count = ann.audienceUserIds?.length || 0;
    const names = (ann.audienceUserIds || [])
      .slice(0, 2)
      .map(id => employees.find(e => e.id === id || e.userId === id)?.fullName || '')
      .filter(Boolean);
    base =
      names.length > 0 && count <= 2
        ? names.join(', ')
        : `${count} ${count === 1 ? 'person' : 'people'}`;
  }

  return targetCount != null && employees.length > 0 ? `${base} (${targetCount})` : base;
}

export function buildAnnouncementReceiptSummary(
  ann: Pick<ServerAnnouncementRecord, 'channels'>,
  readRows: AnnouncementReadStatusRow[],
  deliveries: AnnouncementDeliveryRow[],
  employees: EmployeeProfile[],
): AnnouncementReceiptSummary {
  const empById = new Map(employees.map(e => [String(e.id), e]));
  const enabledSet = new Set(ann.channels.map(c => String(c) as AnnouncementChannel));

  const recipMap = new Map<string, AnnouncementReadStatusRow>();
  for (const r of readRows) {
    if (r?.employeeId) recipMap.set(String(r.employeeId), r);
  }
  for (const d of deliveries) {
    if (d?.recipientId && !recipMap.has(String(d.recipientId))) {
      recipMap.set(String(d.recipientId), {
        id: `del-${d.recipientId}`,
        employeeId: String(d.recipientId),
        readAt: null,
      });
    }
  }

  const deliveriesByEmpChan = new Map<string, string>();
  for (const d of deliveries) {
    const key = `${d.recipientId}:${d.channel}`;
    const prev = deliveriesByEmpChan.get(key);
    const next = String(d.status || '').toLowerCase();
    // Prefer delivered/accepted/read over pending
    if (!prev || next === 'read' || next === 'delivered' || next === 'accepted') {
      deliveriesByEmpChan.set(key, next);
    }
  }

  const recipients: RecipientReceiptItem[] = [...recipMap.values()]
    .map(row => {
      const emp = empById.get(String(row.employeeId));
      const fullName = emp?.fullName || emp?.name || `Employee ${String(row.employeeId).slice(0, 6)}`;
      const subtitle = emp?.workEmail || emp?.phone || '';
      const readAt = row.readAt || null;

      const stateFor = (
        chan: AnnouncementChannel,
      ): 'read' | 'delivered' | 'pending' | 'failed' | 'off' => {
        if (!enabledSet.has(chan)) return 'off';
        if (chan === 'App' && readAt) return 'read';
        const st = deliveriesByEmpChan.get(`${row.employeeId}:${chan}`);
        if (st === 'read') return 'read';
        if (st === 'delivered' || st === 'accepted' || st === 'sent') return 'delivered';
        if (st === 'failed' || st === 'bounced') return 'failed';
        return 'pending';
      };

      return {
        employeeId: String(row.employeeId),
        fullName,
        subtitle,
        readAt,
        channelState: {
          App: stateFor('App'),
          Email: stateFor('Email'),
          WhatsApp: stateFor('WhatsApp'),
        },
      };
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'en', { sensitivity: 'base' }));

  const totalRecipients = recipients.length;
  const readCount = recipients.filter(r => Boolean(r.readAt)).length;
  const unreadCount = Math.max(0, totalRecipients - readCount);
  const readPercent = totalRecipients > 0 ? Math.round((readCount / totalRecipients) * 100) : 0;

  const channelStats = (['App', 'Email', 'WhatsApp'] as AnnouncementChannel[]).map(channel => {
    const enabled = enabledSet.has(channel);
    let deliveredCount = 0;
    let chanReadCount = 0;
    let failedCount = 0;
    for (const r of recipients) {
      const st = r.channelState[channel];
      if (st === 'read') {
        chanReadCount++;
        deliveredCount++;
      } else if (st === 'delivered') {
        deliveredCount++;
      } else if (st === 'failed') {
        failedCount++;
      }
    }
    return {
      channel,
      enabled,
      deliveredCount,
      readCount: chanReadCount,
      failedCount,
      total: totalRecipients,
    };
  });

  return {
    totalRecipients,
    readCount,
    unreadCount,
    readPercent,
    channelStats,
    recipients,
  };
}

export function isAnnouncementPublishErrorRecoverable(err: unknown): boolean {
  return err instanceof ApiError && err.status === 409;
}
