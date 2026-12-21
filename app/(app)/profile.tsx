/**
 * V101 Profile & My Profile (`app/(app)/profile.tsx`).
 * Displays role/office/manager, attendance pill, Mark Absent action for Admin/Manager,
 * Call/WhatsApp/Email bar, Today shift stats, Leave balance grid, Contact card,
 * and Sign out action when viewing own profile.
 */

import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuthStore } from '../../src/auth/store';
import { canManageTeam } from '../../src/auth/roles';
import { Colors, FontFamily, Radius, formatDMY, formatTime12 } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  AvatarCircle,
  BreadcrumbBar,
  CommunicationBar,
  KvRow,
  PrimaryButton,
  SectionLabel,
  TagPill,
  V101Card,
} from '../../src/components/v101/V101UI';
import {
  LEAVE_LIMITS,
  personByName,
  personForRole,
  useV101Store,
} from '../../src/v101/store';
import { PX_META, getTodayAtt } from './people';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getEmployeeProfile } from '../../src/services/directory';
import { changeCurrentPassword, listAuthSessions, revokeAuthSession } from '../../src/services/auth';

export default function ProfileScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewProfileScreen /> : <ServerProfileScreen />;
}

function formatSessionTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString();
}

function ServerProfileScreen() {
  const params = useLocalSearchParams<{ id?: string; name?: string }>();
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const signOut = useAuthStore(s => s.signOut);
  const refreshCurrentUser = useAuthStore(s => s.refreshCurrentUser);
  const clearSessionAfterPasswordChange = useAuthStore(s => s.clearSessionAfterPasswordChange);
  const client = useQueryClient();

  const paramId = typeof params.id === 'string' && params.id ? params.id : undefined;
  const paramName = typeof params.name === 'string' && params.name ? params.name : undefined;
  const targetEmployeeId = paramId ?? user?.employeeId ?? undefined;
  const isMe = !paramId || paramId === user?.employeeId;

  const [changePwOpen, setChangePwOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState('');

  const profile = useQuery({
    queryKey: ['employee-profile', user?.id, targetEmployeeId],
    queryFn: ({ signal }) => getEmployeeProfile(targetEmployeeId!, signal),
    enabled: !!targetEmployeeId,
  });

  const sessions = useQuery({
    queryKey: ['auth-sessions', user?.id],
    queryFn: ({ signal }) => listAuthSessions(signal),
    enabled: !!user?.id && isMe,
  });

  const changePwMutation = useMutation({
    mutationFn: () => changeCurrentPassword(currentPassword, newPassword),
    onSuccess: async () => {
      setChangePwOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwError('');
      await clearSessionAfterPasswordChange();
      Alert.alert('Password updated', 'All active sessions were closed. Sign in again with your new password.');
      router.replace('/(auth)/login');
    },
    onError: error => {
      setPwError(error instanceof Error ? error.message : 'Unable to change password.');
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (sessionId: string) => revokeAuthSession(sessionId),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['auth-sessions', user?.id] });
      try {
        await refreshCurrentUser();
      } catch {
        // If current session was revoked, ApiError 401 handler signs out automatically.
      }
    },
    onError: error => {
      Alert.alert('Unable to revoke session', error instanceof Error ? error.message : 'Please try again.');
    },
  });

  function handleSavePassword() {
    if (!currentPassword) {
      setPwError('Enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match.');
      return;
    }
    setPwError('');
    changePwMutation.mutate();
  }

  function confirmRevoke(sessionId: string) {
    Alert.alert(
      'Revoke session',
      'Revoking a session signs out that device. If this is your current session, you will need to sign in again.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Revoke', style: 'destructive', onPress: () => revokeMutation.mutate(sessionId) },
      ],
    );
  }

  const refreshAll = async () => {
    await Promise.allSettled([
      isMe ? refreshCurrentUser() : Promise.resolve(),
      isMe ? sessions.refetch() : Promise.resolve(),
      targetEmployeeId ? profile.refetch() : Promise.resolve(),
    ]);
  };

  const sessionRows = sessions.data?.data ?? [];
  const displayName = profile.data?.data.fullName || paramName || (isMe ? user?.displayName : '') || 'Team member';
  const displayEmail = profile.data?.data.workEmail || (isMe ? user?.email : undefined) || '—';
  const displayRole = profile.data?.data.roleCode || (isMe ? user?.role.name : undefined) || 'Member';

  return (
    <View style={styles.screen}>
      <V101Header title={isMe ? 'My profile' : 'Profile'} showBack showBell={false} showAvatar={false} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={profile.isRefetching || sessions.isRefetching} onRefresh={() => void refreshAll()} />}
      >
        <BreadcrumbBar parts={isMe ? ['More', 'My profile'] : ['More', 'People', displayName]} />
        <V101Card style={styles.heroCard}>
          <AvatarCircle name={displayName} size={58} color={Colors.primary} />
          <Text style={styles.name}>{displayName}</Text>
          <Text style={styles.sub}>{displayEmail}</Text>
          <View style={{ marginTop: 8, flexDirection: 'row', gap: 6 }}>
            <TagPill label={displayRole} tone="grn" />
            {isMe && permissions.length > 0 ? <TagPill label={`${permissions.length} modules`} tone="blue" /> : null}
          </View>
        </V101Card>

        {!isMe ? (
          <View style={{ marginBottom: 12 }}>
            <CommunicationBar
              phone={profile.data?.data.phone}
              email={profile.data?.data.workEmail}
            />
          </View>
        ) : null}

        <SectionLabel>Contact</SectionLabel>
        <V101Card>
          <KvRow label="Email" value={displayEmail} />
          <KvRow label="Phone" value={profile.data?.data.phone || '—'} mono />
          <KvRow label="Role" value={displayRole} last />
        </V101Card>

        {targetEmployeeId && profile.isPending ? <ActivityIndicator color={Colors.primary} style={{ marginVertical: 8 }} /> : null}
        {profile.isError ? <Text style={styles.sub}>Profile details could not be loaded: {profile.error.message}</Text> : null}
        {!targetEmployeeId ? <Text style={styles.sub}>No employee profile is linked to this account.</Text> : null}

        {isMe ? (
          <>
            <SectionLabel>Security & sessions</SectionLabel>
            <V101Card style={{ paddingVertical: 4 }}>
              <Pressable
                style={styles.linkRow}
                onPress={() => {
                  setPwError('');
                  setChangePwOpen(true);
                }}
              >
                <Feather name="key" size={16} color={Colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.linkTitle}>Change password</Text>
                  <Text style={styles.sub}>Updates password and closes all sessions</Text>
                </View>
                <Feather name="chevron-right" size={16} color={Colors.textLight} />
              </Pressable>
              <Pressable
                style={[styles.linkRow, { borderBottomWidth: 0 }]}
                onPress={() => router.push('/(app)/permissions')}
              >
                <Feather name="lock" size={16} color={Colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.linkTitle}>Role permissions</Text>
                  <Text style={styles.sub}>{`Signed in as ${user?.role.name ?? 'Member'}`}</Text>
                </View>
                <Feather name="chevron-right" size={16} color={Colors.textLight} />
              </Pressable>
            </V101Card>

            <SectionLabel right={`${sessionRows.length} active`}>Active sessions</SectionLabel>
            <V101Card>
              {sessions.isPending ? (
                <ActivityIndicator color={Colors.primary} />
              ) : sessions.isError ? (
                <Pressable onPress={() => void sessions.refetch()}>
                  <Text style={styles.sub}>{`${sessions.error.message} · Tap to retry`}</Text>
                </Pressable>
              ) : sessionRows.length === 0 ? (
                <Text style={styles.sub}>No active sessions found.</Text>
              ) : (
                sessionRows.map((s, idx) => (
                  <View key={s.id} style={[styles.sessionRow, idx === sessionRows.length - 1 && { borderBottomWidth: 0, paddingBottom: 0 }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.linkTitle}>{`Session ${s.id.slice(0, 8)}`}</Text>
                      <Text style={styles.sub}>{`Started ${formatSessionTimestamp(s.createdAt)}`}</Text>
                      <Text style={styles.sub}>{`Expires ${formatSessionTimestamp(s.expiresAt)}`}</Text>
                    </View>
                    <Pressable
                      style={styles.revokeBtn}
                      disabled={revokeMutation.isPending}
                      onPress={() => confirmRevoke(s.id)}
                    >
                      <Text style={styles.revokeTxt}>Revoke</Text>
                    </Pressable>
                  </View>
                ))
              )}
            </V101Card>

            <View style={{ marginTop: 10 }}>
              <PrimaryButton
                label="Sign out"
                icon="log-out"
                variant="outline"
                onPress={() => void signOut()}
              />
            </View>
          </>
        ) : null}
      </ScrollView>

      <Modal
        visible={changePwOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setChangePwOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setChangePwOpen(false)}>
          <Pressable style={styles.sheet} onPress={e => e.stopPropagation()}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Change password</Text>
            <Text style={styles.sub}>After changing your password, you will be signed out of all devices.</Text>

            <Text style={styles.inputLbl}>Current password</Text>
            <TextInput
              style={styles.input}
              secureTextEntry
              autoCapitalize="none"
              value={currentPassword}
              onChangeText={v => { setCurrentPassword(v); setPwError(''); }}
              placeholder="Current password"
              placeholderTextColor={Colors.textLight}
            />

            <Text style={styles.inputLbl}>New password</Text>
            <TextInput
              style={styles.input}
              secureTextEntry
              autoCapitalize="none"
              value={newPassword}
              onChangeText={v => { setNewPassword(v); setPwError(''); }}
              placeholder="At least 8 characters"
              placeholderTextColor={Colors.textLight}
            />

            <Text style={styles.inputLbl}>Confirm new password</Text>
            <TextInput
              style={styles.input}
              secureTextEntry
              autoCapitalize="none"
              value={confirmPassword}
              onChangeText={v => { setConfirmPassword(v); setPwError(''); }}
              placeholder="Re-enter new password"
              placeholderTextColor={Colors.textLight}
            />

            {!!pwError && <Text style={styles.errTxt}>{pwError}</Text>}

            <View style={{ gap: 8, marginTop: 14 }}>
              <PrimaryButton
                label={changePwMutation.isPending ? 'Updating…' : 'Update password'}
                disabled={changePwMutation.isPending}
                onPress={handleSavePassword}
              />
              <PrimaryButton
                label="Cancel"
                variant="outline"
                onPress={() => setChangePwOpen(false)}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function PreviewProfileScreen() {
  const params = useLocalSearchParams<{ name?: string }>();
  const user = useAuthStore(s => s.user);
  const signOut = useAuthStore(s => s.signOut);
  const roleKey = user?.role.key || 'MEMBER';
  const isManager = canManageTeam(user?.role?.key || 'MEMBER');
  const currentUser = personForRole(roleKey);

  const targetName = typeof params.name === 'string' && params.name ? params.name : currentUser.n;
  const isMe = targetName === currentUser.n;
  const person = personByName(targetName);
  const meta = PX_META[targetName] || {
    title: person.t,
    ph: person.phone || '+91 98XXX XXX00',
    em: person.email || 'team@clearenergy.in',
    join: '2024-01-01',
    base: person.o,
  };

  const { tasks, leaves, timings, absentUsers, markAbsent } = useV101Store();
  const att = getTodayAtt(targetName, timings, absentUsers);
  const timing = timings[targetName] || { s: '09:30', e: '18:30', g: 15, d: [1, 1, 1, 1, 1, 1, 0] };

  const openTasks = useMemo(
    () => tasks.filter(t => t.col !== 'done' && (t.a || '').includes(targetName)),
    [tasks, targetName],
  );
  const overdueTasks = useMemo(
    () => openTasks.filter(t => !!t.due && t.due < '2026-12-03').length,
    [openTasks],
  );

  const leaveBalances = useMemo(() => {
    const used = (ty: 'Casual' | 'Sick' | 'Earned') =>
      leaves
        .filter(l => l.who === targetName && l.ty === ty && (l.st === 'Approved' || l.st === 'Re-approved'))
        .reduce((s, l) => s + l.days, 0);
    return [
      { key: 'Casual', left: Math.max(0, LEAVE_LIMITS.Casual - used('Casual')) },
      { key: 'Sick', left: Math.max(0, LEAVE_LIMITS.Sick - used('Sick')) },
      { key: 'Earned', left: Math.max(0, LEAVE_LIMITS.Earned - used('Earned')) },
    ];
  }, [leaves, targetName]);

  const handleSignOut = async () => {
    await signOut();
    router.replace('/(auth)/signedout');
  };

  return (
    <View style={styles.screen}>
      <V101Header title={isMe ? 'My profile' : 'Profile'} showBack onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <BreadcrumbBar parts={['More', 'People', isMe ? 'My profile' : person.n]} />

        <V101Card style={styles.heroCard}>
          <AvatarCircle name={person.n} size={58} color={person.c} />
          <Text style={styles.name}>{person.n}</Text>
          <Text style={styles.sub}>{`${meta.title} · ${person.r}`}</Text>
          <Text style={styles.sub}>{`${person.o} · ${meta.base}`}</Text>
          <Text style={styles.sub}>{`Reports to ${person.to || (person.r === 'Admin' ? '—' : 'Rajender Reddy')}`}</Text>
          <View style={{ marginTop: 8 }}>
            <TagPill label={att.label} tone={att.tone} />
          </View>

          {att.st === 'absent' && isManager && !isMe ? (
            <View style={{ marginTop: 10, width: '100%' }}>
              <PrimaryButton
                small
                variant={absentUsers[person.n] ? 'outline' : 'danger'}
                label={absentUsers[person.n] ? 'Undo absent mark' : 'Not checked in · mark absent'}
                onPress={() => {
                  const next = !absentUsers[person.n];
                  markAbsent(person.n, next);
                  Alert.alert('Attendance', next ? `${person.n} marked absent for today.` : `Absent mark removed for ${person.n}.`);
                }}
              />
            </View>
          ) : null}
        </V101Card>

        {!isMe ? (
          <View style={{ marginBottom: 12 }}>
            <CommunicationBar phone={meta.ph} email={meta.em} />
          </View>
        ) : null}

        <SectionLabel>Today</SectionLabel>
        <V101Card>
          <KvRow label="Check-in" value={att.inT ? formatTime12(att.inT) : '—'} mono />
          <KvRow label="Check-out" value={att.outT ? formatTime12(att.outT) : att.inT ? 'on duty' : '—'} mono />
          <KvRow label="Reporting time" value={`${formatTime12(timing.s)} · ${timing.g} min grace`} />
          <KvRow label="Attendance in Dec" value={att.st === 'late' ? '92 % · 1 late' : '100 % · 0 late'} last />
        </V101Card>

        <SectionLabel>Leave left</SectionLabel>
        <View style={styles.balRow}>
          {leaveBalances.map(b => (
            <View key={b.key} style={styles.balTile}>
              <Text style={styles.balNum}>{b.left}</Text>
              <Text style={styles.balLab}>{b.key}</Text>
            </View>
          ))}
        </View>

        <SectionLabel>Contact</SectionLabel>
        <V101Card>
          <KvRow label="Mobile" value={meta.ph} mono />
          <KvRow label="Email" value={meta.em} />
          <KvRow label="Joined" value={formatDMY(meta.join)} last />
        </V101Card>

        <V101Card style={{ paddingVertical: 4 }}>
          <Pressable
            style={styles.linkRow}
            onPress={() => router.push('/(app)/tasks')}
          >
            <Feather name="check-square" size={16} color={Colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.linkTitle}>{`${isMe ? 'My open tasks' : 'Open tasks'} · ${openTasks.length}`}</Text>
              <Text style={styles.sub}>{`${overdueTasks} overdue`}</Text>
            </View>
            <Feather name="chevron-right" size={16} color={Colors.textLight} />
          </Pressable>

          {isMe ? (
            <>
              <Pressable
                style={styles.linkRow}
                onPress={() => router.push('/(app)/timings')}
              >
                <Feather name="clock" size={16} color={Colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.linkTitle}>My reporting time</Text>
                  <Text style={styles.sub}>{`${formatTime12(timing.s)} – ${formatTime12(timing.e)}`}</Text>
                </View>
                <Feather name="chevron-right" size={16} color={Colors.textLight} />
              </Pressable>

              <Pressable
                style={[styles.linkRow, { borderBottomWidth: 0 }]}
                onPress={() => router.push('/(app)/leaves')}
              >
                <Feather name="calendar" size={16} color={Colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.linkTitle}>Apply leave</Text>
                  <Text style={styles.sub}>{`Goes to ${person.to || 'Rajender Reddy'}`}</Text>
                </View>
                <Feather name="chevron-right" size={16} color={Colors.textLight} />
              </Pressable>
            </>
          ) : null}
        </V101Card>

        {isMe ? (
          <PrimaryButton
            variant="outline"
            icon="log-out"
            label="Sign out"
            onPress={handleSignOut}
            style={{ marginTop: 8 }}
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 36 },
  heroCard: { alignItems: 'center', paddingVertical: 18 },
  name: { fontFamily: FontFamily.bold, fontSize: 18, color: Colors.text, marginTop: 8 },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  balRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  balTile: {
    flex: 1,
    backgroundColor: Colors.cream,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 10,
    alignItems: 'center',
  },
  balNum: { fontFamily: FontFamily.bold, fontSize: 20, color: Colors.primary },
  balLab: { fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  linkTitle: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  revokeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.red,
  },
  revokeTxt: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.red },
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
  sheetTitle: { fontFamily: FontFamily.bold, fontSize: 17, color: Colors.text, marginBottom: 4 },
  inputLbl: { fontFamily: FontFamily.semibold, fontSize: 12.5, color: Colors.text, marginTop: 10, marginBottom: 4 },
  input: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: Colors.text,
  },
  errTxt: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.red, marginTop: 8 },
});
