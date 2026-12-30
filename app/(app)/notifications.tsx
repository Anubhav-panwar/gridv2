      Alert.alert(
        next.granted ? (registeredToken || next.token ? 'Push active' : 'Registration pending') : 'Permission needed',
        next.granted
          ? registeredToken || next.token
            ?             : next.lastError || 'Notification permission is granted, but push token registration failed. Check internet connection or build credentials and try again.'
          : 'Enable notification permissions in your device Settings to receive push banners.',
      );Screen (`app/(app)/notifications.tsx`).
 * Unified Push + In-App Inbox covering all 16 mockup events across Tasks, Leads,
 * Leave, Attendance & field, and Announcements, plus Admin-editable rules (`settings/notifications`)
 * and Android/iOS Expo Push registration status.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../src/auth/store';
import { canEditMasters, canManageTeam } from '../../src/auth/roles';
import { Colors, FontFamily, Radius, V101Images, formatDM } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import { FilterChip, PrimaryButton, SectionLabel, TagPill, V101Card } from '../../src/components/v101/V101UI';
import { personForRole, useV101Store, V101_TODAY } from '../../src/v101/store';
import { usePreviewStore } from '../../src/mocks/preview-store';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from '../../src/hooks/useNotifications';
import {
  getNotificationPermissionSummary,
  registerExpoPushToken,
  type NotificationPermissionSummary,
} from '../../src/lib/notificationsBridge';
import { openNotificationDestination } from '../../src/lib/notificationNavigation';
import { clearNotificationEventsCache } from '../../src/services/notificationEvents';
import {
  isWithinQuietHours,
  normalizeNotificationSettings,
  serializeNotificationSettings,
  updateNotificationSettings,
  type NormalizedNotificationSettings,
  type NotificationChannelKey,
  type NotificationEventCategory,
  type NotificationEventKey,
  type NotificationRecord,
} from '../../src/services/notifications';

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

type CategoryFilter = 'all' | 'unread' | NotificationEventCategory;

function truncateBody(text: string): string {
  const clean = text.replace(/\*\*/g, '').trim();
  return clean.length > 120 ? `${clean.slice(0, 118)}…` : clean;
}

function categoryForServerNotification(n: NotificationRecord): NotificationEventCategory {
  const et = String(n.entityType || '').toLowerCase();
  const txt = `${n.title || ''} ${n.message || ''} ${n.type || ''}`.toLowerCase();
  if (et === 'tasks' || /\btask\b|mention/i.test(txt)) return 'Tasks';
  if (et === 'leads' || /follow[- ]?up|\blead\b/i.test(txt)) return 'Leads';
  if (et === 'leave-requests' || et === 'leave' || et === 'comp-off-claims' || /\bleave\b|appeal/i.test(txt)) {
    return 'Leave';
  }
  if (et === 'field' || et === 'visits' || et === 'attendance' || et === 'employees' || /check-?in|no location|unplanned stop|reporting schedule/i.test(txt)) {
    return 'Attendance & field';
  }
  if (et === 'announcements' || /announce/i.test(txt)) return 'Announcements';
  return 'Tasks';
}

