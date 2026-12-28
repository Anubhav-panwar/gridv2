/**
 * V101 Lead Follow-ups & Reminders Screen (`app/(app)/followups.tsx`).
 * Mirrors V101 `#m-lead-followups`: overdue, today and upcoming follow-ups across
 * Industrial, Retail and TEaaS leads with quick Reminder composer and Mark Done.
 */

import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../src/auth/store';
import { canManageTeam, hasModuleAccess } from '../../src/auth/roles';
import {
  Colors,
  FontFamily,
  Radius,
  formatDM,
  formatLakhCrore,
  inr,
} from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  BreadcrumbBar,
  FilterChip,
  PrimaryButton,
  SearchBar,
  TagPill,
  toneForStage,
} from '../../src/components/v101/V101UI';
import { ReminderComposerSheet } from '../../src/components/v101/V101Sheets';
import { cadenceDays } from '../../src/v101/calcs';
import {
  V101_TODAY,
  addDaysISO,
  personForRole,
  useV101Store,
} from '../../src/v101/store';
import { usePreviewStore } from '../../src/mocks/preview-store';
import type { LeadSegment, LeadStage, V101Lead } from '../../src/v101/types';
import {
  addDaysIso,
  cadenceDaysForStage,
  createLeadFollowUp,
  getLeadReferenceLookups,
  isClosedStage,
  listAllSegmentLeads,
  segmentForLeadTypeId,
  toNumber,
  updateLeadFollowUp,
  type ServerLead,
} from '../../src/services/leads';
import { createReminder, listReminders } from '../../src/services/collaboration';
import { listAllTasks } from '../../src/services/tasks';

type FuStatusFilter = 'all' | 'overdue' | 'today' | 'upcoming';
type FuSegFilter = 'all' | LeadSegment;
type FuSortKey = 'fu' | 'overdue' | 'company' | 'stage' | 'owner';

export default function FollowUpsScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewFollowUpsScreen /> : <ServerFollowUpsScreen />;
}

type FollowUpRow = {
  id: string;
  code: string;
  seg: LeadSegment;
  name: string;
  city: string;
  state: string;
  contact: string;
  desig: string;
  stage: string;
  stageId?: string;
  followUpDate: string;
  owner: string;
  ownerId?: string | null;
  savMo: number;
  dealMo: number;
  fuelOrEquip: string;
  cadence: number;
  remCount: number;
  hasOpenTask: boolean;
  version: number;
  rawServer?: ServerLead;
  rawPreview?: V101Lead;
};

