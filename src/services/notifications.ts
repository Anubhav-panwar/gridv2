import { request } from '../lib/api';
import type { AuthUser } from '../auth/store';

export type NotificationRecord = {
  id: string;
  title?: string;
  message?: string;
  readAt?: string | null;
  createdAt?: string;
  recipientIds?: string[];
  ownerId?: string;
  entityId?: string;
  entityType?: string;
  kind?: string;
  type?: string;
};

export type NotificationSettings = {
  events?: string[];
  quietHoursEnabled?: boolean;
  quietFrom?: string | null;
  quietUntil?: string | null;
  urgentBypass?: boolean;
  digestEnabled?: boolean;
  digestTime?: string | null;
  version?: number;
};

type Page = { data: NotificationRecord[]; meta: { page: number; pageSize: number; total: number } };

export async function getMyNotifications(user: AuthUser, signal?: AbortSignal): Promise<NotificationRecord[]> {
  const items: NotificationRecord[] = [];
  let page = 1;
  for (;;) {
    const result = await request<Page>(`/notifications?page=${page}&pageSize=200`, { signal });
    if (!Array.isArray(result.data) || !result.meta) throw new Error('Invalid notifications response.');
    items.push(...result.data);
    if (items.length >= result.meta.total || result.data.length === 0) break;
    page++;
  }
  // The backend currently returns all visible notifications for Admin, and ignores unreadOnly.
  const ids = new Set([user.id, user.employeeId].filter((x): x is string => Boolean(x)));
  return items.filter(n => n.recipientIds?.some(id => ids.has(id)) || (n.ownerId && ids.has(n.ownerId)));
}

export function markNotificationRead(id: string) {
  return request<{ data: NotificationRecord }>(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });
}

export async function markAllNotificationsRead(notifications: NotificationRecord[]): Promise<NotificationRecord[]> {
  const unread = notifications.filter(n => !n.readAt);
  if (!unread.length) return [];
  const results = await Promise.all(unread.map(n => markNotificationRead(n.id)));
  return results.map(r => r.data);
}

export function getNotificationSettings(signal?: AbortSignal) {
  return request<{ data: NotificationSettings }>('/settings/notifications', { signal });
}

export function updateNotificationSettings(body: Required<Pick<NotificationSettings, 'events' | 'version'>> & Omit<NotificationSettings, 'events' | 'version'>) {
  return request<{ data: NotificationSettings }>('/settings/notifications', {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}
