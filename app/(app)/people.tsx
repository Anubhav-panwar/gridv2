/**
 * V101 People Directory & Today Attendance (`app/(app)/people.tsx`).
 * Matches V101 `SCR.people`: Directory / Today segments, Attendance KPI filter tiles,
 * search bar, and navigation to individual Profile (`/(app)/profile`).
 */

import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuthStore } from '../../src/auth/store';
import { canManageTeam } from '../../src/auth/roles';
import { Colors, FontFamily, Radius, formatTime12 } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  AvatarCircle,
  BreadcrumbBar,
  KpiTile,
  SearchBar,
  SegmentedTabs,
  TagPill,
  V101Card,
  type TagTone,
} from '../../src/components/v101/V101UI';
import {
  V101_PEOPLE,
  personForRole,
  useV101Store,
} from '../../src/v101/store';

type PeopleTab = 'dir' | 'att';
type AttFilter = '' | 'in' | 'late' | 'leave' | 'absent';

export const PX_META: Record<string, { title: string; ph: string; em: string; join: string; base: string }> = {
  'Rajender Reddy': { title: 'Founder & Managing Director', ph: '+91 90000 10001', em: 'rajender@clearenergy.ai', join: '2021-01-04', base: 'Hyderabad, Telangana' },
  'Naveen Kumar S': { title: 'Head of Operations', ph: '+91 90000 10002', em: 'naveen@clearenergy.ai', join: '2021-06-14', base: 'Hyderabad, Telangana' },
  Dhiraj: { title: 'Sales Manager · Industrial', ph: '+91 90000 10003', em: 'dhiraj@clearenergy.ai', join: '2022-02-01', base: 'Hyderabad, Telangana' },
  Priya: { title: 'Sales Manager · Commercial', ph: '+91 90000 10004', em: 'priya@clearenergy.ai', join: '2022-07-18', base: 'Hyderabad, Telangana' },
  'Sneha Verma': { title: 'Field Sales Engineer', ph: '+91 90000 10005', em: 'sneha.verma@clearenergy.ai', join: '2023-03-06', base: 'Hyderabad, Telangana' },
  Akshay: { title: 'Field Sales Engineer', ph: '+91 90000 10006', em: 'akshay@clearenergy.ai', join: '2023-08-21', base: 'Hyderabad, Telangana' },
  'Ravi Kumar': { title: 'Field Sales Engineer', ph: '+91 90000 10007', em: 'ravi.kumar@clearenergy.ai', join: '2024-01-08', base: 'Hyderabad, Telangana' },
  Anil: { title: 'Site Engineer', ph: '+91 90000 10008', em: 'anil@clearenergy.ai', join: '2024-05-13', base: 'Sangareddy, Telangana' },
  'Swapnil Rawal': { title: 'Accounts Executive', ph: '+91 90000 10009', em: 'swapnil@clearenergy.ai', join: '2024-09-02', base: 'Hyderabad, Telangana' },
  'Ravi Teja': { title: 'Field Sales Engineer', ph: '+91 90000 10010', em: 'ravi.teja@clearenergy.ai', join: '2025-02-10', base: 'Bengaluru, Karnataka' },
  'Bijay Nayak': { title: 'Field Sales Engineer', ph: '+91 90000 10011', em: 'bijay@clearenergy.ai', join: '2025-04-07', base: 'Bhubaneswar, Odisha' },
  'Amit Patil': { title: 'Field Sales Engineer', ph: '+91 90000 10012', em: 'amit.patil@clearenergy.ai', join: '2025-06-16', base: 'Pune, Maharashtra' },
};

export const ATT_TODAY: Record<string, [string, string]> = {
  'Rajender Reddy': ['09:18', ''],
  'Naveen Kumar S': ['L', ''],
  Dhiraj: ['09:52', '19:10'],
  Priya: ['09:30', '19:30'],
  'Sneha Verma': ['09:05', '17:40'],
  Akshay: ['08:56', '18:12'],
  'Ravi Kumar': ['08:47', '17:35'],
  Anil: ['07:55', '17:05'],
  'Swapnil Rawal': ['08:52', '18:35'],
  'Ravi Teja': ['09:22', '18:40'],
  'Bijay Nayak': ['08:58', '18:05'],
  'Amit Patil': ['', ''],
};

