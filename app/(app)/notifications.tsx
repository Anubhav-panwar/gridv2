/**
 * V101 Notifications Screen (`app/(app)/notifications.tsx`) — matches Phone #3 & HTML Mark All Read.
 */

import React, { useMemo } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuthStore } from '../../src/auth/store';
import { Colors, FontFamily, formatDM } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import { personForRole, useV101Store } from '../../src/v101/store';
import { usePreviewStore } from '../../src/mocks/preview-store';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from '../../src/hooks/useNotifications';
import type { NotificationRecord } from '../../src/services/notifications';

const LEAVE_LABELS: Record<string, string> = {
  Casual: 'Casual Leave',
  Sick: 'Sick Leave',
  Earned: 'Earned Leave',
  WFH: 'Work from home',
  Emergency: 'Emergency Leave',
  CompOff: 'Comp-off',
};

const DECISION_VERBS: Record<string, string> = {
  approved: 'approved',
  rejected: 'rejected',
  reapproved: 're-approved',
  kept: 'kept the rejection of',
};

function truncateBody(text: string): string {
  const clean = text.replace(/\*\*/g, '').trim();
  return clean.length > 110 ? `${clean.slice(0, 108)}…` : clean;
}

function visualForNotification(n: NotificationRecord): {
  icon: React.ComponentProps<typeof Feather>['name'];
  bg: string;
  fg: string;
} {
  const txt = `${n.title || ''} ${n.kind || ''} ${n.type || ''}`.toLowerCase();
  if (/reject|declin|overdue|late/.test(txt)) {
    return { icon: 'x', bg: '#F9E3E0', fg: Colors.text };
  }
  if (/approv/.test(txt)) {
    return { icon: 'check', bg: '#E2F1E8', fg: Colors.primary };
  }
  if (/announce/.test(txt) || n.entityType === 'announcements') {
    return { icon: 'volume-2', bg: '#E6EFEA', fg: Colors.primary };
  }
  return { icon: 'bell', bg: '#FBF3DD', fg: Colors.primary };
}

function openNotificationTarget(n: NotificationRecord) {
  if (!n.entityId) return;
  if (n.entityType === 'tasks') {
    router.push({ pathname: '/(app)/task-detail', params: { id: n.entityId } } as never);
  } else if (n.entityType === 'leads') {
    router.push({ pathname: '/(app)/leads/industrial/[id]', params: { id: n.entityId } } as never);
  }
}

export default function NotificationsScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewNotificationsScreen /> : <ServerNotificationsScreen />;
}