function ServerFollowUpsScreen() {
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role.key || 'MEMBER';
  const isMgr = canManageTeam(roleKey);
  const canReminders = hasModuleAccess(permissions, roleKey, 'reminders');
  const canTasks = hasModuleAccess(permissions, roleKey, 'tasks');
  const client = useQueryClient();

  const lookupsQuery = useQuery({
    queryKey: ['lead-lookups', user?.id, roleKey],
    queryFn: ({ signal }) => getLeadReferenceLookups(permissions, roleKey, signal),
    enabled: !!user?.id,
  });

  const leadsQuery = useQuery({
    queryKey: ['followups-leads', user?.id],
    queryFn: ({ signal }) => listAllSegmentLeads('', signal),
    enabled: !!user?.id,
  });

  const tasksQuery = useQuery({
    queryKey: ['followups-tasks', user?.id],
    queryFn: ({ signal }) => listAllTasks({}, signal),
    enabled: !!user?.id && canTasks,
  });

  const remQuery = useQuery({
    queryKey: ['followups-reminders', user?.id],
    queryFn: ({ signal }) => listReminders('leads', '', 1, signal),
    enabled: !!user?.id && canReminders,
  });

  const [statusFilter, setStatusFilter] = useState<FuStatusFilter>('all');
  const [segFilter, setSegFilter] = useState<FuSegFilter>('all');
  const [sortBy, setSortBy] = useState<FuSortKey>('fu');
  const [query, setQuery] = useState('');
  const [remTarget, setRemTarget] = useState<FollowUpRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const lookups = lookupsQuery.data;
  const options = lookups?.options;
  const todayIso = lookups?.todayDate || new Date().toISOString().slice(0, 10);

  const maps = useMemo(() => {
    const stateMap = new Map<string, string>();
    for (const s of lookups?.states || []) if (s.name) stateMap.set(s.id, s.name);
    const empMap = new Map<string, string>();
    for (const e of lookups?.employees || []) empMap.set(e.id, e.fullName);
    if (user?.id && user?.displayName && !empMap.has(user.id)) empMap.set(user.id, user.displayName);
    if (user?.employeeId && user?.displayName && !empMap.has(user.employeeId)) empMap.set(user.employeeId, user.displayName);
    const stageMap = new Map<string, string>();
    for (const st of options?.['lead-stages'] || []) stageMap.set(st.id, st.name || st.code || 'Open');
    const fuelMap = new Map<string, string>();
    for (const f of options?.fuels || []) if (f.name) fuelMap.set(f.id, f.name);
    const openTaskLeads = new Set<string>();
    for (const t of tasksQuery.data?.data || []) {
      if (t.status !== 'done' && t.leadId) openTaskLeads.add(t.leadId);
    }
    const remCountByLead = new Map<string, number>();
    for (const r of remQuery.data?.data || []) {
      if (r.entityType === 'leads' && r.entityId) {
        remCountByLead.set(r.entityId, (remCountByLead.get(r.entityId) || 0) + 1);
      }
    }
    return { stateMap, empMap, stageMap, fuelMap, openTaskLeads, remCountByLead };
  }, [lookups, options, user, tasksQuery.data, remQuery.data]);

  const rows = useMemo<FollowUpRow[]>(() => {
    const actorIds = new Set([user?.id, user?.employeeId].filter(Boolean) as string[]);
    return (leadsQuery.data?.data || [])
      .filter(l => {
        if (!l.followUpDate) return false;
        if (isClosedStage(options, l.stageId).closed) return false;
        if (!isMgr && l.ownerId && !actorIds.has(l.ownerId)) return false;
        return true;
      })
      .map(l => {
        const seg = segmentForLeadTypeId(options, l.leadTypeId);
        const calc = l.calculation || undefined;
        return {
          id: l.id,
          code: l.code || l.id,
          seg,
          name: l.companyName,
          city: l.city || '',
          state: (l.stateId ? maps.stateMap.get(l.stateId) : undefined) || '',
          contact: l.contactName || '',
          desig: l.designation || '',
          stage: (l.stageId ? maps.stageMap.get(l.stageId) : undefined) || 'New',
          stageId: l.stageId,
          followUpDate: l.followUpDate!,
          owner: (l.ownerId ? maps.empMap.get(l.ownerId) : undefined) || 'Unassigned',
          ownerId: l.ownerId,
          savMo: Math.round(toNumber(calc?.monthlySavings, 0)),
          dealMo: toNumber(calc?.monthlyRevenue, 0),
          fuelOrEquip: (l.fuelId ? maps.fuelMap.get(l.fuelId) : undefined) || l.otherFuel || 'Open lead',
          cadence: cadenceDaysForStage(options, l.stageId),
          remCount: maps.remCountByLead.get(l.id) || 0,
          hasOpenTask: maps.openTaskLeads.has(l.id),
          version: l.version,
          rawServer: l,
        };
      });
  }, [leadsQuery.data, options, isMgr, user, maps]);

  const baseList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(r => {
      if (segFilter !== 'all' && r.seg !== segFilter) return false;
      if (
        q &&
        !`${r.code} ${r.name} ${r.city} ${r.state} ${r.contact} ${r.fuelOrEquip} ${r.owner} ${r.stage}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [rows, segFilter, query]);

  const counts = useMemo(() => {
    const overdue = baseList.filter(l => l.followUpDate < todayIso).length;
    const today = baseList.filter(l => l.followUpDate === todayIso).length;
    const upcoming = baseList.filter(l => l.followUpDate > todayIso).length;
    return { all: baseList.length, overdue, today, upcoming };
  }, [baseList, todayIso]);

  const visible = useMemo(() => {
    const filtered =
      statusFilter === 'overdue'
        ? baseList.filter(l => l.followUpDate < todayIso)
        : statusFilter === 'today'
        ? baseList.filter(l => l.followUpDate === todayIso)
        : statusFilter === 'upcoming'
        ? baseList.filter(l => l.followUpDate > todayIso)
        : baseList;

    return [...filtered].sort((a, b) => {
      if (sortBy === 'company') return a.name.localeCompare(b.name);
      if (sortBy === 'stage') return a.stage.localeCompare(b.stage);
      if (sortBy === 'owner') return a.owner.localeCompare(b.owner);
      if (sortBy === 'overdue') {
        const ao = a.followUpDate < todayIso ? 0 : 1;
        const bo = b.followUpDate < todayIso ? 0 : 1;
        if (ao !== bo) return ao - bo;
      }
      return a.followUpDate.localeCompare(b.followUpDate);
    });
  }, [baseList, statusFilter, sortBy, todayIso]);

  const onRefresh = () => {
    void lookupsQuery.refetch();
    void leadsQuery.refetch();
    if (canTasks) void tasksQuery.refetch();
    if (canReminders) void remQuery.refetch();
  };

  const invalidateAll = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['followups-leads'] }),
      client.invalidateQueries({ queryKey: ['followups-tasks'] }),
      client.invalidateQueries({ queryKey: ['followups-reminders'] }),
      client.invalidateQueries({ queryKey: ['leads-board'] }),
      client.invalidateQueries({ queryKey: ['today'] }),
      client.invalidateQueries({ queryKey: ['tasks-board'] }),
    ]);
  };

  const handleMarkFollowUpDone = (row: FollowUpRow) => {
    const nextDate = addDaysIso(todayIso, row.cadence);
    Alert.alert(
      'Follow-up completed',
      `Log follow-up done for ${row.name} and schedule next follow-up for ${formatDM(nextDate)}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark Done',
          onPress: () => {
            void (async () => {
              setBusyId(row.id);
              try {
                const outcomeId = lookups?.visitOutcomes?.[0]?.id;
                if (outcomeId) {
                  await createLeadFollowUp(row.id, {
                    outcomeId,
                    nextStepTypeId: lookups?.nextStepTypes?.[0]?.id,
                    notes: 'Follow-up completed',
                    followUpDate: nextDate,
                  });
                } else {
                  await updateLeadFollowUp(row.id, {
                    followUpDate: nextDate,
                    notes: 'Follow-up completed',
                    version: row.version,
                  });
                }
                await invalidateAll();
              } catch (err) {
                Alert.alert('Unable to log follow-up', err instanceof Error ? err.message : 'Please try again.');
              } finally {
                setBusyId(null);
              }
            })();
          },
        },
      ],
    );
  };

  const openLead = (row: FollowUpRow) => {
    const folder = row.seg === 'retail' ? 'retail' : row.seg === 'teaas' ? 'teaas' : 'industrial';
    router.push({ pathname: `/(app)/leads/${folder}/[id]`, params: { id: row.id } } as never);
  };

  return (
    <View style={styles.screen}>
      <V101Header title="Follow-ups" showBack onBack={() => router.back()} />

      <View style={styles.top}>
        <BreadcrumbBar parts={['More', 'Follow-ups']} />
        <Text style={styles.explainer}>
          {isMgr
            ? 'Follow-ups by date. Tap the bell to remind a teammate.'
            : 'Follow-ups by date. Reminders from your manager show here.'}
        </Text>
        <View style={{ marginTop: 6, marginBottom: 2 }}>
          <SearchBar value={query} onChangeText={setQuery} placeholder="Search company, city, contact, fuel…" />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          <FilterChip label={`All (${counts.all})`} active={statusFilter === 'all'} onPress={() => setStatusFilter('all')} />
          <FilterChip label={`Overdue (${counts.overdue})`} active={statusFilter === 'overdue'} onPress={() => setStatusFilter('overdue')} />
          <FilterChip label={`Due today (${counts.today})`} active={statusFilter === 'today'} onPress={() => setStatusFilter('today')} />
          <FilterChip label={`Upcoming (${counts.upcoming})`} active={statusFilter === 'upcoming'} onPress={() => setStatusFilter('upcoming')} />
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {(
            [
              ['all', 'All segments'],
              ['ind', 'Industrial'],
              ['retail', 'Retail'],
              ['teaas', 'TEaaS'],
            ] as Array<[FuSegFilter, string]>
          ).map(([k, lbl]) => (
            <FilterChip key={k} label={lbl} active={segFilter === k} onPress={() => setSegFilter(k)} />
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {(
            [
              ['fu', 'Follow-up'],
              ['overdue', 'Overdue first'],
              ['company', 'Company'],
              ['stage', 'Stage'],
              ['owner', 'Owner'],
            ] as Array<[FuSortKey, string]>
          ).map(([k, lbl]) => (
            <FilterChip key={k} label={lbl} active={sortBy === k} onPress={() => setSortBy(k)} />
          ))}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={leadsQuery.isRefetching} onRefresh={onRefresh} tintColor={Colors.primary} />}
      >
        {leadsQuery.isPending && !leadsQuery.data ? (
          <View style={styles.emptyBox}>
            <ActivityIndicator color={Colors.primary} />
            <Text style={styles.emptySub}>Loading follow-ups…</Text>
          </View>
        ) : leadsQuery.isError ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>Unable to load follow-ups</Text>
            <Text style={styles.emptySub}>
              {leadsQuery.error instanceof Error ? leadsQuery.error.message : 'Please try again.'}
            </Text>
            <View style={{ marginTop: 10 }}>
              <PrimaryButton label="Try again" small onPress={onRefresh} />
            </View>
          </View>
        ) : visible.length === 0 ? (
          <View style={styles.emptyBox}>
            <Feather name="check-circle" size={26} color={Colors.primary} />
            <Text style={styles.emptyTitle}>All caught up</Text>
            <Text style={styles.emptySub}>No follow-ups match the selected filter.</Text>
          </View>
        ) : (
          visible.map(l => {
            const overdue = l.followUpDate < todayIso;
            const todayDue = l.followUpDate === todayIso;
            const dueText = overdue
              ? `overdue · ${l.hasOpenTask ? 'task open' : 'no task'} · ${formatDM(l.followUpDate)}`
              : todayDue
              ? `today · ${formatDM(l.followUpDate)}`
              : `due ${formatDM(l.followUpDate)}`;

            return (
              <Pressable
                key={l.id}
                style={({ pressed }) => [styles.card, pressed && { borderColor: Colors.primary }]}
                onPress={() => openLead(l)}
              >
                <View style={styles.rowBetween}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                    <TagPill label={l.code} tone="gry" />
                    <TagPill label={l.stage} tone={toneForStage(l.stage as LeadStage)} />
                  </View>
                  <Text
                    style={[
                      styles.dueTxt,
                      overdue && styles.dueOverdue,
                      todayDue && styles.dueToday,
                    ]}
                  >
                    {dueText}
                  </Text>
                </View>

                <Text style={styles.company} numberOfLines={1}>{l.name}</Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {[
                    [l.city, l.state].filter(Boolean).join(', '),
                    `${l.contact}${l.desig ? ` (${l.desig})` : ''}`.trim(),
                  ]
                    .filter(Boolean)
                    .join(' · ') || '—'}
                </Text>

                <View style={[styles.rowBetween, { marginTop: 6 }]}>
                  <Text style={styles.meta}>
                    {l.savMo > 0
                      ? `Saving ₹${inr(l.savMo)}/mo`
                      : l.dealMo > 0
                      ? `Deal ${formatLakhCrore(l.dealMo)}/mo`
                      : l.fuelOrEquip}
                  </Text>
                  <Text style={styles.meta}>{l.owner}</Text>
                </View>

                <View style={styles.actionsRow}>
                  <Pressable
                    style={styles.actionBtn}
                    disabled={busyId === l.id}
                    onPress={() => handleMarkFollowUpDone(l)}
                  >
                    <Feather name="check" size={13} color={Colors.primary} />
                    <Text style={styles.actionTxt}>
                      {busyId === l.id ? 'Saving…' : `Log & advance (+${l.cadence}d)`}
                    </Text>
                  </Pressable>
                  {isMgr && canReminders ? (
                    <Pressable
                      style={[styles.actionBtn, styles.remindBtn]}
                      onPress={() => setRemTarget(l)}
                    >
                      <Feather name="bell" size={13} color={Colors.primary} />
                      <Text style={styles.actionTxt}>
                        {l.remCount > 0 ? `Remind (${l.remCount})` : 'Remind'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      <ReminderComposerSheet
        visible={!!remTarget}
        subjectLabel={remTarget ? `${remTarget.code} · ${remTarget.name}` : ''}
        people={(lookups?.employees || []).slice(0, 8).map(e => e.fullName)}
        defaultTo={remTarget && remTarget.owner !== 'Unassigned' ? [remTarget.owner] : []}
        defaultMsg={
          remTarget
            ? `Hi ${remTarget.owner.split(' ')[0]}, the ${remTarget.name} follow-up was due ${formatDM(remTarget.followUpDate)}. Please call ${remTarget.contact || 'the plant'} and log the outcome in Grid.`
            : ''
        }
        onSend={rem => {
          if (!remTarget) return;
          void (async () => {
            try {
              const recipientIds = rem.to
                .map(name => lookups?.employees.find(e => e.fullName === name)?.id)
                .filter((x): x is string => !!x);
              if (!recipientIds.length && remTarget.ownerId) recipientIds.push(remTarget.ownerId);
              if (!recipientIds.length && user?.employeeId) recipientIds.push(user.employeeId);
              const scheduleType = rem.when === 'sched' ? 'once' : rem.when === 'daily' ? 'daily' : 'now';
              await createReminder({
                entityType: 'leads',
                entityId: remTarget.id,
                recipientIds,
                channels: rem.ch,
                message: rem.msg,
                scheduleType,
                scheduledAt: scheduleType === 'once' ? `${addDaysIso(todayIso, 1)}T10:00:00+05:30` : undefined,
                repeatTime: scheduleType === 'daily' ? '10:00' : undefined,
                repeatUntil: scheduleType === 'daily' ? addDaysIso(todayIso, 30) : undefined,
              });
              await invalidateAll();
              Alert.alert('Reminder sent', `Reminder queued via ${rem.ch.join(', ')} to ${rem.to.join(', ')}.`);
            } catch (err) {
              Alert.alert('Unable to send reminder', err instanceof Error ? err.message : 'Please try again.');
            } finally {
              setRemTarget(null);
            }
          })();
        }}
        onClose={() => setRemTarget(null)}
      />
    </View>
  );
}

function PreviewFollowUpsScreen() {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role.key || 'MEMBER';
  const isMgr = canManageTeam(roleKey);
  const me = personForRole(roleKey);

  const { leads, tasks, updateLeadStage, addLeadReminder } = useV101Store();

  const [statusFilter, setStatusFilter] = useState<FuStatusFilter>('all');
  const [segFilter, setSegFilter] = useState<FuSegFilter>('all');
  const [query, setQuery] = useState('');
  const [remLead, setRemLead] = useState<V101Lead | null>(null);

  const openTaskByLead = useMemo(() => {
    const map: Record<string, boolean> = {};
    tasks.forEach(t => {
      if (!t.del && t.col !== 'done' && t.lead) map[t.lead] = true;
    });
    return map;
  }, [tasks]);

  const baseList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return leads
      .filter(l => {
        if (!l.fu || l.st === 'Won' || l.st === 'Lost') return false;
        if (!isMgr && l.owner !== me.n) return false;
        if (segFilter !== 'all' && l.seg !== segFilter) return false;
        if (
          q &&
          !`${l.id} ${l.n} ${l.city} ${l.state} ${l.contact} ${l.fuel} ${l.equip} ${l.owner}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (a.fu || '').localeCompare(b.fu || ''));
  }, [leads, isMgr, me.n, segFilter, query]);

  const counts = useMemo(() => {
    const overdue = baseList.filter(l => (l.fu || '') < V101_TODAY).length;
    const today = baseList.filter(l => l.fu === V101_TODAY).length;
    const upcoming = baseList.filter(l => (l.fu || '') > V101_TODAY).length;
    return { all: baseList.length, overdue, today, upcoming };
  }, [baseList]);

  const visible = useMemo(() => {
    if (statusFilter === 'overdue') return baseList.filter(l => (l.fu || '') < V101_TODAY);
    if (statusFilter === 'today') return baseList.filter(l => l.fu === V101_TODAY);
    if (statusFilter === 'upcoming') return baseList.filter(l => (l.fu || '') > V101_TODAY);
    return baseList;
  }, [baseList, statusFilter]);

  const openLead = (l: V101Lead) => {
    const seg = l.seg === 'retail' ? 'retail' : l.seg === 'teaas' ? 'teaas' : 'industrial';
    router.push({ pathname: `/(app)/leads/${seg}/[id]`, params: { id: l.id } } as never);
  };

  const handleMarkFollowUpDone = (l: V101Lead) => {
    const nextDate = addDaysISO(V101_TODAY, cadenceDays(l.st));
    Alert.alert(
      'Follow-up completed',
      `Log follow-up done for ${l.n} and schedule next follow-up for ${formatDM(nextDate)}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark Done',
          onPress: () => {
            updateLeadStage(l.id, l.st, me.n, 'Follow-up completed');
          },
        },
      ],
    );
  };

  return (
    <View style={styles.screen}>
      <V101Header title="Follow-ups" showBack onBack={() => router.back()} />

      <View style={styles.top}>
        <BreadcrumbBar parts={['More', 'Follow-ups']} />
        <Text style={styles.explainer}>
          {isMgr
            ? 'Follow-ups by date. Tap the bell to remind a teammate.'
            : 'Follow-ups by date. Reminders from your manager show here.'}
        </Text>
        <View style={{ marginTop: 6, marginBottom: 2 }}>
          <SearchBar value={query} onChangeText={setQuery} placeholder="Search company, city, contact, fuel…" />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          <FilterChip label={`All (${counts.all})`} active={statusFilter === 'all'} onPress={() => setStatusFilter('all')} />
          <FilterChip label={`Overdue (${counts.overdue})`} active={statusFilter === 'overdue'} onPress={() => setStatusFilter('overdue')} />
          <FilterChip label={`Due today (${counts.today})`} active={statusFilter === 'today'} onPress={() => setStatusFilter('today')} />
          <FilterChip label={`Upcoming (${counts.upcoming})`} active={statusFilter === 'upcoming'} onPress={() => setStatusFilter('upcoming')} />
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {(
            [
              ['all', 'All segments'],
              ['ind', 'Industrial'],
              ['retail', 'Retail'],
              ['teaas', 'TEaaS'],
            ] as Array<[FuSegFilter, string]>
          ).map(([k, lbl]) => (
            <FilterChip key={k} label={lbl} active={segFilter === k} onPress={() => setSegFilter(k)} />
          ))}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {visible.length === 0 ? (
          <View style={styles.emptyBox}>
            <Feather name="check-circle" size={26} color={Colors.primary} />
            <Text style={styles.emptyTitle}>All caught up</Text>
            <Text style={styles.emptySub}>No follow-ups match the selected filter.</Text>
          </View>
        ) : (
          visible.map(l => {
            const overdue = (l.fu || '') < V101_TODAY;
            const todayDue = l.fu === V101_TODAY;
            const hasOpenTask = openTaskByLead[l.n] || openTaskByLead[l.id];
            const remCount = (l.rm || []).length;
            const dueText = overdue
              ? `overdue · ${hasOpenTask ? 'task open' : 'no task'} · ${formatDM(l.fu || '')}`
              : todayDue
              ? `today · ${formatDM(l.fu || '')}`
              : `due ${formatDM(l.fu || '')}`;

            return (
              <Pressable
                key={l.id}
                style={({ pressed }) => [styles.card, pressed && { borderColor: Colors.primary }]}
                onPress={() => openLead(l)}
              >
                <View style={styles.rowBetween}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                    <TagPill label={l.id} tone="gry" />
                    <TagPill label={l.st} tone={toneForStage(l.st)} />
                  </View>
                  <Text
                    style={[
                      styles.dueTxt,
                      overdue && styles.dueOverdue,
                      todayDue && styles.dueToday,
                    ]}
                  >
                    {dueText}
                  </Text>
                </View>

                <Text style={styles.company} numberOfLines={1}>{l.n}</Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {`${l.city}, ${l.state} · ${l.contact}${l.desig ? ` (${l.desig})` : ''}`}
                </Text>

                <View style={[styles.rowBetween, { marginTop: 6 }]}>
                  <Text style={styles.meta}>
                    {l.savN > 0
                      ? `Saving ₹${inr(l.savN)}/mo`
                      : l.dealMo
                      ? `Deal ${formatLakhCrore(l.dealMo)}/mo`
                      : l.fuel || l.equip || 'Open lead'}
                  </Text>
                  <Text style={styles.meta}>{l.owner || 'Unassigned'}</Text>
                </View>

                <View style={styles.actionsRow}>
                  <Pressable style={styles.actionBtn} onPress={() => handleMarkFollowUpDone(l)}>
                    <Feather name="check" size={13} color={Colors.primary} />
                    <Text style={styles.actionTxt}>Log &amp; advance (+{cadenceDays(l.st)}d)</Text>
                  </Pressable>
                  {isMgr ? (
                    <Pressable
                      style={[styles.actionBtn, styles.remindBtn]}
                      onPress={() => setRemLead(l)}
                    >
                      <Feather name="bell" size={13} color={Colors.primary} />
                      <Text style={styles.actionTxt}>
                        {remCount > 0 ? `Remind (${remCount})` : 'Remind'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      <ReminderComposerSheet
        visible={!!remLead}
        subjectLabel={remLead ? `${remLead.id} · ${remLead.n}` : ''}
        defaultTo={remLead?.owner ? [remLead.owner] : ['Sneha Verma']}
        defaultMsg={
          remLead
            ? `Hi ${(remLead.owner || 'team').split(' ')[0]}, the ${remLead.n} follow-up was due ${formatDM(remLead.fu || V101_TODAY)}. Please call ${remLead.contact || 'the plant'} and log the outcome in Grid.`
            : ''
        }
        onSend={rem => {
          if (remLead) {
            addLeadReminder(remLead.id, rem);
            Alert.alert('Reminder sent', `Reminder queued via ${rem.ch.join(', ')} to ${rem.to.join(', ')}.`);
          }
          setRemLead(null);
        }}
        onClose={() => setRemLead(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  top: { paddingHorizontal: 14, paddingBottom: 8, backgroundColor: '#FFFFFF' },
  explainer: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, lineHeight: 16 },
  chipsRow: { flexDirection: 'row', gap: 6, paddingTop: 6 },
  content: { padding: 14, paddingBottom: 40 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.borderWarm,
    padding: 13,
    marginBottom: 10,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  company: { fontFamily: FontFamily.bold, fontSize: 14, color: Colors.text, marginTop: 6 },
  meta: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  dueTxt: { fontFamily: FontFamily.medium, fontSize: 11, color: Colors.textMuted },
  dueOverdue: { color: Colors.red, fontFamily: FontFamily.bold },
  dueToday: { color: Colors.amber, fontFamily: FontFamily.bold },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#FFFFFF',
  },
  remindBtn: { borderColor: Colors.border, backgroundColor: Colors.primarySoft },
  actionTxt: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.primary },
  emptyBox: { alignItems: 'center', paddingVertical: 48, gap: 6 },
  emptyTitle: { fontFamily: FontFamily.bold, fontSize: 15, color: Colors.text },
  emptySub: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted },
});
