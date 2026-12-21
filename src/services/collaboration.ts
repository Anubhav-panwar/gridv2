import { request } from '../lib/api';
import type { CommentItem } from '../v101/types';

export type ServerComment = {
  id: string;
  entityType: string;
  entityId: string;
  text?: string;
  parentCommentId?: string | null;
  mentionedUserIds?: string[];
  attachmentIds?: string[];
  voiceFileId?: string | null;
  internal?: boolean;
  pinned?: boolean;
  ownerId?: string;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
  version: number;
  reactions?: Array<{ id?: string; code: string; createdBy?: string }>;
};

export type ServerNote = {
  id: string;
  entityType: string;
  entityId: string;
  text: string;
  attachmentIds?: string[];
  internal?: boolean;
  ownerId?: string;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
  version: number;
};

export type ServerReminder = {
  id: string;
  entityType: string;
  entityId: string;
  recipientIds: string[];
  channels: Array<'App' | 'Email' | 'WhatsApp'>;
  message: string;
  scheduleType: 'now' | 'once' | 'daily';
  scheduledAt?: string;
  repeatTime?: string;
  repeatUntil?: string;
  status?: string;
  ownerId?: string;
  createdBy?: string;
  createdAt?: string;
  version: number;
};

// ─── Comments ─────────────────────────────────────────────────────────────────

export const listComments = (entityType: string, entityId: string, page = 1, signal?: AbortSignal) =>
  request<{ data: ServerComment[]; meta?: { page: number; pageSize: number; total: number } }>(
    `/comments?entityType=${encodeURIComponent(entityType)}&entityId=${encodeURIComponent(entityId)}&page=${page}&pageSize=100`,
    { signal },
  );

export const createComment = (input: {
  entityType: string;
  entityId: string;
  text?: string;
  parentCommentId?: string;
  mentionedUserIds?: string[];
  attachmentIds?: string[];
  voiceFileId?: string;
  internal?: boolean;
}) =>
  request<{ data: ServerComment }>('/comments', {
    method: 'POST',
    body: JSON.stringify(input),
  });

export const updateComment = (id: string, body: { text?: string; internal?: boolean; version: number }) =>
  request<{ data: ServerComment }>(`/comments/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });

export const deleteComment = (id: string, version: number) =>
  request<{ data: { id: string } }>(
    `/comments/${encodeURIComponent(id)}?version=${encodeURIComponent(String(version))}`,
    { method: 'DELETE' },
  );

export const pinComment = (id: string, pinned: boolean, version: number) =>
  request<{ data: ServerComment }>(`/comments/${encodeURIComponent(id)}/pin`, {
    method: 'PATCH',
    body: JSON.stringify({ pinned, version }),
  });

export const addCommentReaction = (id: string, reactionCode: string) =>
  request<{ data: unknown }>(`/comments/${encodeURIComponent(id)}/reactions`, {
    method: 'POST',
    body: JSON.stringify({ reactionCode }),
  });

export const removeCommentReaction = (id: string, reactionCode: string) =>
  request<{ data: unknown }>(
    `/comments/${encodeURIComponent(id)}/reactions/${encodeURIComponent(reactionCode)}`,
    { method: 'DELETE' },
  );

// ─── Notes ────────────────────────────────────────────────────────────────────

export const listNotes = (entityType: string, entityId: string, page = 1, signal?: AbortSignal) =>
  request<{ data: ServerNote[]; meta?: { page: number; pageSize: number; total: number } }>(
    `/notes?entityType=${encodeURIComponent(entityType)}&entityId=${encodeURIComponent(entityId)}&page=${page}&pageSize=50`,
    { signal },
  );

export const createNote = (input: {
  entityType: string;
  entityId: string;
  text: string;
  attachmentIds?: string[];
  internal?: boolean;
}) =>
  request<{ data: ServerNote }>('/notes', {
    method: 'POST',
    body: JSON.stringify(input),
  });

export const updateNote = (id: string, body: { text: string; version: number; attachmentIds?: string[] }) =>
  request<{ data: ServerNote }>(`/notes/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });

export const deleteNote = (id: string, version: number) =>
  request<{ data: { id: string } }>(
    `/notes/${encodeURIComponent(id)}?version=${encodeURIComponent(String(version))}`,
    { method: 'DELETE' },
  );

// ─── Reminders ────────────────────────────────────────────────────────────────

export const listReminders = (
  entityType?: string,
  entityId?: string,
  page = 1,
  signal?: AbortSignal,
) => {
  const params = new URLSearchParams({ page: String(page), pageSize: '50' });
  if (entityType) params.set('entityType', entityType);
  if (entityId) params.set('entityId', entityId);
  return request<{ data: ServerReminder[]; meta?: { page: number; pageSize: number; total: number } }>(
    `/reminders?${params.toString()}`,
    { signal },
  );
};

export const createReminder = (input: {
  entityType: string;
  entityId: string;
  recipientIds: string[];
  channels: Array<'App' | 'Email' | 'WhatsApp'>;
  message: string;
  scheduleType: 'now' | 'once' | 'daily';
  scheduledAt?: string;
  repeatTime?: string;
  repeatUntil?: string;
}) =>
  request<{ data: ServerReminder }>('/reminders', {
    method: 'POST',
    body: JSON.stringify(input),
  });

export const cancelReminder = (id: string, version: number, reason?: string) =>
  request<{ data: ServerReminder }>(`/reminders/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    body: JSON.stringify(reason ? { version, reason } : { version }),
  });

// ─── Mapper ───────────────────────────────────────────────────────────────────

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDayLabel(iso?: string | null): string {
  if (!iso) return '—';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] || m[2]}`;
}

export function mapServerCommentsToUi(
  raw: ServerComment[],
  nameById: Map<string, string>,
): CommentItem[] {
  const byId = new Map<string, ServerComment>();
  raw.forEach(c => byId.set(c.id, c));
  const repliesByParent = new Map<string, CommentItem[]>();

  const toItem = (c: ServerComment): CommentItem => {
    const author =
      (c.ownerId ? nameById.get(c.ownerId) : undefined) ||
      (c.createdBy ? nameById.get(c.createdBy) : undefined) ||
      'Team member';
    const re: Record<string, string[]> = {};
    for (const r of c.reactions || []) {
      const who = (r.createdBy ? nameById.get(r.createdBy) : undefined) || r.createdBy || 'User';
      re[r.code] = [...(re[r.code] || []), who];
    }
    return {
      id: c.id,
      by: author,
      at: formatDayLabel(c.createdAt?.slice(0, 10)),
      text: c.text || '',
      internal: !!c.internal,
      re,
      rp: [],
    };
  };

  for (const c of raw) {
    if (c.parentCommentId && byId.has(c.parentCommentId)) {
      const arr = repliesByParent.get(c.parentCommentId) || [];
      arr.push(toItem(c));
      repliesByParent.set(c.parentCommentId, arr);
    }
  }

  const roots: CommentItem[] = [];
  for (const c of raw) {
    if (!c.parentCommentId || !byId.has(c.parentCommentId)) {
      const item = toItem(c);
      item.rp = repliesByParent.get(c.id) || [];
      roots.push(item);
    }
  }
  return roots;
}
