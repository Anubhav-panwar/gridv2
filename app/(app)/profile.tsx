/**
 * V101 Profile & My Profile (`app/(app)/profile.tsx`).
 * Displays role/office/manager/direct-reports, today's attendance, Grid Score / LQI assessment
 * reconciled 1:1 with the person's Leads, Tasks, and Visits, plus Leave balances & Sessions.
 */

import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../src/auth/store';
import { canManageTeam, hasModuleAccess } from '../../src/auth/roles';
import { Colors, FontFamily, Radius, formatDMY, formatTime12, inr } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  AvatarCircle,
  BreadcrumbBar,
  KpiTile,
  KvRow,
  PrimaryButton,
  SectionLabel,
  SegmentedTabs,
  TagPill,
  V101Card,
  WhatsAppIcon,
  type TagTone,
} from '../../src/components/v101/V101UI';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { listAuthSessions, revokeAuthSession } from '../../src/services/auth';
import {
  computePersonAssessment,
  fetchPersonProfileBundle,
  formatClockInTimezone,
  leadDetailRouteForSegment,
  leadSegmentForLead,
  lqiBandForScore,
  resolveAttendanceDisplay,
  updateEmployeeProfile,
  type PersonAssessment,
} from '../../src/services/directory';
import { formatDuration } from '../../src/checkins/utils';
import { V101_TODAY, LEAVE_LIMITS, personByName, personForRole, useV101Store } from '../../src/v101/store';
import { PX_META, getTodayAtt } from './people';

type ProfileTab = 'over' | 'leads' | 'tasks' | 'visits' | 'att';

export default function ProfileScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewProfileScreen /> : <ServerProfileScreen />;
}

function formatSessionTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString();
}

function monthShortFromIso(isoDate?: string | null, timezone = 'Asia/Kolkata'): string {
  try {
    const dt = isoDate ? new Date(`${isoDate.slice(0, 10)}T12:00:00Z`) : new Date();
    if (!Number.isNaN(dt.getTime())) {
      return new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: timezone }).format(dt);
    }
  } catch {
    // fallback below
  }
  return 'Month';
}

function ProfileCommButtons({ phone, email }: { phone?: string | null; email?: string | null }) {
  const digits = String(phone || '').replace(/\D/g, '');
  const waDigits = digits.length === 10 ? `91${digits}` : digits;
  const openUrl = (url: string, label: string) => {
    Linking.openURL(url).catch(() => Alert.alert('Unavailable', `${label} is not available on this device.`));
  };

  return (
    <View style={styles.commRow}>
      <Pressable
        style={[styles.commBtn, !digits && styles.commBtnDisabled]}
        disabled={!digits}
        onPress={() => openUrl(`tel:${digits}`, 'Phone call')}
      >
        <Feather name="phone" size={13} color={digits ? Colors.primary : Colors.textLight} />
        <Text style={[styles.commBtnTxt, !digits && styles.commBtnTxtDisabled]}>Call</Text>
      </Pressable>
      <Pressable
        style={[styles.commBtn, !waDigits && styles.commBtnDisabled]}
        disabled={!waDigits}
        onPress={() => openUrl(`https://wa.me/${waDigits}`, 'WhatsApp')}
      >
        <WhatsAppIcon size={13} color={waDigits ? Colors.primary : Colors.textLight} />
        <Text style={[styles.commBtnTxt, !waDigits && styles.commBtnTxtDisabled]}>WhatsApp</Text>
      </Pressable>
      <Pressable
        style={[styles.commBtn, !email && styles.commBtnDisabled]}
        disabled={!email}
        onPress={() => openUrl(`mailto:${email}`, 'Email')}
      >
        <Feather name="mail" size={13} color={email ? Colors.primary : Colors.textLight} />
        <Text style={[styles.commBtnTxt, !email && styles.commBtnTxtDisabled]}>Email</Text>
      </Pressable>
    </View>
  );
}

function bandTone(band?: string | null): TagTone {
  if (band === 'Excellent' || band === 'High') return 'grn';
  if (band === 'Strong' || band === 'Medium') return 'blue';
  if (band === 'Developing') return 'gld';
  return 'ter';
}

