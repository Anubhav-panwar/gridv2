import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../auth/store';
import {
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationRecord,
} from '../services/notifications';

export function useNotifications(enabled = true) {
  const user = useAuthStore(s => s.user);
  return useQuery({
    queryKey: ['notifications', user?.id],
    enabled: enabled && !!user,
    queryFn: ({ signal }) => getMyNotifications(user!, signal),
  });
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
