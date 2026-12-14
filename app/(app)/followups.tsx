/**
 * V101 Lead Follow-ups & Reminders Screen (`app/(app)/followups.tsx`).
 * Mirrors V101 `#m-lead-followups`: overdue, today and upcoming follow-ups across
 * Industrial, Retail and TEaaS leads with quick Reminder composer and Mark Done.
 */

import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuthStore } from '../../src/auth/store';
import { canManageTeam } from '../../src/auth/roles';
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
import type { LeadSegment, V101Lead } from '../../src/v101/types';

type FuStatusFilter = 'all' | 'overdue' | 'today' | 'upcoming';
type FuSegFilter = 'all' | LeadSegment;

export default function FollowUpsScreen() {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role.key || 'MEMBER';
  const isMgr = canManageTeam(roleKey);
  const me = personForRole(roleKey);

  const { leads, tasks, updateLeadStage, addLeadReminder } = useV101Store();

  const [statusFilter, setStatusFilter] = useState<FuStatusFilter>('all');
  const [segFilter, setSegFilter] = useState<FuSegFilter>('all');
  const [remLead, setRemLead] = useState<V101Lead | null>(null);

  const openTaskByLead = useMemo(() => {
    const map: Record<string, boolean> = {};
    tasks.forEach(t => {
      if (!t.del && t.col !== 'done' && t.lead) map[t.lead] = true;
    });
    return map;
  }, [tasks]);

  const baseList = useMemo(() => {
    return leads
      .filter(l => {
        if (!l.fu || l.st === 'Won' || l.st === 'Lost') return false;
        if (!isMgr && l.owner !== me.n) return false;
        if (segFilter !== 'all' && l.seg !== segFilter) return false;
        return true;
      })
      .sort((a, b) => (a.fu || '').localeCompare(b.fu || ''));
  }, [leads, isMgr, me.n, segFilter]);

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
            updateLeadStage(l.id, l.st, me.n, `Follow-up completed`);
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
                    <Text style={styles.actionTxt}>Log & advance (+{cadenceDays(l.st)}d)</Text>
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
  chipsRow: { flexDirection: 'row', gap: 6, paddingTop: 6 },
  content: { padding: 14, paddingBottom: 40 },
  card: {
    backgroundColor: Colors.cream,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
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
  remindBtn: { borderColor: '#CFE0D6', backgroundColor: Colors.primarySoft },
  actionTxt: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.primary },
  emptyBox: { alignItems: 'center', paddingVertical: 48, gap: 6 },
  emptyTitle: { fontFamily: FontFamily.bold, fontSize: 15, color: Colors.text },
  emptySub: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted },
});
