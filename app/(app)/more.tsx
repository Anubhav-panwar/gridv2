/**
 * V101 More Hub (`app/(app)/more.tsx`) — matches Phone #9 in Image 3.
 * Each item is a standalone soft-cream rounded card with mint circular icon badge,
 * bold title + 1-line subtitle, and exact badges (red circular counts, Live green dot, status meta).
 */

import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuthStore } from '../../src/auth/store';
import { canManageTeam } from '../../src/auth/roles';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { Colors, FontFamily, Radius, formatTime12 } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  AvatarCircle,
  PrimaryButton,
  V101Card,
} from '../../src/components/v101/V101UI';
import {
  V101_MASTER_ITEMS,
  V101_PEOPLE,
  personForRole,
  useV101Store,
} from '../../src/v101/store';

interface MoreCardProps {
  icon: React.ComponentProps<typeof Feather>['name'];
  title: string;
  sub: string;
  rightText?: string;
  badgeCount?: number;
  live?: boolean;
  danger?: boolean;
  onPress: () => void;
}

function MoreCardRow({
  icon,
  title,
  sub,
  rightText,
  badgeCount,
  live,
  danger,
  onPress,
}: MoreCardProps) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.menuCard,
        pressed && { borderColor: Colors.primary, backgroundColor: '#EFF3F0' },
      ]}
      onPress={onPress}
    >
      <View style={[styles.iconCircle, danger && { backgroundColor: '#F9E3E0' }]}>
        <Feather name={icon} size={14} color={danger ? Colors.red : Colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, danger && { color: Colors.red }]}>{title}</Text>
        <Text style={styles.rowSub} numberOfLines={2}>{sub}</Text>
      </View>

      {badgeCount != null && badgeCount > 0 ? (
        <View style={styles.redCountBadge}>
          <Text style={styles.redCountTxt}>{badgeCount}</Text>
        </View>
      ) : live ? (
        <View style={styles.livePill}>
          <View style={styles.liveHalo}>
            <View style={styles.liveDot} />
          </View>
          <Text style={styles.liveText}>Live</Text>
        </View>
      ) : rightText ? (
        <Text style={styles.rightMeta}>{rightText}</Text>
      ) : null}

      {!danger ? <Feather name="chevron-right" size={14} color={Colors.textMuted} /> : null}
    </Pressable>
  );
}

function isAnnAcked(a: { id: string; st: string; ack?: boolean; acks?: Record<string, boolean>; noack?: string[] }, name: string): boolean {
  if (!a.ack || a.st !== 'Sent') return false;
  if (a.acks?.[name]) return true;
  if (a.noack?.includes(name)) return false;
  let h = 7;
  const key = `${a.id}${name}ack`;
  for (let i = 0; i < key.length; i++) {
    h = (h * 31 + key.charCodeAt(i)) % 9973;
  }
  return (h % 100) < 70;
}

export default function MoreScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewMoreScreen /> : <ServerMoreScreen />;
}

