import { request } from '../lib/api';
import type { AuthUser } from '../auth/store';

export type NotificationRecord = { id: string; title?: string; message?: string; readAt?: string | null; createdAt?: string; recipientIds?: string[]; ownerId?: string; entityId?: string; entityType?: string };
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