function visualForItem(params: {
  title?: string;
  message?: string;
  entityType?: string;
  kind?: string;
  type?: string;
  eventKey?: NotificationEventKey;
}): {
  icon: React.ComponentProps<typeof Feather>['name'];
  bg: string;
  fg: string;
} {
  const txt = `${params.title || ''} ${params.kind || ''} ${params.type || ''} ${params.message || ''}`.toLowerCase();
  const ek = params.eventKey;
  if (ek === 'v_app' || /appeal/.test(txt)) {
    return { icon: 'refresh-cw', bg: '#EEE8FA', fg: Colors.violet };
  }
  if (ek === 't_over' || ek === 'a_sig' || ek === 'a_stop' || /reject|declin|overdue|no location|unplanned stop/.test(txt)) {
    return { icon: ek === 'a_sig' || ek === 'a_stop' ? 'map-pin' : 'alert-circle', bg: '#F9E3E0', fg: Colors.red };
  }
  if (ek === 'a_late' || /late check-?in|reporting (timing|schedule)/.test(txt)) {
    return { icon: 'clock', bg: '#FBF3DD', fg: Colors.text };
  }
  if (/re-?approv|\bapproved\b/.test(txt)) {
    return { icon: 'check', bg: '#E2F1E8', fg: Colors.primary };
  }
  if (ek === 'v_apply' || params.entityType === 'leave-requests' || params.entityType === 'leave') {
    return { icon: 'calendar', bg: '#E6EFEA', fg: Colors.primary };
  }
  if (ek === 'n_new' || ek === 'n_unread' || /announce/.test(txt) || params.entityType === 'announcements') {
    return { icon: 'volume-2', bg: '#E6EFEA', fg: Colors.primary };
  }
  if (ek === 'l_assign' || ek === 'l_fu' || ek === 'l_stage' || params.entityType === 'leads') {
    return { icon: 'trending-up', bg: '#E5EEF8', fg: Colors.blue };
  }
  if (ek === 't_ment' || /mentioned you/.test(txt)) {
    return { icon: 'at-sign', bg: '#EEE8FA', fg: Colors.violet };
  }
  return { icon: 'bell', bg: '#FBF3DD', fg: Colors.primary };
}

type UnifiedInboxRow = {
  id: string;
  source: 'server' | 'derived';
  category: NotificationEventCategory;
  title: string;
  body: string;
  meta: string;
  sortDate: string;
  unread: boolean;
  urgent?: boolean;
  icon: React.ComponentProps<typeof Feather>['name'];
  bg: string;
  fg: string;
  serverRecord?: NotificationRecord;
  dedupKey?: string;
  onTap: () => void;
};

export default function NotificationsScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewNotificationsScreen /> : <ServerNotificationsScreen />;
}