function GridScoreAndLqiCard({
  assessment,
  onPressTab,
}: {
  assessment: PersonAssessment;
  onPressTab?: (tab: ProfileTab) => void;
}) {
  const { gridScore, leads, tasks, visits } = assessment;

  return (
    <V101Card style={styles.assessCard}>
      <View style={styles.assessHeader}>
        <View style={styles.scoreBlock}>
          <Text style={styles.assessEyebrow}>GRID SCORE</Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
            <Text style={styles.scoreBig}>
              {gridScore.score != null ? gridScore.score : '—'}
            </Text>
            <Text style={styles.scoreOut}>/ {gridScore.maxScore}</Text>
          </View>
          {gridScore.band ? <TagPill label={gridScore.band} tone={bandTone(gridScore.band)} /> : null}
        </View>

        <View style={styles.assessDivider} />

        <View style={styles.scoreBlock}>
          <Text style={styles.assessEyebrow}>AVG LQI (LEADS)</Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
            <Text style={styles.scoreBig}>
              {leads.status === 'restricted' ? '—' : leads.avgLqi != null ? leads.avgLqi : '—'}
            </Text>
            <Text style={styles.scoreOut}>/ 100</Text>
          </View>
          {leads.status === 'restricted' ? (
            <TagPill label="Restricted" tone="gry" />
          ) : leads.lqiBand ? (
            <TagPill label={`${leads.lqiBand} quality`} tone={bandTone(leads.lqiBand)} />
          ) : (
            <TagPill label="No scored leads" tone="gry" />
          )}
        </View>
      </View>

      {gridScore.serverReportScore != null ? (
        <View style={styles.reportRefStrip}>
          <Feather name="bar-chart-2" size={12} color={Colors.primary} />
          <Text style={styles.reportRefText}>
            {`Report 04 (Team performance) Lead Avg Score: ${gridScore.serverReportScore} · Reconciled live below`}
          </Text>
        </View>
      ) : null}

      {/* LQI distribution strip from owned leads */}
      {leads.status === 'ok' && leads.ownedCount > 0 ? (
        <View style={styles.lqiBandsRow}>
          <View style={[styles.lqiBandChip, { backgroundColor: '#E2F1E8' }]}>
            <Text style={[styles.lqiBandTxt, { color: Colors.green }]}>
              {`High (≥70): ${leads.bandCounts.high}`}
            </Text>
          </View>
          <View style={[styles.lqiBandChip, { backgroundColor: '#FBF0D6' }]}>
            <Text style={[styles.lqiBandTxt, { color: Colors.amber }]}>
              {`Med (45-69): ${leads.bandCounts.medium}`}
            </Text>
          </View>
          <View style={[styles.lqiBandChip, { backgroundColor: '#F8E4DD' }]}>
            <Text style={[styles.lqiBandTxt, { color: Colors.red }]}>
              {`Low (<45): ${leads.bandCounts.low}`}
            </Text>
          </View>
        </View>
      ) : null}

      {/* 4-pillar breakdown bars */}
      <View style={styles.pillarList}>
        {gridScore.pillars.map(p => {
          const pct = Math.max(0, Math.min(100, Math.round((p.score / p.maxScore) * 100)));
          const barColor =
            p.restricted
              ? Colors.textLight
              : pct >= 75
              ? Colors.green
              : pct >= 50
              ? Colors.blue
              : pct >= 25
              ? Colors.amber
              : Colors.red;
          const targetTab: ProfileTab =
            p.key === 'pipeline' ? 'leads' : p.key === 'discipline' ? 'tasks' : p.key === 'field' ? 'visits' : 'att';
          return (
            <Pressable
              key={p.key}
              style={styles.pillarRow}
              onPress={() => onPressTab?.(targetTab)}
            >
              <View style={styles.pillarTop}>
                <Text style={styles.pillarLabel}>{p.label}</Text>
                <Text style={styles.pillarScore}>
                  {p.restricted ? 'Restricted' : `${p.score} / ${p.maxScore}`}
                </Text>
              </View>
              <View style={styles.pillarTrack}>
                <View style={[styles.pillarFill, { width: `${pct}%`, backgroundColor: barColor }]} />
              </View>
              <Text style={styles.pillarSub}>{p.rawSummary}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* Matched totals strip */}
      <View style={styles.matchFooter}>
        <Text style={styles.matchFooterTxt}>
          {`Matched figures: ${leads.status === 'restricted' ? 'Leads restricted' : `${leads.ownedCount} leads`} · ${
            tasks.status === 'restricted' ? 'Tasks restricted' : `${tasks.total} tasks`
          } · ${visits.status === 'restricted' ? 'Visits restricted' : `${visits.total} visits`}`}
        </Text>
      </View>
    </V101Card>
  );
}

function ServerProfileScreen() {
  const params = useLocalSearchParams<{ id?: string; name?: string; tab?: string }>();
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const signOut = useAuthStore(s => s.signOut);
  const refreshCurrentUser = useAuthStore(s => s.refreshCurrentUser);
  const client = useQueryClient();

  const initialTab: ProfileTab =
    params.tab === 'leads' || params.tab === 'tasks' || params.tab === 'visits' || params.tab === 'att'
      ? params.tab
      : 'over';
  const [tab, setTab] = useState<ProfileTab>(initialTab);
  const [todayOpen, setTodayOpen] = useState(true);
  const [contactOpen, setContactOpen] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [editPhone, setEditPhone] = useState('');
  const [editBaseLocation, setEditBaseLocation] = useState('');

  const paramId = typeof params.id === 'string' && params.id ? params.id : undefined;
  const paramName = typeof params.name === 'string' && params.name ? params.name : undefined;
  const targetEmployeeId = paramId ?? user?.employeeId ?? user?.id ?? undefined;
  const isMe = !paramId || paramId === user?.employeeId || paramId === user?.id;

  const roleKey = user?.role.key || 'MEMBER';
  const canEditPerson =
    canManageTeam(roleKey) || hasModuleAccess(permissions, roleKey, 'people', 'write');

  const bundleQuery = useQuery({
    queryKey: ['person-profile-bundle', user?.id, targetEmployeeId],
    queryFn: ({ signal }) =>
      fetchPersonProfileBundle(targetEmployeeId!, { signal, viewerUserId: user?.id }),
    enabled: !!targetEmployeeId,
  });

  const sessions = useQuery({
    queryKey: ['auth-sessions', user?.id],
    queryFn: ({ signal }) => listAuthSessions(signal),
    enabled: !!user?.id && isMe,
  });

  const revokeMutation = useMutation({
    mutationFn: (sessionId: string) => revokeAuthSession(sessionId),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['auth-sessions', user?.id] });
      try {
        await refreshCurrentUser();
      } catch {
        // 401 handler signs out if current session was revoked.
      }
    },
    onError: error => {
      Alert.alert('Unable to revoke session', error instanceof Error ? error.message : 'Please try again.');
    },
  });

  const editMutation = useMutation({
    mutationFn: () => {
      const emp = bundleQuery.data?.employee;
      if (!emp?.id) throw new Error('Employee record unavailable.');
      return updateEmployeeProfile(
        emp.id,
        {
          phone: editPhone.trim(),
          baseLocation: editBaseLocation.trim(),
        },
        emp.version ?? 1,
      );
    },
    onSuccess: async () => {
      setEditOpen(false);
      await Promise.allSettled([
        bundleQuery.refetch(),
        client.invalidateQueries({ queryKey: ['people-directory'] }),
      ]);
      Alert.alert('Profile updated', 'Employee contact and base location saved.');
    },
    onError: error => {
      Alert.alert('Unable to save changes', error instanceof Error ? error.message : 'Please try again.');
    },
  });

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
      targetEmployeeId ? bundleQuery.refetch() : Promise.resolve(),
    ]);
  };

  const bundle = bundleQuery.data;
  const emp = bundle?.employee;
  const entry = bundle?.entry;
  const assess = bundle?.assessment;
  const timezone = bundle?.timezone || 'Asia/Kolkata';

  const displayName =
    entry?.fullName || emp?.fullName || paramName || (isMe ? user?.displayName : '') || 'Team member';
  const displayEmail = emp?.workEmail || emp?.email || (isMe ? user?.email : undefined) || '—';
  const displayRole = entry?.role.name || emp?.roleCode || (isMe ? user?.role.name : undefined) || 'Member';
  const todayAtt = entry?.attendance ?? resolveAttendanceDisplay(emp, bundle?.todayAttendance, timezone);

  const sessionRows = sessions.data?.data ?? [];
  const monthLabel = monthShortFromIso(bundle?.todayDate, timezone);
  const heroRoleLine =
    entry?.designation && entry.designation !== displayRole
      ? `${entry.designation} · ${displayRole}`
      : displayRole;
  const heroLocationLine = [entry?.officeName, entry?.baseLocation]
    .filter(v => v && v !== '—')
    .join(' · ');

  return (
    <View style={styles.screen}>
      <V101Header
        title={isMe ? 'My profile' : 'Profile'}
        showBack
        showBell={hasModuleAccess(permissions, roleKey, 'notifications')}
        showAvatar
        onBack={() => router.back()}
      />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={bundleQuery.isRefetching || sessions.isRefetching}
            onRefresh={() => void refreshAll()}
          />
        }
      >
        <BreadcrumbBar parts={isMe ? ['More', 'My profile'] : ['people', 'Profile']} />

        <V101Card style={styles.heroCard}>
          <AvatarCircle name={displayName} size={58} color={entry?.avatarColor || Colors.primary} />
          <Text style={styles.name}>{displayName}</Text>
          <Text style={styles.sub}>{heroRoleLine}</Text>
          {heroLocationLine ? <Text style={styles.sub}>{heroLocationLine}</Text> : null}
          {entry?.managerName && entry.managerName !== '—' ? (
            <Pressable
              onPress={() => {
                if (entry.managerId) {
                  router.push({
                    pathname: '/(app)/profile',
                    params: { id: entry.managerId, name: entry.managerName },
                  });
                }
              }}
            >
              <Text style={[styles.sub, entry.managerId ? { color: Colors.primary, fontFamily: FontFamily.semibold } : null]}>
                {`Reports to ${entry.managerName}`}
              </Text>
            </Pressable>
          ) : null}

          <View style={styles.heroTags}>
            <TagPill label={todayAtt.label.toUpperCase()} tone={todayAtt.tone} />
          </View>

          {canEditPerson && emp && !emp.isUserOnly ? (
            <Pressable
              style={styles.editInlineBtn}
              onPress={() => {
                setEditPhone(emp.phone || '');
                setEditBaseLocation(emp.baseLocation || '');
                setEditOpen(true);
              }}
            >
              <Feather name="edit-2" size={12} color={Colors.primary} />
              <Text style={styles.editInlineTxt}>Edit details</Text>
            </Pressable>
          ) : null}
        </V101Card>

        {!isMe ? (
          <View style={{ marginBottom: 4 }}>
            <ProfileCommButtons phone={emp?.phone} email={emp?.workEmail || emp?.email} />
          </View>
        ) : null}

        {!targetEmployeeId ? (
          <V101Card>
            <Text style={styles.sub}>No employee profile is linked to this account.</Text>
          </V101Card>
        ) : bundleQuery.isPending ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={Colors.primary} />
            <Text style={styles.sub}>Loading profile details…</Text>
          </View>
        ) : bundleQuery.isError ? (
          <V101Card>
            <Text style={styles.linkTitle}>Profile details could not be loaded</Text>
            <Text style={[styles.sub, { marginBottom: 10 }]}>{bundleQuery.error.message}</Text>
            <PrimaryButton small label="Retry" icon="refresh-cw" onPress={() => void bundleQuery.refetch()} />
          </V101Card>
        ) : bundle && assess ? (
          <>
            {/* 1. TODAY */}
            <Pressable style={styles.foldHdrRow} onPress={() => setTodayOpen(v => !v)}>
              <Text style={styles.foldHdrTxt}>TODAY</Text>
              <Feather name={todayOpen ? 'chevron-down' : 'chevron-right'} size={15} color={Colors.textMuted} />
            </Pressable>
            {todayOpen ? (
              <V101Card>
                <KvRow
                  label="Check-in"
                  value={todayAtt.checkInAt ? formatClockInTimezone(todayAtt.checkInAt, timezone) : '—'}
                  mono
                />
                <KvRow
                  label="Check-out"
                  value={
                    todayAtt.checkOutAt
                      ? formatClockInTimezone(todayAtt.checkOutAt, timezone)
                      : todayAtt.checkInAt
                      ? 'on duty'
                      : '—'
                  }
                  mono
                />
                <KvRow
                  label="Reporting time"
                  value={
                    bundle.timing
                      ? `${formatClockInTimezone(bundle.timing.startTime, timezone)} · ${bundle.timing.graceMinutes} min grace`
                      : '—'
                  }
                />
                <KvRow
                  label={`Attendance in ${monthLabel}`}
                  value={
                    assess.attendance.status === 'restricted'
                      ? 'Restricted'
                      : assess.attendance.attendancePct != null
                      ? `${assess.attendance.attendancePct} % · ${assess.attendance.lateDays} late`
                      : 'No scheduled days yet'
                  }
                  last
                />
              </V101Card>
            ) : null}

            {/* 2. LEAVE LEFT (clickable -> opens Leaves) */}
            <Pressable style={styles.foldHdrRow} onPress={() => router.push('/(app)/leaves')}>
              <Text style={styles.foldHdrTxt}>LEAVE LEFT</Text>
              <Text style={styles.foldActionTxt}>Leaves ›</Text>
            </Pressable>
            {bundle.leaveBalancesStatus === 'restricted' ? (
              <Pressable onPress={() => router.push('/(app)/leaves')}>
                <V101Card>
                  <Text style={styles.sub}>Leave balance details are restricted · tap to open Leaves</Text>
                </V101Card>
              </Pressable>
            ) : bundle.leaveBalances.length === 0 ? (
              <Pressable onPress={() => router.push('/(app)/leaves')}>
                <V101Card>
                  <Text style={styles.sub}>No leave balance policies configured · tap to open Leaves</Text>
                </V101Card>
              </Pressable>
            ) : (
              <View style={styles.balRow}>
                {bundle.leaveBalances.slice(0, 4).map(b => {
                  const t = bundle.leaveTypes.find(lt => lt.id === b.leaveTypeId);
                  const label = String(t?.name || b.leaveTypeId || 'Leave').replace(/ leave$/i, '');
                  return (
                    <Pressable
                      key={b.leaveTypeId}
                      style={styles.balTile}
                      onPress={() => router.push('/(app)/leaves')}
                    >
                      <Text style={styles.balNum}>{b.remaining}</Text>
                      <Text style={styles.balLab} numberOfLines={1}>
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {/* 3. CONTACT */}
            <Pressable style={styles.foldHdrRow} onPress={() => setContactOpen(v => !v)}>
              <Text style={styles.foldHdrTxt}>CONTACT</Text>
              <Feather name={contactOpen ? 'chevron-down' : 'chevron-right'} size={15} color={Colors.textMuted} />
            </Pressable>
            {contactOpen ? (
              <V101Card>
                <KvRow label="Mobile" value={emp?.phone || '—'} mono />
                <KvRow label="Email" value={displayEmail} last={!emp?.joiningDate} />
                {emp?.joiningDate ? <KvRow label="Joined" value={formatDMY(emp.joiningDate)} last /> : null}
              </V101Card>
            ) : null}

            {/* 4. Open tasks · N (and My reporting time / Apply leave when isMe) */}
            <Pressable style={styles.shortcutCard} onPress={() => router.push('/(app)/tasks')}>
              <Feather name="check-square" size={16} color={Colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.linkTitle}>
                  {`${isMe ? 'My open tasks' : 'Open tasks'} · ${
                    assess.tasks.status === 'restricted' ? '—' : assess.tasks.open
                  }`}
                </Text>
                <Text style={styles.sub}>
                  {assess.tasks.status === 'restricted'
                    ? 'Restricted for your role'
                    : `${assess.tasks.overdue} overdue`}
                </Text>
              </View>
              <Feather name="chevron-right" size={16} color={Colors.textLight} />
            </Pressable>

            {isMe ? (
              <>
                <Pressable style={styles.shortcutCard} onPress={() => router.push('/(app)/timings')}>
                  <Feather name="clock" size={16} color={Colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.linkTitle}>My reporting time</Text>
                    <Text style={styles.sub}>
                      {bundle.timing
                        ? `${formatClockInTimezone(bundle.timing.startTime, timezone)} – ${formatClockInTimezone(bundle.timing.endTime, timezone)}`
                        : 'View schedule'}
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={16} color={Colors.textLight} />
                </Pressable>

                <Pressable
                  style={styles.shortcutCard}
                  onPress={() => router.push({ pathname: '/(app)/leaves', params: { apply: '1' } })}
                >
                  <Feather name="calendar" size={16} color={Colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.linkTitle}>Apply leave</Text>
                    <Text style={styles.sub}>
                      {entry?.managerName && entry.managerName !== '—'
                        ? `Goes to ${entry.managerName}`
                        : 'Apply leave or view balance'}
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={16} color={Colors.textLight} />
                </Pressable>
              </>
            ) : null}

            {/* 5. Grid Score & LQI Assessment + Reconciled Activity Drilldown */}
            <SectionLabel right={bundle.todayDate}>Grid Score & LQI assessment</SectionLabel>
            <GridScoreAndLqiCard assessment={assess} onPressTab={setTab} />

            <SegmentedTabs<ProfileTab>
              small
              value={tab}
              onChange={setTab}
              options={[
                { key: 'over', label: 'Overview' },
                {
                  key: 'leads',
                  label: `Leads (${assess.leads.status === 'restricted' ? '—' : assess.leads.ownedCount})`,
                },
                {
                  key: 'tasks',
                  label: `Tasks (${assess.tasks.status === 'restricted' ? '—' : assess.tasks.total})`,
                },
                {
                  key: 'visits',
                  label: `Visits (${assess.visits.status === 'restricted' ? '—' : assess.visits.total})`,
                },
                { key: 'att', label: 'Att/Leave' },
              ]}
            />

            <View style={{ marginTop: 10 }}>
              {tab === 'over' ? (
                <>
                  <SectionLabel right="1:1 reconciled">Activity figures</SectionLabel>
                  <View style={styles.kpiRow}>
                    <KpiTile
                      label="Owned leads"
                      value={assess.leads.status === 'restricted' ? '—' : assess.leads.ownedCount}
                      sub={
                        assess.leads.status === 'restricted'
                          ? 'restricted'
                          : `${assess.leads.wonCount} won · ${assess.leads.openCount} open`
                      }
                      tone="green"
                      onPress={() => setTab('leads')}
                    />
                    <KpiTile
                      label="Tasks"
                      value={assess.tasks.status === 'restricted' ? '—' : assess.tasks.total}
                      sub={
                        assess.tasks.status === 'restricted'
                          ? 'restricted'
                          : `${assess.tasks.done} done · ${assess.tasks.overdue} overdue`
                      }
                      tone={assess.tasks.overdue > 0 ? 'red' : 'blue'}
                      onPress={() => setTab('tasks')}
                    />
                  </View>
                  <View style={[styles.kpiRow, { marginTop: 8, marginBottom: 12 }]}>
                    <KpiTile
                      label="Site visits"
                      value={assess.visits.status === 'restricted' ? '—' : assess.visits.total}
                      sub={
                        assess.visits.status === 'restricted'
                          ? 'restricted'
                          : assess.visits.insideRadiusPct != null
                          ? `${assess.visits.insideRadiusPct}% inside pin`
                          : 'no visits yet'
                      }
                      tone="default"
                      onPress={() => setTab('visits')}
                    />
                    <KpiTile
                      label="Proposals"
                      value={assess.leads.status === 'restricted' ? '—' : assess.leads.proposalsCount}
                      sub={
                        assess.leads.avgLqi != null
                          ? `Avg LQI ${assess.leads.avgLqi}`
                          : 'across owned leads'
                      }
                      tone="amber"
                      onPress={() => setTab('leads')}
                    />
                  </View>

                  {bundle.directReports.length > 0 ? (
                    <>
                      <SectionLabel right={`${bundle.directReports.length} direct`}>Team reporting here</SectionLabel>
                      <V101Card style={{ paddingVertical: 4 }}>
                        {bundle.directReports.map((rep, idx) => (
                          <Pressable
                            key={rep.id}
                            style={[
                              styles.linkRow,
                              idx === bundle.directReports.length - 1 && { borderBottomWidth: 0 },
                            ]}
                            onPress={() =>
                              router.push({
                                pathname: '/(app)/profile',
                                params: { id: rep.id, name: rep.fullName },
                              })
                            }
                          >
                            <AvatarCircle name={rep.fullName} size={30} color={rep.avatarColor} />
                            <View style={{ flex: 1 }}>
                              <Text style={styles.linkTitle}>{rep.fullName}</Text>
                              <Text style={styles.sub}>{`${rep.designation} · ${rep.whereText}`}</Text>
                            </View>
                            <TagPill label={rep.attendance.label} tone={rep.attendance.tone} />
                            <Feather name="chevron-right" size={14} color={Colors.textLight} />
                          </Pressable>
                        ))}
                      </V101Card>
                    </>
                  ) : null}

                  <SectionLabel>Organization</SectionLabel>
                  <V101Card>
                    <KvRow label="Office" value={entry?.officeName || '—'} />
                    <KvRow label="Department" value={entry?.departmentName || '—'} />
                    <KvRow label="Role" value={displayRole} last />
                  </V101Card>

                  {isMe ? (
                    <>
                      <Pressable
                        style={styles.shortcutCard}
                        onPress={() => router.push('/(app)/permissions')}
                      >
                        <Feather name="lock" size={16} color={Colors.primary} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.linkTitle}>Role permissions</Text>
                          <Text style={styles.sub}>{`Signed in as ${user?.role.name ?? 'Member'}`}</Text>
                        </View>
                        <Feather name="chevron-right" size={16} color={Colors.textLight} />
                      </Pressable>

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
                            <View
                              key={s.id}
                              style={[
                                styles.sessionRow,
                                idx === sessionRows.length - 1 && { borderBottomWidth: 0, paddingBottom: 0 },
                              ]}
                            >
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
                </>
              ) : null}

              {tab === 'leads' ? (
                <>
                  <SectionLabel right={assess.leads.avgLqi != null ? `Avg LQI ${assess.leads.avgLqi}` : undefined}>
                    {`Owned leads · ${assess.leads.ownedCount}`}
                  </SectionLabel>
                  {assess.leads.status === 'restricted' ? (
                    <V101Card>
                      <Text style={styles.sub}>
                        Leads for this colleague are restricted by your role permissions.
                      </Text>
                    </V101Card>
                  ) : (
                    <>
                      <V101Card>
                        <KvRow label="Total owned" value={String(assess.leads.ownedCount)} mono />
                        <KvRow
                          label="Breakdown"
                          value={`${assess.leads.openCount} open · ${assess.leads.wonCount} won · ${assess.leads.lostCount} lost`}
                        />
                        <KvRow label="Follow-ups overdue" value={String(assess.leads.followUpsOverdueCount)} mono />
                        <KvRow
                          label="Won LPG volume"
                          value={
                            assess.leads.wonLpgKgPerMonth > 0
                              ? `${inr(Math.round(assess.leads.wonLpgKgPerMonth))} kg/mo`
                              : '—'
                          }
                          mono
                          last
                        />
                      </V101Card>

                      <V101Card style={{ paddingVertical: 4 }}>
                        {assess.leads.items.length === 0 ? (
                          <Text style={styles.emptyTxt}>No owned leads recorded for this person.</Text>
                        ) : (
                          assess.leads.items.map((l, idx) => {
                            const stName =
                              bundle.leadOptions?.['lead-stages']?.find(s => s.id === l.stageId)?.name || 'Lead';
                            const seg = leadSegmentForLead(l, bundle.leadOptions?.['lead-types']);
                            const rawScore = l.score ?? l.calculation?.score;
                            const hasScore = rawScore != null && Number.isFinite(Number(rawScore));
                            const scoreNum = hasScore ? Math.round(Number(rawScore)) : null;
                            const lqiB = scoreNum != null ? lqiBandForScore(scoreNum) : null;
                            return (
                              <Pressable
                                key={l.id}
                                style={[
                                  styles.linkRow,
                                  idx === assess.leads.items.length - 1 && { borderBottomWidth: 0 },
                                ]}
                                onPress={() =>
                                  router.push({
                                    pathname: leadDetailRouteForSegment(seg),
                                    params: { id: l.id },
                                  })
                                }
                              >
                                <View style={{ flex: 1 }}>
                                  <Text style={styles.linkTitle}>{l.companyName}</Text>
                                  <Text style={styles.sub}>
                                    {`${l.code || l.id.slice(0, 8)} · ${stName}${
                                      l.followUpDate ? ` · FU ${formatDMY(l.followUpDate.slice(0, 10))}` : ''
                                    }`}
                                  </Text>
                                </View>
                                {scoreNum != null && lqiB ? (
                                  <TagPill label={`LQI ${scoreNum} · ${lqiB}`} tone={bandTone(lqiB)} />
                                ) : (
                                  <TagPill label={stName} tone="gry" />
                                )}
                                <Feather name="chevron-right" size={14} color={Colors.textLight} />
                              </Pressable>
                            );
                          })
                        )}
                      </V101Card>
                    </>
                  )}
                </>
              ) : null}

              {tab === 'tasks' ? (
                <>
                  <SectionLabel right={`${assess.tasks.done} done · ${assess.tasks.overdue} overdue`}>
                    {`Assigned & owned tasks · ${assess.tasks.total}`}
                  </SectionLabel>
                  {assess.tasks.status === 'restricted' ? (
                    <V101Card>
                      <Text style={styles.sub}>
                        Tasks for this colleague are restricted by your role permissions.
                      </Text>
                    </V101Card>
                  ) : (
                    <>
                      <V101Card>
                        <KvRow label="Total tasks" value={String(assess.tasks.total)} mono />
                        <KvRow
                          label="Open vs Done"
                          value={`${assess.tasks.open} open · ${assess.tasks.done} done`}
                        />
                        <KvRow label="Overdue" value={String(assess.tasks.overdue)} mono last />
                      </V101Card>

                      <V101Card style={{ paddingVertical: 4 }}>
                        {assess.tasks.items.length === 0 ? (
                          <Text style={styles.emptyTxt}>No tasks assigned to this person.</Text>
                        ) : (
                          assess.tasks.items.map((t, idx) => {
                            const st = String(t.status || 'todo').toLowerCase();
                            const isDone = st === 'done' || st === 'completed' || st === 'closed';
                            const isOver = !isDone && !!t.dueDate && t.dueDate.slice(0, 10) < bundle.todayDate;
                            const pillTone: TagTone = isDone ? 'grn' : isOver ? 'ter' : 'blue';
                            const pillLabel = isDone ? 'Done' : isOver ? 'Overdue' : st.toUpperCase();
                            return (
                              <Pressable
                                key={t.id}
                                style={[
                                  styles.linkRow,
                                  idx === assess.tasks.items.length - 1 && { borderBottomWidth: 0 },
                                ]}
                                onPress={() => router.push({ pathname: '/(app)/task-detail', params: { id: t.id } })}
                              >
                                <View style={{ flex: 1 }}>
                                  <Text style={styles.linkTitle} numberOfLines={1}>
                                    {t.title}
                                  </Text>
                                  <Text style={styles.sub}>
                                    {`${t.code || t.id.slice(0, 8)}${
                                      t.dueDate ? ` · due ${formatDMY(t.dueDate.slice(0, 10))}` : ''
                                    }`}
                                  </Text>
                                </View>
                                <TagPill label={pillLabel} tone={pillTone} />
                                <Feather name="chevron-right" size={14} color={Colors.textLight} />
                              </Pressable>
                            );
                          })
                        )}
                      </V101Card>
                    </>
                  )}
                </>
              ) : null}

              {tab === 'visits' ? (
                <>
                  <SectionLabel
                    right={
                      assess.visits.insideRadiusPct != null
                        ? `${assess.visits.insideRadiusPct}% inside pin`
                        : undefined
                    }
                  >
                    {`Site visits · ${assess.visits.total}`}
                  </SectionLabel>
                  {assess.visits.status === 'restricted' ? (
                    <V101Card>
                      <Text style={styles.sub}>
                        Field visits for this colleague are restricted by your role permissions.
                      </Text>
                    </V101Card>
                  ) : (
                    <>
                      <V101Card>
                        <KvRow label="Total visits" value={String(assess.visits.total)} mono />
                        <KvRow
                          label="Status"
                          value={`${assess.visits.completed} completed · ${assess.visits.active} active`}
                        />
                        <KvRow
                          label="Inside GPS pin"
                          value={
                            assess.visits.total > 0
                              ? `${assess.visits.insideRadius}/${assess.visits.total} (${assess.visits.insideRadiusPct ?? 0}%)`
                              : '0'
                          }
                          mono
                        />
                        <KvRow
                          label="Time on site"
                          value={assess.visits.totalMinutes > 0 ? formatDuration(assess.visits.totalMinutes) : '—'}
                          last
                        />
                      </V101Card>

                      <V101Card style={{ paddingVertical: 4 }}>
                        {assess.visits.items.length === 0 ? (
                          <Text style={styles.emptyTxt}>No site visits recorded for this person.</Text>
                        ) : (
                          assess.visits.items.map((v, idx) => {
                            const matchedLead = assess.leads.items.find(l => l.id === v.leadId);
                            const title =
                              matchedLead?.companyName ||
                              (v as { leadName?: string }).leadName ||
                              `Lead ${String(v.leadId || '').slice(0, 8)}`;
                            const inPin = v.insideRadius === true;
                            const distTxt =
                              v.distanceMetres != null ? `${Math.round(Number(v.distanceMetres))} m` : '';
                            return (
                              <View
                                key={v.id}
                                style={[
                                  styles.linkRow,
                                  idx === assess.visits.items.length - 1 && { borderBottomWidth: 0 },
                                ]}
                              >
                                <View style={{ flex: 1 }}>
                                  <Text style={styles.linkTitle} numberOfLines={1}>
                                    {title}
                                  </Text>
                                  <Text style={styles.sub}>
                                    {`${formatDMY(v.checkInAt.slice(0, 10))} · in ${formatClockInTimezone(
                                      v.checkInAt,
                                      timezone,
                                    )}${
                                      v.checkOutAt
                                        ? ` · out ${formatClockInTimezone(v.checkOutAt, timezone)}`
                                        : ' · active'
                                    }${distTxt ? ` · ${distTxt}` : ''}`}
                                  </Text>
                                </View>
                                <TagPill label={inPin ? 'Inside pin' : 'Outside pin'} tone={inPin ? 'grn' : 'gld'} />
                              </View>
                            );
                          })
                        )}
                      </V101Card>
                    </>
                  )}
                </>
              ) : null}

              {tab === 'att' ? (
                <>
                  <SectionLabel right={`Last ${assess.attendance.daysEvaluated} days`}>Attendance history</SectionLabel>
                  {assess.attendance.status === 'restricted' ? (
                    <V101Card>
                      <Text style={styles.sub}>Attendance history is restricted for your role.</Text>
                    </V101Card>
                  ) : (
                    <V101Card style={{ paddingVertical: 4 }}>
                      {assess.attendance.history.length === 0 ? (
                        <Text style={styles.emptyTxt}>No attendance records available.</Text>
                      ) : (
                        assess.attendance.history.map((day, idx) => {
                          const disp = resolveAttendanceDisplay(emp, day, timezone);
                          const inStr = formatClockInTimezone(day.checkInAt, timezone);
                          const outStr = formatClockInTimezone(day.checkOutAt, timezone);
                          return (
                            <View
                              key={day.date}
                              style={[
                                styles.linkRow,
                                idx === assess.attendance.history.length - 1 && { borderBottomWidth: 0 },
                              ]}
                            >
                              <View style={{ flex: 1 }}>
                                <Text style={styles.linkTitle}>{formatDMY(day.date)}</Text>
                                <Text style={styles.sub}>
                                  {inStr
                                    ? `in ${inStr}${outStr ? ` · out ${outStr}` : ' · on duty'}`
                                    : disp.label}
                                </Text>
                              </View>
                              <TagPill label={disp.label} tone={disp.tone} />
                            </View>
                          );
                        })
                      )}
                    </V101Card>
                  )}

                  <SectionLabel right={`${bundle.leaveRequests.length} requests`}>Leave requests</SectionLabel>
                  <V101Card style={{ paddingVertical: 4 }}>
                    {bundle.leaveRequests.length === 0 ? (
                      <Text style={styles.emptyTxt}>No leave requests on file.</Text>
                    ) : (
                      bundle.leaveRequests.slice(0, 10).map((lr, idx) => {
                        const ltName =
                          bundle.leaveTypes.find(t => t.id === lr.leaveTypeId)?.name || 'Leave';
                        const tone: TagTone =
                          lr.status === 'Approved' || lr.status === 'Re-approved'
                            ? 'grn'
                            : lr.status === 'Rejected'
                            ? 'ter'
                            : lr.status === 'Appealed'
                            ? 'blue'
                            : 'gld';
                        return (
                          <View
                            key={lr.id}
                            style={[
                              styles.linkRow,
                              idx === Math.min(9, bundle.leaveRequests.length - 1) && { borderBottomWidth: 0 },
                            ]}
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={styles.linkTitle}>{`${ltName} · ${lr.days}d`}</Text>
                              <Text style={styles.sub}>
                                {`${formatDMY(lr.fromDate)} → ${formatDMY(lr.toDate)}`}
                              </Text>
                            </View>
                            <TagPill label={lr.status} tone={tone} />
                          </View>
                        );
                      })
                    )}
                  </V101Card>
                </>
              ) : null}
            </View>
          </>
        ) : null}
      </ScrollView>

      {/* Edit employee details sheet */}
      <Modal visible={editOpen} transparent animationType="slide" onRequestClose={() => setEditOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>{`Edit ${displayName}`}</Text>
            <Text style={styles.sub}>Update phone number or base city/location.</Text>

            <Text style={styles.inputLbl}>Phone</Text>
            <TextInput
              style={styles.input}
              value={editPhone}
              onChangeText={setEditPhone}
              placeholder="+91 90000 10000"
              keyboardType="phone-pad"
            />

            <Text style={styles.inputLbl}>Base location</Text>
            <TextInput
              style={styles.input}
              value={editBaseLocation}
              onChangeText={setEditBaseLocation}
              placeholder="e.g. Hyderabad, Telangana"
            />

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
              <View style={{ flex: 1 }}>
                <PrimaryButton label="Cancel" variant="outline" onPress={() => setEditOpen(false)} />
              </View>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label={editMutation.isPending ? 'Saving…' : 'Save'}
                  disabled={editMutation.isPending}
                  onPress={() => editMutation.mutate()}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function PreviewProfileScreen() {
  const params = useLocalSearchParams<{ name?: string }>();
  const user = useAuthStore(s => s.user);
  const signOut = useAuthStore(s => s.signOut);
  const roleKey = user?.role.key || 'MEMBER';
  const isManager = canManageTeam(roleKey);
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

  const { leads, tasks, visits, leaves, timings, absentUsers, markAbsent } = useV101Store();
  const [todayOpen, setTodayOpen] = useState(true);
  const [contactOpen, setContactOpen] = useState(true);
  const att = getTodayAtt(targetName, timings, absentUsers);
  const timing = timings[targetName] || { s: '09:30', e: '18:30', g: 15, d: [1, 1, 1, 1, 1, 1, 0] };

  const openTasks = useMemo(
    () => tasks.filter(t => t.col !== 'done' && (t.a || '').includes(targetName)),
    [tasks, targetName],
  );
  const overdueTasks = useMemo(
    () => openTasks.filter(t => !!t.due && t.due < V101_TODAY).length,
    [openTasks],
  );

  const previewAssessment = useMemo(() => {
    const ownedLeads = leads.filter(l => l.owner === targetName);
    const personTasks = tasks.filter(t => (t.a || '').includes(targetName));
    const personVisits = visits.filter(v => v.who === targetName);
    return computePersonAssessment({
      employeeIds: [targetName],
      leads: ownedLeads.map(l => ({
        id: l.id,
        companyName: l.n,
        leadTypeId: l.seg,
        sourceId: l.src || '',
        stageId: l.st,
        ownerId: targetName,
        score: l.score,
        priorityBand: l.band,
        followUpDate: l.fu || null,
        calculation: { score: l.score, lpgKgPerMonth: l.kgN || 0, monthlySavings: l.savN || 0 },
        version: 1,
      })),
      tasks: personTasks.map(t => ({
        id: t.id,
        title: t.t,
        status: t.col,
        priorityId: t.p,
        dueDate: t.due || '',
        assigneeIds: [targetName],
        version: 1,
      })),
      visits: personVisits.map((v, idx) => ({
        id: v.id || `visit-${idx}`,
        leadId: v.lead || '',
        employeeId: targetName,
        checkInAt: `${v.date || V101_TODAY}T${v.a || '10:00'}:00Z`,
        status: v.b ? 'completed' : 'active',
        insideRadius: v.mode !== 'away',
        version: 1,
      })),
      attendanceHistory: [
        {
          employeeId: targetName,
          date: V101_TODAY,
          status: att.st === 'late' ? 'late' : att.st === 'leave' ? 'leave' : att.st === 'absent' ? 'absent' : 'present',
        },
      ],
      leadOptions: {
        'lead-types': [],
        'lead-sources': [],
        'lead-stages': [
          { id: 'Won', code: 'Won', name: 'Won', closesLead: true },
          { id: 'Lost', code: 'Lost', name: 'Lost', closesLead: true },
        ],
      },
      todayDate: V101_TODAY,
    });
  }, [leads, tasks, visits, targetName, att.st]);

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
      <V101Header
        title={isMe ? 'My profile' : 'Profile'}
        showBack
        showBell
        showAvatar
        onBack={() => router.back()}
      />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <BreadcrumbBar parts={isMe ? ['More', 'My profile'] : ['people', 'Profile']} />

        <V101Card style={styles.heroCard}>
          <AvatarCircle name={person.n} size={58} color={person.c} />
          <Text style={styles.name}>{person.n}</Text>
          <Text style={styles.sub}>{`${meta.title} · ${person.r}`}</Text>
          <Text style={styles.sub}>{`${person.o} · ${meta.base}`}</Text>
          <Text style={styles.sub}>{`Reports to ${person.to || (person.r === 'Admin' ? '—' : 'Rajender Reddy')}`}</Text>
          <View style={{ marginTop: 8 }}>
            <TagPill label={att.label.toUpperCase()} tone={att.tone} />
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
          <View style={{ marginBottom: 4 }}>
            <ProfileCommButtons phone={meta.ph} email={meta.em} />
          </View>
        ) : null}

        <Pressable style={styles.foldHdrRow} onPress={() => setTodayOpen(v => !v)}>
          <Text style={styles.foldHdrTxt}>TODAY</Text>
          <Feather name={todayOpen ? 'chevron-down' : 'chevron-right'} size={15} color={Colors.textMuted} />
        </Pressable>
        {todayOpen ? (
          <V101Card>
            <KvRow label="Check-in" value={att.inT ? formatTime12(att.inT) : '—'} mono />
            <KvRow label="Check-out" value={att.outT ? formatTime12(att.outT) : att.inT ? 'on duty' : '—'} mono />
            <KvRow label="Reporting time" value={`${formatTime12(timing.s)} · ${timing.g} min grace`} />
            <KvRow label="Attendance in Dec" value={att.st === 'late' ? '92 % · 1 late' : '100 % · 0 late'} last />
          </V101Card>
        ) : null}

        <Pressable style={styles.foldHdrRow} onPress={() => router.push('/(app)/leaves')}>
          <Text style={styles.foldHdrTxt}>LEAVE LEFT</Text>
          <Text style={styles.foldActionTxt}>Leaves ›</Text>
        </Pressable>
        <View style={styles.balRow}>
          {leaveBalances.map(b => (
            <Pressable
              key={b.key}
              style={styles.balTile}
              onPress={() => router.push('/(app)/leaves')}
            >
              <Text style={styles.balNum}>{b.left}</Text>
              <Text style={styles.balLab}>{b.key}</Text>
            </Pressable>
          ))}
        </View>

        <Pressable style={styles.foldHdrRow} onPress={() => setContactOpen(v => !v)}>
          <Text style={styles.foldHdrTxt}>CONTACT</Text>
          <Feather name={contactOpen ? 'chevron-down' : 'chevron-right'} size={15} color={Colors.textMuted} />
        </Pressable>
        {contactOpen ? (
          <V101Card>
            <KvRow label="Mobile" value={meta.ph} mono />
            <KvRow label="Email" value={meta.em} />
            <KvRow label="Joined" value={formatDMY(meta.join)} last />
          </V101Card>
        ) : null}

        <Pressable style={styles.shortcutCard} onPress={() => router.push('/(app)/tasks')}>
          <Feather name="check-square" size={16} color={Colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.linkTitle}>{`${isMe ? 'My open tasks' : 'Open tasks'} · ${openTasks.length}`}</Text>
            <Text style={styles.sub}>{`${overdueTasks} overdue`}</Text>
          </View>
          <Feather name="chevron-right" size={16} color={Colors.textLight} />
        </Pressable>

        {isMe ? (
          <>
            <Pressable style={styles.shortcutCard} onPress={() => router.push('/(app)/timings')}>
              <Feather name="clock" size={16} color={Colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.linkTitle}>My reporting time</Text>
                <Text style={styles.sub}>{`${formatTime12(timing.s)} – ${formatTime12(timing.e)}`}</Text>
              </View>
              <Feather name="chevron-right" size={16} color={Colors.textLight} />
            </Pressable>

            <Pressable
              style={styles.shortcutCard}
              onPress={() => router.push({ pathname: '/(app)/leaves', params: { apply: '1' } })}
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

        <SectionLabel>Grid Score & LQI assessment</SectionLabel>
        <GridScoreAndLqiCard assessment={previewAssessment} />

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
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  scrollContent: { padding: 14, paddingBottom: 36 },
  centerBox: { paddingVertical: 28, alignItems: 'center', gap: 10 },
  heroCard: { alignItems: 'center', paddingVertical: 18 },
  heroTags: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  name: { fontFamily: FontFamily.bold, fontSize: 18, color: Colors.text, marginTop: 8 },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  commRow: {
    flexDirection: 'row',
    gap: 8,
    marginVertical: 8,
  },
  commBtn: {
    flex: 1,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D9E2DC',
    borderRadius: 14,
  },
  commBtnDisabled: {
    opacity: 0.48,
  },
  commBtnTxt: {
    fontFamily: FontFamily.semibold,
    fontSize: 12,
    color: Colors.primaryDark,
  },
  commBtnTxtDisabled: {
    color: Colors.textLight,
  },
  foldHdrRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    marginBottom: 6,
  },
  foldHdrTxt: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    letterSpacing: 0.7,
    color: Colors.textMuted,
  },
  foldActionTxt: {
    fontFamily: FontFamily.semibold,
    fontSize: 11,
    color: Colors.primary,
  },
  shortcutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.cream,
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 12,
    marginBottom: 8,
  },
  editInlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.primary,
    backgroundColor: '#E4EEE9',
  },
  editInlineTxt: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.primary },
  assessCard: { paddingVertical: 14, marginBottom: 12 },
  assessHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  scoreBlock: { flex: 1, alignItems: 'flex-start', gap: 4 },
  assessDivider: { width: 1, alignSelf: 'stretch', backgroundColor: Colors.border },
  assessEyebrow: {
    fontFamily: FontFamily.bold,
    fontSize: 9.5,
    letterSpacing: 0.7,
    color: Colors.textMuted,
  },
  scoreBig: {
    fontFamily: FontFamily.extraBold,
    fontSize: 26,
    letterSpacing: -0.4,
    color: Colors.primaryDark,
    lineHeight: 30,
  },
  scoreOut: { fontFamily: FontFamily.medium, fontSize: 12, color: Colors.textMuted },
  reportRefStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    backgroundColor: '#EFF5F1',
  },
  reportRefText: { flex: 1, fontFamily: FontFamily.medium, fontSize: 11, color: Colors.primaryDark },
  lqiBandsRow: { flexDirection: 'row', gap: 6, marginTop: 10, flexWrap: 'wrap' },
  lqiBandChip: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 },
  lqiBandTxt: { fontFamily: FontFamily.semibold, fontSize: 10.5 },
  pillarList: { marginTop: 12, gap: 10 },
  pillarRow: { gap: 3 },
  pillarTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pillarLabel: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.text },
  pillarScore: { fontFamily: FontFamily.mono, fontSize: 11.5, color: Colors.textMuted },
  pillarTrack: {
    height: 6,
    borderRadius: 99,
    backgroundColor: Colors.cream,
    overflow: 'hidden',
  },
  pillarFill: { height: '100%', borderRadius: 99 },
  pillarSub: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted },
  matchFooter: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  matchFooterTxt: { fontFamily: FontFamily.medium, fontSize: 11, color: Colors.textMuted },
  kpiRow: { flexDirection: 'row', gap: 8 },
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
  emptyTxt: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: Colors.textMuted,
    paddingVertical: 14,
    textAlign: 'center',
  },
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
});