function ServerMoreScreen() {
  const { user, signOut } = useAuthStore();
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const entries: Array<{ icon: React.ComponentProps<typeof Feather>['name']; title: string; sub: string; path: string }> = [
    { icon: 'calendar', title: 'Leave', sub: 'Requests, appeals and balances', path: '/leaves' },
    { icon: 'volume-2', title: 'Announcements', sub: 'Updates from your team', path: '/announcements' },
    { icon: 'clock', title: 'Reporting timings', sub: 'Reporting time and grace period', path: '/timings' },
    { icon: 'menu', title: 'Stock & deliveries', sub: 'Stock, material requests and deliveries', path: '/inventory' },
    { icon: 'plus', title: 'New item requests', sub: 'Create and review item requests', path: '/items/new-request' },
    { icon: 'bell', title: 'Notifications', sub: 'Reminders, decisions and announcements', path: '/notifications' },
    { icon: 'map-pin', title: 'Field activity', sub: 'Check-ins and day report', path: '/checkins' },
    { icon: 'grid', title: 'Dashboard', sub: 'Sales and today at a glance', path: '/dashboard' },
    { icon: 'users', title: 'People', sub: 'Directory and profiles', path: '/people' },
    { icon: 'user', title: 'My profile', sub: 'Your details', path: '/profile' },
    { icon: 'file-text', title: 'Masters', sub: 'Plant types, equipment and fuels', path: '/masters' },
    { icon: 'lock', title: 'Permissions', sub: 'Role access', path: '/permissions' },
    { icon: 'trash-2', title: 'Trash', sub: 'Deleted records', path: '/trash' },
    { icon: 'search', title: 'Global search', sub: 'Search available records', path: '/search' },
    { icon: 'pie-chart', title: 'Reports & analytics', sub: 'Pipeline, field visits and reports', path: '/reports' },
    { icon: 'file-text', title: 'Proposal Builder', sub: 'Customer proposals and calculations', path: '/proposal' },
    { icon: 'box', title: 'Items master', sub: 'Item catalogue', path: '/items' },
    { icon: 'repeat', title: 'Follow-ups', sub: 'Overdue and upcoming follow-ups', path: '/followups' },
    { icon: 'refresh-cw', title: 'Offline drafts', sub: 'Drafts and synchronization', path: '/drafts' },
    { icon: 'activity', title: 'Sync', sub: 'Synchronization status', path: '/sync' },
    { icon: 'check', title: 'Priority parameters', sub: 'Lead score, bands, prices and cadence', path: '/priority' },
    { icon: 'search', title: 'Help & shortcuts', sub: 'How-tos and support', path: '/help' },
  ];
  return <View style={styles.screen}><V101Header title="More" showBell showAvatar />
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <Pressable style={styles.profileCard} onPress={() => router.push('/(app)/profile')}>
        <AvatarCircle name={user?.displayName ?? ''} size={42} color={Colors.primary} /><View style={{ flex: 1 }}><Text style={styles.profileName}>{user?.displayName}</Text><Text style={styles.profileSub}>{user?.role.name}</Text></View><Feather name="chevron-right" size={15} color={Colors.textMuted} />
      </Pressable>
      {entries.map(entry => <MoreCardRow key={entry.path} icon={entry.icon} title={entry.title} sub={entry.sub} onPress={() => router.push(entry.path as never)} />)}
      <MoreCardRow icon="log-out" title="Sign out" sub={`Signed in as ${user?.displayName ?? ''}`} danger onPress={() => setConfirmSignOut(true)} />
    </ScrollView>
    <Modal visible={confirmSignOut} transparent animationType="slide" onRequestClose={() => setConfirmSignOut(false)}><Pressable style={styles.backdrop} onPress={() => setConfirmSignOut(false)}><Pressable style={styles.sheet} onPress={e => e.stopPropagation()}><View style={styles.handle} /><Text style={styles.sheetTitle}>Sign out of Grid?</Text><View style={{ gap: 8 }}><PrimaryButton label="Sign out" variant="danger" onPress={() => { setConfirmSignOut(false); void signOut(); }} /><PrimaryButton label="Cancel" variant="outline" onPress={() => setConfirmSignOut(false)} /></View></Pressable></Pressable></Modal>
  </View>;
}