function ServerNotificationsScreen() {
  const user = useAuthStore(s => s.user);
  const notifications = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const list = notifications.data || [];
  const unreadCount = list.filter(n => !n.readAt).length;

  return (
    <View style={styles.root}>
      <V101Header
        title="Notifications"
        showBack
        showBell={false}
        showAvatar={false}
        rightText={unreadCount > 0 ? (markAllRead.isPending ? 'Marking…' : 'Mark all read') : list.length ? 'All read' : undefined}
        onRightText={
          unreadCount > 0 && !markAllRead.isPending
            ? () => markAllRead.mutate(list)
            : undefined
        }
      />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={notifications.isRefetching}
            onRefresh={() => void notifications.refetch()}
            tintColor={Colors.primary}
          />
        }
      >
        <Text style={styles.sub}>
          Reminders, decisions and announcements for {user?.displayName || 'you'}.
        </Text>

        {notifications.isPending ? (
          <View style={styles.emptyCard}>
            <ActivityIndicator color={Colors.primary} />
            <Text style={[styles.emptyTxt, { marginTop: 8 }]}>Loading notifications…</Text>
          </View>
        ) : notifications.isError ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTxt}>{notifications.error.message}</Text>
            <Pressable onPress={() => void notifications.refetch()} style={{ marginTop: 8 }}>
              <Text style={[styles.title, { color: Colors.primary }]}>Try again</Text>
            </Pressable>
          </View>
        ) : !list.length ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTxt}>Nothing new</Text>
          </View>
        ) : (
          list.map(n => {
            const vis = visualForNotification(n);
            const unread = !n.readAt;
            return (
              <Pressable
                key={n.id}
                style={[styles.card, unread && styles.cardUnread]}
                onPress={() => {
                  if (unread && !markRead.isPending) markRead.mutate(n.id);
                  openNotificationTarget(n);
                }}
                accessibilityLabel={`${n.title ?? 'Notification'}${n.readAt ? ', read' : ', mark as read'}`}
              >
                <View style={[styles.iconBox, { backgroundColor: vis.bg }]}>
                  <Feather name={vis.icon} size={14} color={vis.fg} />
                </View>
                <View style={styles.bodyWrap}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={[styles.title, { flex: 1 }]}>{n.title || 'Notification'}</Text>
                    {unread ? <View style={styles.unreadDot} /> : null}
                  </View>
                  {n.message ? <Text style={styles.body}>{truncateBody(n.message)}</Text> : null}
                  {n.createdAt ? (
                    <Text style={styles.meta}>
                      {`${formatDM(n.createdAt.slice(0, 10))} · ${new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })
        )}
        {markRead.isError ? <Text style={[styles.body, { color: Colors.red }]}>{markRead.error.message}</Text> : null}
      </ScrollView>
    </View>
  );
}

function PreviewNotificationsScreen() {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role.key || 'MEMBER';
  const person = personForRole(roleKey);
  const { leads, tasks, leaves, anns } = useV101Store();

  const items = useMemo(() => {
    const out: Array<{
      id: string;
      icon: React.ComponentProps<typeof Feather>['name'];
      bg: string;
      fg: string;
      title: string;
      body: string;
      meta: string;
      onPress: () => void;
    }> = [];

    tasks.forEach(t => {
      (t.rm || []).forEach((r, i) => {
        if (r.to.includes(person.n)) {
          out.push({
            id: `trm-${t.id}-${i}`,
            icon: 'bell',
            bg: '#FBF3DD',
            fg: Colors.primary,
            title: `${r.by.split(' ')[0]} sent you a reminder`,
            body: truncateBody(`${t.t} — ${r.msg}`),
            meta: `${r.at}${r.ch?.length ? ` · ${r.ch.join(', ')}` : ''}`,
            onPress: () => router.push({ pathname: '/task-detail', params: { id: t.id } } as never),
          });
        }
      });
    });

    leads.forEach(l => {
      (l.rm || []).forEach((r, i) => {
        if (r.to.includes(person.n)) {
          const seg = l.seg === 'retail' ? 'retail' : l.seg === 'teaas' ? 'teaas' : 'industrial';
          out.push({
            id: `lrm-${l.id}-${i}`,
            icon: 'bell',
            bg: '#FBF3DD',
            fg: Colors.primary,
            title: `${r.by.split(' ')[0]} sent you a reminder`,
            body: truncateBody(`${l.n} — ${r.msg}`),
            meta: `${r.at}${r.ch?.length ? ` · ${r.ch.join(', ')}` : ''}`,
            onPress: () => router.push({ pathname: `/leads/${seg}/[id]`, params: { id: l.id } } as never),
          });
        }
      });
    });

    leaves
      .filter(l => l.who === person.n)
      .forEach(l => {
        const last = l.jr[l.jr.length - 1];
        if (!last || last.k === 'applied' || last.k === 'appeal') return;
        const rej = last.k === 'rejected' || last.k === 'kept';
        const verb = DECISION_VERBS[last.k] || l.st.toLowerCase();
        const typeLabel = LEAVE_LABELS[l.ty] || `${l.ty} Leave`;
        const dateRange = l.b !== l.a ? `${formatDM(l.a)} – ${formatDM(l.b)}` : formatDM(l.a);
        out.push({
          id: `lv-${l.id}`,
          icon: rej ? 'x' : 'check',
          bg: rej ? '#F9E3E0' : '#E2F1E8',
          fg: rej ? Colors.text : Colors.primary,
          title: `${last.by.split(' ')[0] || 'Dhiraj'} ${verb} your leave`,
          body: `${typeLabel} · ${dateRange}`,
          meta: last.at || l.applied,
          onPress: () => router.push('/leaves' as never),
        });
      });

    anns
      .filter(
        a =>
          a.st === 'Sent' &&
          (a.aud.mode === 'all' || (a.aud.mode === 'roles' && a.aud.v.includes(person.r))),
      )
      .forEach(a => {
        out.push({
          id: `ann-${a.id}`,
          icon: 'volume-2',
          bg: '#E6EFEA',
          fg: Colors.primary,
          title: `Announcement · ${a.title}`,
          body: truncateBody(a.body),
          meta: `${a.at.replace(' 2026', '')}${a.ch?.length ? ` · ${a.ch.join(', ')}` : ''}`,
          onPress: () => router.push('/announcements' as never),
        });
      });

    return out;
  }, [tasks, leads, leaves, anns, person.n, person.r]);

  return (
    <View style={styles.root}>
      <V101Header
        title="Notifications"
        showBack={false}
        showBell={false}
        showAvatar={false}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.sub}>
          {`Reminders, leave decisions and announcements for ${person.n}.`}
        </Text>

        {items.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTxt}>Nothing new</Text>
          </View>
        ) : (
          items.map(n => (
            <Pressable
              key={n.id}
              style={styles.card}
              onPress={n.onPress}
            >
              <View style={[styles.iconBox, { backgroundColor: n.bg }]}>
                <Feather name={n.icon} size={14} color={n.fg} />
              </View>
              <View style={styles.bodyWrap}>
                <Text style={styles.title}>{n.title}</Text>
                <Text style={styles.body}>{n.body}</Text>
                <Text style={styles.meta}>{n.meta}</Text>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { paddingHorizontal: 14, paddingTop: 6, paddingBottom: 32 },
  sub: {
    fontFamily: FontFamily.regular,
    fontSize: 11.5,
    color: Colors.textMuted,
    lineHeight: 16.5,
    marginBottom: 8,
  },
  card: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: Colors.cream,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
    alignItems: 'flex-start',
  },
  cardUnread: {
    borderWidth: 1,
    borderColor: '#CFE0D6',
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: Colors.primary,
  },
  emptyCard: {
    backgroundColor: Colors.cream,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
  },
  emptyTxt: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  bodyWrap: { flex: 1, minWidth: 0 },
  title: { fontFamily: FontFamily.bold, fontSize: 12.5, color: Colors.text, lineHeight: 17 },
  body: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted, marginTop: 2, lineHeight: 15.5 },
  meta: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted, marginTop: 2 },
});