function toMin(hm: string) {
  const [h, m] = hm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function getTodayAtt(
  name: string,
  timings: Record<string, { s: string; e: string; g: number }>,
  absentUsers: Record<string, boolean>,
): { st: 'present' | 'late' | 'leave' | 'absent'; label: string; tone: TagTone; inT: string; outT: string; lateBy: number } {
  if (absentUsers[name]) {
    return { st: 'absent', label: 'Absent (marked)', tone: 'ter', inT: '', outT: '', lateBy: 0 };
  }
  const pair = ATT_TODAY[name] || ['', ''];
  if (pair[0] === 'L') {
    return { st: 'leave', label: 'On leave', tone: 'blue', inT: '', outT: '', lateBy: 0 };
  }
  if (!pair[0]) {
    return { st: 'absent', label: 'Absent', tone: 'ter', inT: '', outT: '', lateBy: 0 };
  }
  const ut = timings[name] || { s: '09:30', e: '18:30', g: 15 };
  const lateAfter = toMin(ut.s) + ut.g;
  const inMin = toMin(pair[0]);
  const late = inMin > lateAfter;
  const lateBy = late ? inMin - toMin(ut.s) : 0;
  return {
    st: late ? 'late' : 'present',
    label: late ? `Late · ${lateBy}m` : 'Present',
    tone: late ? 'gld' : 'grn',
    inT: pair[0],
    outT: pair[1],
    lateBy,
  };
}

export default function PeopleScreen() {
  const user = useAuthStore(s => s.user);
  const isManager = canManageTeam(user?.role?.key || 'MEMBER');
  const me = personForRole(user?.role.key);
  const { timings, absentUsers } = useV101Store();

  const [tab, setTab] = useState<PeopleTab>('dir');
  const [attFilter, setAttFilter] = useState<AttFilter>('');
  const [query, setQuery] = useState('');

  const counts = useMemo(() => {
    let inn = 0;
    let late = 0;
    let leave = 0;
    let absent = 0;
    V101_PEOPLE.forEach(p => {
      const a = getTodayAtt(p.n, timings, absentUsers);
      if (a.st === 'present' || a.st === 'late') inn += 1;
      if (a.st === 'late') late += 1;
      if (a.st === 'leave') leave += 1;
      if (a.st === 'absent') absent += 1;
    });
    return { inn, late, leave, absent };
  }, [timings, absentUsers]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return V101_PEOPLE.filter(p => {
      const meta = PX_META[p.n];
      if (tab === 'att') {
        if (!isManager && p.n !== me.n) return false;
        const a = getTodayAtt(p.n, timings, absentUsers);
        if (attFilter === 'in') return a.st === 'present' || a.st === 'late';
        if (attFilter) return a.st === attFilter;
        return true;
      }
      if (!q) return true;
      return `${p.n} ${meta?.title || p.t} ${meta?.base || p.o}`.toLowerCase().includes(q);
    });
  }, [tab, attFilter, query, timings, absentUsers, isManager, me.n]);

  return (
    <View style={styles.screen}>
      <V101Header title="People" showBack onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <BreadcrumbBar parts={['More', 'People']} />

        <SegmentedTabs<PeopleTab>
          value={tab}
          onChange={v => {
            setTab(v);
            setAttFilter('');
          }}
          options={[
            { key: 'dir', label: 'Directory' },
            { key: 'att', label: 'Today' },
          ]}
        />

        {tab === 'att' ? (
          <View style={{ marginTop: 10 }}>
            <View style={styles.kpiGrid}>
              <KpiTile
                label="Checked in"
                value={counts.inn}
                sub={attFilter === 'in' ? 'tap to show all' : 'tap to filter'}
                tone="green"
                active={attFilter === 'in'}
                onPress={() => setAttFilter(f => (f === 'in' ? '' : 'in'))}
              />
              <KpiTile
                label="Late"
                value={counts.late}
                sub={attFilter === 'late' ? 'tap to show all' : 'tap to filter'}
                tone="amber"
                active={attFilter === 'late'}
                onPress={() => setAttFilter(f => (f === 'late' ? '' : 'late'))}
              />
            </View>
            <View style={[styles.kpiGrid, { marginTop: 8 }]}>
              <KpiTile
                label="On leave"
                value={counts.leave}
                sub={attFilter === 'leave' ? 'tap to show all' : 'tap to filter'}
                tone="blue"
                active={attFilter === 'leave'}
                onPress={() => setAttFilter(f => (f === 'leave' ? '' : 'leave'))}
              />
              <KpiTile
                label="Not in"
                value={counts.absent}
                sub={attFilter === 'absent' ? 'tap to show all' : 'tap to filter'}
                tone="red"
                active={attFilter === 'absent'}
                onPress={() => setAttFilter(f => (f === 'absent' ? '' : 'absent'))}
              />
            </View>
          </View>
        ) : (
          <View style={{ marginTop: 10 }}>
            <SearchBar value={query} onChangeText={setQuery} placeholder="Name, title or city" />
          </View>
        )}

        <V101Card style={{ marginTop: 8, paddingVertical: 4 }}>
          {rows.length === 0 ? (
            <Text style={styles.emptyText}>Nobody matches</Text>
          ) : (
            rows.map((p, idx) => {
              const a = getTodayAtt(p.n, timings, absentUsers);
              const meta = PX_META[p.n];
              const whereTxt = /Field|Site/.test(meta?.title || p.t)
                ? `Field · ${(meta?.base || p.o).split(',')[0]}`
                : p.o;
              return (
                <Pressable
                  key={p.n}
                  style={[styles.personRow, idx === rows.length - 1 && { borderBottomWidth: 0 }]}
                  onPress={() => router.push({ pathname: '/(app)/profile', params: { name: p.n } })}
                >
                  <AvatarCircle name={p.n} size={34} color={p.c} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{p.n}</Text>
                    <Text style={styles.sub} numberOfLines={1}>
                      {tab === 'att'
                        ? a.inT
                          ? `in ${formatTime12(a.inT)}${a.outT ? ` · out ${formatTime12(a.outT)}` : ' · on duty'} · ${whereTxt}`
                          : `no check-in · ${whereTxt}`
                        : `${meta?.title || p.t} · ${whereTxt}`}
                    </Text>
                  </View>
                  <TagPill label={a.label} tone={a.tone} />
                  <Feather name="chevron-right" size={14} color={Colors.textLight} />
                </Pressable>
              );
            })
          )}
        </V101Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 36 },
  kpiGrid: { flexDirection: 'row', gap: 8 },
  personRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  name: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 1 },
  emptyText: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, paddingVertical: 16, textAlign: 'center' },
});