function PreviewMoreScreen() {
  const { user, signOut } = useAuthStore();
  const isPreview = usePreviewStore(s => s.isPreview);
  const roleKey = user?.role.key || 'MEMBER';
  const isAdmin = roleKey === 'ADMIN';
  const isManager = canManageTeam(roleKey);
  const me = personForRole(roleKey);
  const profileName = isPreview ? me.n : (user?.displayName || me.n);
  const profileRole = isPreview ? me.r : (user?.role.name || me.r);

  const {
    leaves,
    anns,
    invMoves,
    newItemRequests,
    timings,
    drafts,
    trash,
    lastSyncAt,
    syncAllDrafts,
  } = useV101Store();

  const [showSignOutModal, setShowSignOutModal] = useState(false);

  const queuedCount = useMemo(
    () => drafts.filter(d => d.status === 'queued').length,
    [drafts],
  );

  const leavesWaiting = useMemo(
    () =>
      isManager
        ? leaves.filter(l => (l.st === 'Pending' || l.st === 'Appealed') && (isAdmin || l.ap === me.n)).length
        : 0,
    [leaves, isManager, isAdmin, me.n],
  );

  const unreadAnns = useMemo(
    () =>
      anns.filter(
        a =>
          a.st === 'Sent' &&
          a.ack &&
          (a.aud.mode === 'all' || (a.aud.mode === 'roles' && a.aud.v.includes(me.r))) &&
          !isAnnAcked(a, me.n),
      ).length,
    [anns, me.n, me.r],
  );

  const stockBadge = useMemo(
    () =>
      isManager
        ? invMoves.filter(m => m.st === 'requested' || m.st === 'pending').length
        : invMoves.filter(m => m.st === 'dispatched').length,
    [invMoves, isManager],
  );

  const itemReqBadge = useMemo(
    () =>
      isAdmin
        ? newItemRequests.filter(x => x.st === 'pending').length
        : newItemRequests.filter(x => x.st === 'pending' && x.by === me.n).length,
    [newItemRequests, isAdmin, me.n],
  );

  const myTiming = timings[me.n] || { s: '09:30', e: '18:30', g: 15 };

  const performSignOut = async (syncFirst: boolean) => {
    if (syncFirst) syncAllDrafts();
    setShowSignOutModal(false);
    await signOut();
    router.replace('/(auth)/signedout');
  };

  return (
    <View style={styles.screen}>
      <V101Header title="More" showBell showAvatar />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Profile header card (matches Phone #9 top card) */}
        <Pressable style={styles.profileCard} onPress={() => router.push('/(app)/profile')}>
          <AvatarCircle name={me.n} size={42} color={me.c} />
          <View style={{ flex: 1 }}>
            <Text style={styles.profileName}>{profileName}</Text>
            <Text style={styles.profileSub}>{`${profileRole} · ${me.o}`}</Text>
          </View>
          <Feather name="chevron-right" size={15} color={Colors.textMuted} />
        </Pressable>

        <MoreCardRow icon="layers" title="V101 screens" sub="Browse all sample screens and flows" onPress={() => router.push('/v101/all')} />
        {/* Primary V101 Menu Cards matching exact order & badges of Phone #9 */}
        <MoreCardRow
          icon="calendar"
          title="Leave"
          sub={isManager ? 'Requests, appeals and balances' : 'Your leaves, balance and appeals'}
          rightText={leavesWaiting ? `${leavesWaiting} to review` : 'Appeals'}
          onPress={() => router.push('/(app)/leaves')}
        />
        <MoreCardRow
          icon="volume-2"
          title="Announcements"
          sub={isAdmin ? 'Post to app, email and WhatsApp' : 'Updates from the admin team'}
          rightText={unreadAnns > 0 ? `${unreadAnns} new` : undefined}
          onPress={() => router.push('/(app)/announcements')}
        />
        <MoreCardRow
          icon="clock"
          title={isAdmin ? 'Reporting timings' : 'My reporting time'}
          sub={isAdmin ? 'Each person’s reporting time, end time and grace' : 'Your timing and grace period'}
          rightText={isAdmin ? `${V101_PEOPLE.length} people` : formatTime12(myTiming.s)}
          onPress={() => router.push('/(app)/timings')}
        />
        <MoreCardRow
          icon="menu"
          title="Stock & deliveries"
          sub="Stock by warehouse, serial numbers, material requests, proof of delivery"
          badgeCount={stockBadge}
          onPress={() => router.push('/(app)/inventory')}
        />
        <MoreCardRow
          icon="plus"
          title="New item requests"
          sub={isAdmin ? 'Review, edit, approve or reject new items' : 'Create an item · track Admin’s approval'}
          badgeCount={itemReqBadge}
          onPress={() => router.push('/(app)/items/new-request')}
        />
        <MoreCardRow
          icon="bell"
          title="Notifications"
          sub="Reminders, decisions and announcements"
          onPress={() => router.push('/(app)/notifications')}
        />
        <MoreCardRow
          icon="map-pin"
          title="Field activity"
          sub="Live map, check-ins and day report"
          live
          onPress={() => router.push('/(app)/checkins')}
        />
        <MoreCardRow
          icon="grid"
          title="Dashboard"
          sub="Sales and today at a glance"
          onPress={() => router.push('/(app)/dashboard')}
        />
        <MoreCardRow
          icon="users"
          title="People"
          sub="Directory, who is in, profiles"
          onPress={() => router.push('/(app)/people')}
        />
        <MoreCardRow
          icon="user"
          title="My profile"
          sub="Your details, attendance and leave"
          onPress={() => router.push('/(app)/profile')}
        />

        <Text style={styles.sectionLbl}>ON THIS PHONE</Text>
        <MoreCardRow
          icon="refresh-cw"
          title="Offline drafts"
          sub="Saved here, sent when you are back online"
          rightText={String(queuedCount)}
          onPress={() => router.push('/(app)/drafts')}
        />
        <MoreCardRow
          icon="activity"
          title="Sync"
          sub="Leads, tasks, vendors and masters"
          rightText={lastSyncAt}
          onPress={() => router.push('/(app)/sync')}
        />

        <Text style={styles.sectionLbl}>RULES AND ACCESS</Text>
        {isManager ? (
          <MoreCardRow
            icon="check"
            title="Priority parameters"
            sub="Lead score, bands, prices and cadence"
            rightText={isAdmin ? 'edit' : 'read-only'}
            onPress={() => router.push('/(app)/priority')}
          />
        ) : null}
        <MoreCardRow
          icon="file-text"
          title="Masters"
          sub="Plant types, equipment and fuels"
          rightText={isAdmin ? 'edit' : 'read-only'}
          onPress={() => router.push('/(app)/masters')}
        />
        <MoreCardRow
          icon="lock"
          title="Permissions"
          sub="What your role can see and do"
          rightText={me.r}
          onPress={() => router.push('/(app)/permissions')}
        />
        <MoreCardRow
          icon="trash-2"
          title="Trash"
          sub={isAdmin ? 'Deleted leads, tasks, vendors, items · 30 days' : 'What you deleted · restore within 30 days'}
          rightText={String(trash.length)}
          onPress={() => router.push('/(app)/trash')}
        />

        <Text style={styles.sectionLbl}>TOOLS</Text>
        <MoreCardRow
          icon="search"
          title="Global search"
          sub="Search 927 items, vendors, leads and people"
          onPress={() => router.push('/(app)/search')}
        />
        <MoreCardRow
          icon="pie-chart"
          title="Reports & analytics"
          sub="Pipeline, field visits & 17 reports"
          onPress={() => router.push('/(app)/reports')}
        />
        <MoreCardRow
          icon="file-text"
          title="Proposal Builder"
          sub="HPCL prices, LPG savings, payback & BOQ"
          onPress={() => router.push('/(app)/proposal')}
        />
        <MoreCardRow
          icon="box"
          title="Items master"
          sub="Zoho catalogue · 17 categories"
          rightText={String(V101_MASTER_ITEMS.length)}
          onPress={() => router.push('/(app)/items')}
        />
        <MoreCardRow
          icon="repeat"
          title="Follow-ups"
          sub="Overdue and upcoming lead follow-ups"
          onPress={() => router.push('/(app)/followups')}
        />

        <Text style={styles.sectionLbl}>HELP</Text>
        <MoreCardRow
          icon="search"
          title="Help & shortcuts"
          sub="How-tos, shortcuts and support"
          onPress={() => router.push('/(app)/help')}
        />
        <MoreCardRow
          icon="log-out"
          title="Sign out"
          sub={`Signed in as ${profileName}`}
          danger
          onPress={() => setShowSignOutModal(true)}
        />

        <Text style={styles.footerText}>
          {`Grid 4.0 (build 412) · Android 14 · iOS 17\nClear Energy Pvt Ltd`}
        </Text>
      </ScrollView>

      {/* Sign out safety sheet */}
      <Modal
        visible={showSignOutModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowSignOutModal(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setShowSignOutModal(false)}>
          <Pressable style={styles.sheet} onPress={e => e.stopPropagation()}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Sign out of Grid?</Text>
            {queuedCount > 0 ? (
              <V101Card accentLeft={Colors.amber} style={{ backgroundColor: Colors.goldSoft }}>
                <Text style={[styles.rowTitle, { color: Colors.amber }]}>
                  {`${queuedCount} offline draft${queuedCount > 1 ? 's have' : ' has'} not synced yet`}
                </Text>
              </V101Card>
            ) : (
              <Text style={[styles.rowSub, { marginBottom: 12 }]}>
                You can sign in again with your mobile number or role credentials.
              </Text>
            )}

            <View style={{ gap: 8 }}>
              {queuedCount > 0 ? (
                <>
                  <PrimaryButton
                    icon="refresh-cw"
                    label="Sync, then sign out"
                    onPress={() => performSignOut(true)}
                  />
                  <PrimaryButton
                    variant="outline"
                    label="Sign out · keep drafts on this phone"
                    onPress={() => performSignOut(false)}
                  />
                </>
              ) : (
                <PrimaryButton
                  variant="danger"
                  icon="log-out"
                  label="Sign out"
                  onPress={() => performSignOut(false)}
                />
              )}
              <PrimaryButton
                variant="ghost"
                label="Cancel"
                onPress={() => setShowSignOutModal(false)}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  scrollContent: { padding: 14, paddingBottom: 40 },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: Colors.cream,
    borderRadius: Radius.lg,
    padding: 12,
    marginBottom: 8,
  },
  profileName: { fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.text },
  profileSub: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  sectionLbl: {
    fontFamily: FontFamily.bold,
    fontSize: 9.5,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    color: Colors.textMuted,
    marginTop: 8,
    marginBottom: 6,
  },
  menuCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.cream,
    borderRadius: Radius.lg,
    paddingHorizontal: 11,
    paddingVertical: 10,
    marginBottom: 8,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontFamily: FontFamily.bold, fontSize: 12.5, color: Colors.text },
  rowSub: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted, marginTop: 1 },
  rightMeta: { fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.textMuted },
  redCountBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  redCountTxt: { fontFamily: FontFamily.bold, fontSize: 10.5, color: '#FFFFFF' },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  liveHalo: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: 'rgba(46, 125, 79, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: Colors.green },
  liveText: { fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.textMuted },
  footerText: {
    textAlign: 'center',
    fontFamily: FontFamily.regular,
    fontSize: 10.5,
    color: Colors.textMuted,
    marginTop: 12,
    lineHeight: 16,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,24,20,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    paddingBottom: 28,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetTitle: { fontFamily: FontFamily.bold, fontSize: 17, color: Colors.text, marginBottom: 6 },
});