function ServerNotificationsScreen() {
  const user = useAuthStore(s => s.user);
  const queryClient = useQueryClient();
  const isAdmin = canEditMasters(user?.role?.key || 'MEMBER');

  const notifications = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const [catFilter, setCatFilter] = useState<CategoryFilter>('all');
  const [rulesOpen, setRulesOpen] = useState(false);
  const [pushSummary, setPushSummary] = useState<NotificationPermissionSummary>({
    granted: false,
    canAskAgain: true,
    token: null,
    platform: 'unknown',
    lastError: null,
    isExpoGoAndroid: false,
    backgroundTaskRegistered: false,
  });
  const [registeringPush, setRegisteringPush] = useState(false);
  const [draftRules, setDraftRules] = useState<NormalizedNotificationSettings>(() =>
    normalizeNotificationSettings(notifications.policy),
  );

  useEffect(() => {
    void getNotificationPermissionSummary().then(setPushSummary);
    const sub = AppState.addEventListener('change', next => {
      if (next === 'active') {
        void registerExpoPushToken().finally(() => {
          void getNotificationPermissionSummary().then(setPushSummary);
        });
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (notifications.policy) {
      setDraftRules(notifications.policy);
    }
  }, [notifications.policy]);

  const saveRulesMutation = useMutation({
    mutationFn: async (next: NormalizedNotificationSettings) => {
      const res = await updateNotificationSettings(serializeNotificationSettings(next));
      clearNotificationEventsCache();
      return normalizeNotificationSettings(res.data);
    },
    onSuccess: async saved => {
      setDraftRules(saved);
      await Promise.allSettled([
        queryClient.invalidateQueries({ queryKey: ['notifications-sources'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      ]);
      Alert.alert('Saved', 'Notification channels, quiet hours, and digest settings updated.');
      setRulesOpen(false);
    },
    onError: err => {
      Alert.alert('Unable to save settings', err instanceof Error ? err.message : 'Please try again.');
    },
  });

  const serverList = notifications.data || [];
  const derivedList = notifications.derivedEvents || [];

  const unifiedItems = useMemo<UnifiedInboxRow[]>(() => {
    const out: UnifiedInboxRow[] = [];

    for (const d of derivedList) {
      const vis = visualForItem({
        title: d.title,
        message: d.message,
        entityType: d.entityType,
        eventKey: d.eventKey,
      });
      out.push({
        id: d.id,
        source: 'derived',
        category: d.category,
        title: d.title,
        body: truncateBody(d.message),
        meta: `${d.category}${d.date ? ` · ${formatDM(d.date)}` : ''}`,
        sortDate: d.date || '9999-12-31',
        unread: !d.readAt,
        urgent: d.urgent,
        icon: vis.icon,
        bg: vis.bg,
        fg: vis.fg,
        dedupKey: d.dedupKey,
        onTap: () => {
          void notifications.markDerivedRead(d.dedupKey);
          void openNotificationDestination({
            entityType: d.entityType,
            entityId: d.entityId,
            title: d.title,
            message: d.message,
            eventKey: d.eventKey,
            segment: d.leadSegment,
          });
        },
      });
    }

    for (const n of serverList) {
      const vis = visualForItem(n);
      const cat = categoryForServerNotification(n);
      const timeStr = n.createdAt
        ? `${formatDM(n.createdAt.slice(0, 10))} · ${new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
        : cat;
      out.push({
        id: n.id,
        source: 'server',
        category: cat,
        title: n.title || 'Notification',
        body: n.message ? truncateBody(n.message) : '',
        meta: timeStr,
        sortDate: n.createdAt || '',
        unread: !n.readAt,
        urgent: n.urgent,
        icon: vis.icon,
        bg: vis.bg,
        fg: vis.fg,
        serverRecord: n,
        onTap: () => {
          if (!n.readAt && !markRead.isPending) markRead.mutate(n.id);
          void openNotificationDestination({
            entityType: n.entityType,
            entityId: n.entityId,
            type: n.type,
            title: n.title,
            message: n.message,
            eventKey: n.eventKey,
          });
        },
      });
    }

    return out.sort((a, b) => {
      if (a.unread !== b.unread) return a.unread ? -1 : 1;
      return b.sortDate.localeCompare(a.sortDate);
    });
  }, [derivedList, serverList, markRead, notifications]);

  const filteredItems = useMemo(() => {
    if (catFilter === 'all') return unifiedItems;
    if (catFilter === 'unread') return unifiedItems.filter(i => i.unread);
    return unifiedItems.filter(i => i.category === catFilter);
  }, [unifiedItems, catFilter]);

  const totalUnread = unifiedItems.filter(i => i.unread).length;
  const unreadServerItems = serverList.filter(n => !n.readAt);
  const unreadDerivedKeys = derivedList.filter(d => !d.readAt).map(d => d.dedupKey);

  const handleMarkAllRead = () => {
    if (unreadServerItems.length > 0 && !markAllRead.isPending) {
      markAllRead.mutate(serverList);
    }
    if (unreadDerivedKeys.length > 0) {
      void notifications.markAllDerivedRead(unreadDerivedKeys);
    }
  };

  const handleRefreshPush = async () => {
    setRegisteringPush(true);
    try {
      const registeredToken = await registerExpoPushToken();
      const next = await getNotificationPermissionSummary();
      setPushSummary(next);
      if (!next.granted) {
        Alert.alert(
          'Permission needed',
          next.lastError || 'Enable notification permissions in your device Settings to receive push banners.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => void Linking.openSettings() },
          ],
        );
        return;
      }
      Alert.alert(
        next.granted ? (registeredToken || next.token ? 'Push active' : 'Registration pending') : 'Permission needed',
        next.granted
          ? registeredToken || next.token
            ? `Device registered for ${next.platform} background & foreground push alerts.`
            : next.lastError || 'Notification permission is granted, but push token registration failed. Check internet connection or build credentials and try again.'
          : 'Enable notification permissions in your device Settings to receive push banners.',
      );
    } finally {
      setRegisteringPush(false);
    }
  };

  return (
    <View style={styles.root}>
      <V101Header
        title="Notifications"
        showBack
        showBell={false}
        showAvatar={false}
        rightText={
          totalUnread > 0
            ? markAllRead.isPending
              ? 'Marking…'
              : 'Mark all read'
            : unifiedItems.length
              ? 'All read'
              : undefined
        }
        onRightText={totalUnread > 0 ? handleMarkAllRead : undefined}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={notifications.isRefetching}
            onRefresh={() => void notifications.refetchAll()}
            tintColor={Colors.primary}
          />
        }
      >
        <View style={styles.subActionRow}>
          <Text style={[styles.sub, { flex: 1, marginBottom: 0 }]}>
            {`Push & in-app alerts for ${user?.displayName || 'you'}.`}
          </Text>
          <Pressable style={styles.rulesPill} onPress={() => setRulesOpen(true)}>
            <Feather name="sliders" size={12} color={Colors.primary} />
            <Text style={styles.rulesPillTxt}>Rules & push</Text>
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {([
            ['all', `All (${unifiedItems.length})`],
            ['unread', `Unread (${totalUnread})`],
            ['Tasks', 'Tasks'],
            ['Leads', 'Leads'],
            ['Leave', 'Leave'],
            ['Attendance & field', 'Field'],
            ['Announcements', 'Announcements'],
          ] as Array<[CategoryFilter, string]>).map(([k, lab]) => (
            <FilterChip key={k} label={lab} active={catFilter === k} onPress={() => setCatFilter(k)} />
          ))}
        </ScrollView>

        {notifications.isPending && !unifiedItems.length ? (
          <View style={styles.emptyCard}>
            <ActivityIndicator color={Colors.primary} />
            <Text style={[styles.emptyTxt, { marginTop: 8 }]}>Loading notifications…</Text>
          </View>
        ) : notifications.isError && !unifiedItems.length ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTxt}>{notifications.error.message}</Text>
            <Pressable onPress={() => void notifications.refetchAll()} style={{ marginTop: 8 }}>
              <Text style={[styles.title, { color: Colors.primary }]}>Try again</Text>
            </Pressable>
          </View>
        ) : !filteredItems.length ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTxt}>
              {catFilter === 'all' ? 'Nothing new' : 'No notifications in this category'}
            </Text>
          </View>
        ) : (
          filteredItems.map(item => (
            <Pressable
              key={item.id}
              style={[styles.card, item.unread && styles.cardUnread]}
              onPress={item.onTap}
              accessibilityLabel={`${item.title}${item.unread ? ', mark as read' : ', read'}`}
            >
              <View style={[styles.iconBox, { backgroundColor: item.bg }]}>
                <Feather name={item.icon} size={14} color={item.fg} />
              </View>
              <View style={styles.bodyWrap}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={[styles.title, { flex: 1 }]}>{item.title}</Text>
                  {item.urgent && item.unread ? <TagPill label="Urgent" tone="ter" /> : null}
                  {item.unread ? <View style={styles.unreadDot} /> : null}
                </View>
                {item.body ? <Text style={styles.body}>{item.body}</Text> : null}
                <Text style={styles.meta}>{item.meta}</Text>
              </View>
            </Pressable>
          ))
        )}

        {markRead.isError ? <Text style={[styles.body, { color: Colors.red }]}>{markRead.error.message}</Text> : null}
      </ScrollView>

      {/* Notification Rules (16 Mockup Events) + Push Status Modal */}
      <NotificationRulesModal
        visible={rulesOpen}
        onClose={() => setRulesOpen(false)}
        rules={draftRules}
        isAdmin={isAdmin}
        saving={saveRulesMutation.isPending}
        onChange={setDraftRules}
        onSave={() => saveRulesMutation.mutate(draftRules)}
        pushSummary={pushSummary}
        registeringPush={registeringPush}
        onRefreshPush={() => void handleRefreshPush()}
      />
    </View>
  );
}

function NotificationRulesModal(props: {
  visible: boolean;
  onClose: () => void;
  rules: NormalizedNotificationSettings;
  isAdmin: boolean;
  saving: boolean;
  onChange: (next: NormalizedNotificationSettings) => void;
  onSave: () => void;
  pushSummary: NotificationPermissionSummary;
  registeringPush: boolean;
  onRefreshPush: () => void;
}) {
  const { visible, onClose, rules, isAdmin, saving, onChange, onSave, pushSummary, registeringPush, onRefreshPush } =
    props;
  const quietNow = isWithinQuietHours(rules);
  const categories: NotificationEventCategory[] = [
    'Tasks',
    'Leads',
    'Leave',
    'Attendance & field',
    'Announcements',
  ];

  const allAppPushEnabled = rules.events.every(ev => ev.App);

  const toggleEventChannel = (key: NotificationEventKey, ch: NotificationChannelKey) => {
    if (!isAdmin) return;
    onChange({
      ...rules,
      events: rules.events.map(ev => (ev.key === key ? { ...ev, [ch]: !ev[ch] } : ev)),
    });
  };

  const enableAllAppPush = () => {
    if (!isAdmin) return;
    onChange({
      ...rules,
      events: rules.events.map(ev => ({ ...ev, App: true })),
    });
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <V101Header title="Notification rules" showBack onBack={onClose} showBell={false} showAvatar={false} />
        <ScrollView contentContainerStyle={styles.rulesScroll}>
          <SectionLabel>This device push status</SectionLabel>
          <V101Card>
            <View style={styles.rowBetween}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    backgroundColor: Colors.primary,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Image
                    source={V101Images.gridNotificationIcon}
                    style={{ width: 17, height: 17 }}
                    resizeMode="contain"
                  />
                </View>
                <Text style={styles.title}>{`Platform: ${pushSummary.platform.toUpperCase()}`}</Text>
              </View>
              <TagPill
                label={pushSummary.granted ? 'Push enabled' : 'Push off'}
                tone={pushSummary.granted ? 'grn' : 'ter'}
              />
            </View>
            <Text style={styles.meta}>
              {pushSummary.token
                ? `Expo token registered (${pushSummary.token.slice(0, 26)}…) · Background task ${pushSummary.backgroundTaskRegistered ? 'ready' : 'active on build'}`
                : 'Tap Enable / refresh push to register this phone for Android/iOS banners when app is open or closed.'}
            </Text>
            {pushSummary.lastError ? (
              <Text style={[styles.meta, { color: Colors.red, marginTop: 4 }]}>
                {pushSummary.lastError}
              </Text>
            ) : null}
            {pushSummary.isExpoGoAndroid ? (
              <Text style={[styles.meta, { color: Colors.terracotta, marginTop: 4 }]}>
                Note: Expo Go on Android only shows in-app alerts while open. Closed-app push requires an EAS APK/AAB build with FCM configured.
              </Text>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <PrimaryButton
                small
                variant="outline"
                icon="bell"
                label={registeringPush ? 'Registering…' : 'Enable / refresh push'}
                disabled={registeringPush}
                onPress={onRefreshPush}
                style={{ flex: 1 }}
              />
              {!pushSummary.granted ? (
                <PrimaryButton
                  small
                  variant="outline"
                  icon="settings"
                  label="OS Settings"
                  onPress={() => void Linking.openSettings()}
                  style={{ flex: 1 }}
                />
              ) : null}
            </View>
          </V101Card>

          <SectionLabel right={quietNow ? 'Active now' : 'Standard hours'}>
            Quiet hours & morning digest
          </SectionLabel>
          <V101Card>
            <View style={styles.toggleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>Quiet hours on</Text>
                <Text style={styles.meta}>{`Mute non-urgent push between ${rules.quietFrom} and ${rules.quietUntil}`}</Text>
              </View>
              <Switch
                disabled={!isAdmin}
                value={rules.quietHoursEnabled}
                onValueChange={val => onChange({ ...rules, quietHoursEnabled: val })}
              />
            </View>

            {rules.quietHoursEnabled && isAdmin ? (
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.meta}>From (HH:MM)</Text>
                  <TextInput
                    style={styles.timeInp}
                    value={rules.quietFrom}
                    onChangeText={v => onChange({ ...rules, quietFrom: v })}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.meta}>Until (HH:MM)</Text>
                  <TextInput
                    style={styles.timeInp}
                    value={rules.quietUntil}
                    onChangeText={v => onChange({ ...rules, quietUntil: v })}
                  />
                </View>
              </View>
            ) : null}

            <View style={[styles.toggleRow, { marginTop: 10 }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>Let urgent tasks through</Text>
                <Text style={styles.meta}>Bypass quiet hours for overdue tasks, appeals & signal flags</Text>
              </View>
              <Switch
                disabled={!isAdmin}
                value={rules.urgentBypass}
                onValueChange={val => onChange({ ...rules, urgentBypass: val })}
              />
            </View>

            <View style={[styles.toggleRow, { marginTop: 10 }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>Send the morning digest</Text>
                <Text style={styles.meta}>{`Daily summary at ${rules.digestTime}`}</Text>
              </View>
              <Switch
                disabled={!isAdmin}
                value={rules.digestEnabled}
                onValueChange={val => onChange({ ...rules, digestEnabled: val })}
              />
            </View>
          </V101Card>

          <SectionLabel right={`${rules.events.length} events`}>
            {isAdmin ? 'Who gets what (tap to toggle)' : 'Org notification rules (Admin controlled)'}
          </SectionLabel>
          {isAdmin && !allAppPushEnabled ? (
            <PrimaryButton
              small
              variant="outline"
              icon="check-circle"
              label="Enable App push for all 16 events"
              onPress={enableAllAppPush}
              style={{ marginBottom: 8 }}
            />
          ) : null}
          {categories.map(cat => (
            <V101Card key={cat}>
              <Text style={[styles.title, { color: Colors.primary, marginBottom: 6 }]}>{cat}</Text>
              {rules.events
                .filter(ev => ev.category === cat)
                .map((ev, idx, arr) => (
                  <View
                    key={ev.key}
                    style={[styles.eventRow, idx === arr.length - 1 && { borderBottomWidth: 0 }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.title}>{ev.label}</Text>
                      <Text style={styles.meta}>{ev.who}</Text>
                    </View>
                    <View style={styles.chanBtnRow}>
                      {(['App', 'Email', 'WhatsApp'] as NotificationChannelKey[]).map(ch => {
                        const on = ev[ch];
                        return (
                          <Pressable
                            key={ch}
                            disabled={!isAdmin}
                            onPress={() => toggleEventChannel(ev.key, ch)}
                            style={[styles.chanBtn, on && styles.chanBtnOn, !isAdmin && { opacity: 0.78 }]}
                          >
                            <Text style={[styles.chanBtnTxt, on && styles.chanBtnTxtOn]}>
                              {ch === 'WhatsApp' ? 'WA' : ch}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ))}
            </V101Card>
          ))}

          {isAdmin ? (
            <PrimaryButton
              icon="check"
              label={saving ? 'Saving rules…' : 'Save rules'}
              disabled={saving}
              onPress={onSave}
              style={{ marginTop: 6 }}
            />
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

function PreviewNotificationsScreen() {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role.key || 'MEMBER';
  const person = personForRole(roleKey);
  const isMgr = canManageTeam(roleKey);
  const { leads, tasks, leaves, anns } = useV101Store();
  const [catFilter, setCatFilter] = useState<CategoryFilter>('all');
  const [rulesOpen, setRulesOpen] = useState(false);

  const items = useMemo(() => {
    const out: Array<{
      id: string;
      category: NotificationEventCategory;
      icon: React.ComponentProps<typeof Feather>['name'];
      bg: string;
      fg: string;
      title: string;
      body: string;
      meta: string;
      onPress: () => void;
    }> = [];

    tasks.forEach(t => {
      const assignedToMe = (t.as || [t.a]).includes(person.n);
      if (t.col !== 'done' && assignedToMe && t.due === V101_TODAY) {
        out.push({
          id: `tdue-${t.id}`,
          category: 'Tasks',
          icon: 'bell',
          bg: '#FBF3DD',
          fg: Colors.primary,
          title: 'Task due today',
          body: `${t.t} is due today.`,
          meta: 'Tasks · Today',
          onPress: () => router.push({ pathname: '/task-detail', params: { id: t.id } } as never),
        });
      } else if (t.col !== 'done' && t.due < V101_TODAY && (assignedToMe || isMgr)) {
        out.push({
          id: `tover-${t.id}`,
          category: 'Tasks',
          icon: 'alert-circle',
          bg: '#F9E3E0',
          fg: Colors.red,
          title: assignedToMe ? 'Task overdue' : `Team task overdue · ${t.a}`,
          body: `${t.t} was due ${formatDM(t.due)}.`,
          meta: 'Tasks · Urgent',
          onPress: () => router.push({ pathname: '/task-detail', params: { id: t.id } } as never),
        });
      }
      (t.rm || []).forEach((r, i) => {
        if (r.to.includes(person.n)) {
          out.push({
            id: `trm-${t.id}-${i}`,
            category: 'Tasks',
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
      if (l.owner === person.n && l.fu && l.fu <= V101_TODAY) {
        const seg = l.seg === 'retail' ? 'retail' : l.seg === 'teaas' ? 'teaas' : 'industrial';
        out.push({
          id: `lfu-${l.id}`,
          category: 'Leads',
          icon: 'trending-up',
          bg: '#E5EEF8',
          fg: Colors.blue,
          title: `Follow-up due · ${l.n}`,
          body: `Scheduled follow-up (${formatDM(l.fu)}) needs your update.`,
          meta: 'Leads',
          onPress: () => router.push({ pathname: `/leads/${seg}/[id]`, params: { id: l.id } } as never),
        });
      }
      (l.rm || []).forEach((r, i) => {
        if (r.to.includes(person.n)) {
          const seg = l.seg === 'retail' ? 'retail' : l.seg === 'teaas' ? 'teaas' : 'industrial';
          out.push({
            id: `lrm-${l.id}-${i}`,
            category: 'Leads',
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
          category: 'Leave',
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
          category: 'Announcements',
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
  }, [tasks, leads, leaves, anns, person.n, person.r, isMgr]);

  const filtered = useMemo(
    () => (catFilter === 'all' || catFilter === 'unread' ? items : items.filter(i => i.category === catFilter)),
    [items, catFilter],
  );

  return (
    <View style={styles.root}>
      <V101Header
        title="Notifications"
        showBack={false}
        showBell={false}
        showAvatar={false}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.subActionRow}>
          <Text style={[styles.sub, { flex: 1, marginBottom: 0 }]}>
            {`Reminders, decisions and announcements for ${person.n}.`}
          </Text>
          <Pressable style={styles.rulesPill} onPress={() => setRulesOpen(true)}>
            <Feather name="sliders" size={12} color={Colors.primary} />
            <Text style={styles.rulesPillTxt}>Rules</Text>
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {([
            ['all', `All (${items.length})`],
            ['Tasks', 'Tasks'],
            ['Leads', 'Leads'],
            ['Leave', 'Leave'],
            ['Announcements', 'Announcements'],
          ] as Array<[CategoryFilter, string]>).map(([k, lab]) => (
            <FilterChip key={k} label={lab} active={catFilter === k} onPress={() => setCatFilter(k)} />
          ))}
        </ScrollView>

        {filtered.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTxt}>Nothing new</Text>
          </View>
        ) : (
          filtered.map(n => (
            <Pressable key={n.id} style={styles.card} onPress={n.onPress}>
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

      <NotificationRulesModal
        visible={rulesOpen}
        onClose={() => setRulesOpen(false)}
        rules={normalizeNotificationSettings(null)}
        isAdmin={false}
        saving={false}
        onChange={() => undefined}
        onSave={() => undefined}
        pushSummary={{
          granted: true,
          canAskAgain: true,
          token: 'Preview Mode',
          platform: 'preview',
          lastError: null,
          isExpoGoAndroid: false,
          backgroundTaskRegistered: true,
        }}
        registeringPush={false}
        onRefreshPush={() => Alert.alert('UI Preview Mode', 'Switch to live sign-in to register Android/iOS push tokens.')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { paddingHorizontal: 14, paddingTop: 6, paddingBottom: 32 },
  subActionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  sub: {
    fontFamily: FontFamily.regular,
    fontSize: 11.5,
    color: Colors.textMuted,
    lineHeight: 16.5,
    marginBottom: 8,
  },
  rulesPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  rulesPillTxt: { fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.primary },
  chipRow: { gap: 6, paddingBottom: 10 },
  card: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.borderWarm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
    alignItems: 'flex-start',
  },
  cardUnread: {
    borderColor: Colors.primary,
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
  rulesScroll: { padding: 14, paddingBottom: 32 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  timeInp: {
    marginTop: 4,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontFamily: FontFamily.medium,
    fontSize: 12.5,
    color: Colors.text,
  },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  chanBtnRow: { flexDirection: 'row', gap: 4 },
  chanBtn: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#FFFFFF',
  },
  chanBtnOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chanBtnTxt: { fontFamily: FontFamily.semibold, fontSize: 10.5, color: Colors.textMuted },
  chanBtnTxtOn: { color: '#FFFFFF' },
});
