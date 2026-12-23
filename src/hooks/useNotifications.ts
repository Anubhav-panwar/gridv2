import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../auth/store';
import { showLocalNotification, syncBadgeCount } from '../lib/notificationsBridge';
import {
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationRecord,
} from '../services/notifications';

const initializedUsers = new Set<string>();
const seenIdsByUser = new Map<string, Set<string>>();

export function useNotifications(enabled = true) {
  const user = useAuthStore(s => s.user);
  const query = useQuery({
    queryKey: ['notifications', user?.id],
    enabled: enabled && !!user,
    refetchInterval: 30_000,
    queryFn: ({ signal }) => getMyNotifications(user!, signal),
  });

  const userIdRef = useRef(user?.id);
  userIdRef.current = user?.id;

  useEffect(() => {
    const uid = userIdRef.current;
    const list = query.data;
    if (!uid || !list) return;

    const unreadCount = list.filter(n => !n.readAt).length;
    void syncBadgeCount(unreadCount);

    let seen = seenIdsByUser.get(uid);
    if (!seen) {
      seen = new Set<string>();
      seenIdsByUser.set(uid, seen);
    }

    if (!initializedUsers.has(uid)) {
      for (const n of list) seen.add(n.id);
      initializedUsers.add(uid);
      return;
    }

    for (const n of list) {
      if (seen.has(n.id)) continue;
      seen.add(n.id);
      if (!n.readAt) {
        void showLocalNotification({
          title: n.title || 'Grid Notification',
          body: n.message ? n.message.replace(/\*\*/g, '').trim() : undefined,
          data: { entityType: n.entityType, entityId: n.entityId },
        });
      }
    }
  }, [query.data]);

  return query;
}

export function useMarkNotificationRead() {
  const client = useQueryClient();
  const user = useAuthStore(s => s.user);
  return useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => client.invalidateQueries({ queryKey: ['notifications', user?.id] }),
  });
}

export function useMarkAllNotificationsRead() {
  const client = useQueryClient();
  const user = useAuthStore(s => s.user);
  return useMutation({
    mutationFn: (items: NotificationRecord[]) => markAllNotificationsRead(items),
    onSuccess: () => client.invalidateQueries({ queryKey: ['notifications', user?.id] }),
  });
}
