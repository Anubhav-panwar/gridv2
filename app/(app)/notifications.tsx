/**
 * V101 Notifications Screen (`app/(app)/notifications.tsx`) — matches Phone #3 in Grid V101 - Mobile App.html.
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
import { useMarkNotificationRead, useNotifications } from '../../src/hooks/useNotifications';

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

export default function NotificationsScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewNotificationsScreen /> : <ServerNotificationsScreen />;
}

function ServerNotificationsScreen() {
  const user = useAuthStore(s => s.user);
  const notifications = useNotifications();
  const markRead = useMarkNotificationRead();
  return <View style={styles.root}>
    <V101Header title="Notifications" showBack showBell={false} showAvatar={false} />
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={notifications.isRefetching} onRefresh={() => void notifications.refetch()} />}>
      <Text style={styles.sub}>Reminders, decisions and announcements for {user?.displayName}.</Text>
      {notifications.isPending ? <ActivityIndicator color={Colors.primary} /> : notifications.isError ? <View style={styles.emptyCard}><Text style={styles.emptyTxt}>{notifications.error.message}</Text><Pressable onPress={() => void notifications.refetch()}><Text style={styles.title}>Try again</Text></Pressable></View> : !notifications.data?.length ? <View style={styles.emptyCard}><Text style={styles.emptyTxt}>Nothing new</Text></View> : notifications.data.map(n => <Pressable key={n.id} style={styles.card} disabled={!!n.readAt || markRead.isPending} onPress={() => markRead.mutate(n.id)} accessibilityLabel={`${n.title ?? 'Notification'}${n.readAt ? ', read' : ', mark as read'}`}>
        <View style={[styles.iconBox, { backgroundColor: '#FBF3DD' }]}><Feather name="bell" size={14} color={Colors.primary} /></View>
        <View style={styles.bodyWrap}><Text style={styles.title}>{n.title || 'Notification'}{n.readAt ? '' : ' · New'}</Text>{n.message ? <Text style={styles.body}>{n.message}</Text> : null}{n.createdAt ? <Text style={styles.meta}>{new Date(n.createdAt).toLocaleString()}</Text> : null}</View>
      </Pressable>)}
      {markRead.isError ? <Text style={styles.body}>{markRead.error.message}</Text> : null}
    </ScrollView>
  </View>;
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

    // 1. Reminders addressed to me (tasks first, then leads — matches notifs(ph) in mu-src.html)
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

    // 2. Leave decisions for me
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

    // 3. Sent announcements matching my audience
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
