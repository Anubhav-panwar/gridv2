import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { canManageTeam, hasModuleAccess } from '../auth/roles';
import { useAuthStore } from '../auth/store';
import { showLocalNotification, syncBadgeCount, wasPushRecentlyReceived } from '../lib/notificationsBridge';
import { getToday } from '../services/dashboard';
import { getFieldDayReport, todayIstDate } from '../services/fieldActivity';
import { listLeaveRequests } from '../services/leaves';
import {
  deriveMockupInboxEvents,
  fetchNotificationPolicySafe,
  fireOnceForDerivedEvents,
  loadDerivedReadMap,
  markAllDerivedNotificationsRead,
  markDerivedNotificationRead,
  type DerivedInboxNotification,
} from '../services/notificationEvents';
import {
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationRecord,
} from '../services/notifications';

const initializedUsers = new Set<string>();
const seenIdsByUser = new Map<string, Set<string>>();

export function resetNotificationsHookCache() {
  initializedUsers.clear();
  seenIdsByUser.clear();
}

export function useNotifications(enabled = true) {
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role?.key || 'MEMBER';
  const isManager = canManageTeam(roleKey);
  const isAdmin = roleKey === 'ADMIN';
  const canReadToday = hasModuleAccess(permissions, roleKey, 'today');
  const canReadField = hasModuleAccess(permissions, roleKey, 'field');
  const canReadLeaves = hasModuleAccess(permissions, roleKey, 'leave');

  const [derivedReadMap, setDerivedReadMap] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!user?.id) {
      setDerivedReadMap({});
      return;
    }
    void loadDerivedReadMap(user.id).then(setDerivedReadMap);
  }, [user?.id]);

  const query = useQuery({
    queryKey: ['notifications', user?.id],
    enabled: enabled && !!user,
    refetchInterval: 30_000,
    queryFn: ({ signal }) => getMyNotifications(user!, signal),
  });

  const sourcesQuery = useQuery({
    queryKey: ['notifications-sources', user?.id, roleKey],
    enabled: enabled && !!user && (canReadToday || canReadLeaves || (isManager && canReadField)),
    refetchInterval: 60_000,
    queryFn: async ({ signal }) => {
      const [todayRes, fieldReps, leaves, policy] = await Promise.all([
        canReadToday ? getToday(signal).then(r => r.data).catch(() => null) : Promise.resolve(null),
        isManager && canReadField
          ? getFieldDayReport({ date: todayIstDate() }, signal).then(r => r.data || []).catch(() => [])
          : Promise.resolve([]),
        canReadLeaves ? listLeaveRequests({}, signal).catch(() => []) : Promise.resolve([]),
        fetchNotificationPolicySafe(),
      ]);
      return { today: todayRes, fieldReps, leaves, policy };
    },
  });

  const derivedEvents = useMemo<DerivedInboxNotification[]>(() => {
    if (!user || !sourcesQuery.data) return [];
    return deriveMockupInboxEvents({
      user,
      isManager,
      isAdmin,
      today: sourcesQuery.data.today,
      fieldReps: sourcesQuery.data.fieldReps,
      leaves: sourcesQuery.data.leaves,
      existingNotifications: query.data || [],
      derivedReadMap,
      policy: sourcesQuery.data.policy,
    });
  }, [user, isManager, isAdmin, sourcesQuery.data, query.data, derivedReadMap]);

  const derivedUnreadCount = useMemo(
    () => derivedEvents.filter(d => !d.readAt).length,
    [derivedEvents],
  );

  const serverUnreadCount = useMemo(
    () => (query.data || []).filter(n => !n.readAt).length,
    [query.data],
  );

  const userIdRef = useRef(user?.id);
  userIdRef.current = user?.id;

  useEffect(() => {
    const uid = userIdRef.current;
    const list = query.data;
    if (!uid || !list) return;

    void syncBadgeCount(serverUnreadCount + derivedUnreadCount);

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
        const cleanBody = n.message ? n.message.replace(/\*\*/g, '').trim() : undefined;
        if (
          !wasPushRecentlyReceived({
            title: n.title || 'Grid Notification',
            body: cleanBody,
            entityType: n.entityType,
            entityId: n.entityId,
          })
        ) {
          void showLocalNotification({
            title: n.title || 'Grid Notification',
            body: cleanBody,
            urgent: Boolean(n.urgent),
            data: { entityType: n.entityType, entityId: n.entityId },
          });
        }
      }
    }
  }, [query.data, serverUnreadCount, derivedUnreadCount]);

  useEffect(() => {
    const uid = user?.id;
    if (!uid || !derivedEvents.length) return;
    void fireOnceForDerivedEvents({
      userId: uid,
      derived: derivedEvents,
      policy: sourcesQuery.data?.policy,
    });
  }, [user?.id, derivedEvents, sourcesQuery.data?.policy]);

  const markDerivedRead = useCallback(
    async (dedupKey: string) => {
      const next = await markDerivedNotificationRead(user?.id, dedupKey);
      setDerivedReadMap(next);
    },
    [user?.id],
  );

  const markAllDerivedRead = useCallback(
    async (dedupKeys: string[]) => {
      const next = await markAllDerivedNotificationsRead(user?.id, dedupKeys);
      setDerivedReadMap(next);
    },
    [user?.id],
  );

  return {
    ...query,
    derivedEvents,
    derivedUnreadCount,
    serverUnreadCount,
    totalUnreadCount: serverUnreadCount + derivedUnreadCount,
    policy: sourcesQuery.data?.policy,
    refetchAll: async () => {
      await Promise.all([query.refetch(), sourcesQuery.refetch()]);
    },
    markDerivedRead,
    markAllDerivedRead,
  };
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
