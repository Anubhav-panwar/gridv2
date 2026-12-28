/**
 * V101 People Directory, Today Attendance & Org Chart (`app/(app)/people.tsx`).
 * Uses live backend APIs (`/employees`, `/attendance`, `/organisation/chart`, `/roles`, `/offices`, `/reporting-timings`)
 * while preserving `PreviewPeopleScreen` for `__DEV__` preview mode and keeping `PX_META` / `getTodayAtt` exports.
 */

import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../src/auth/store';
import { canManageTeam } from '../../src/auth/roles';
import { Colors, FontFamily, formatTime12 } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  AvatarCircle,
  KpiTile,
  PrimaryButton,
  SearchBar,
  SegmentedTabs,
  TagPill,
  V101Card,
  type TagTone,
} from '../../src/components/v101/V101UI';
import { usePreviewStore } from '../../src/mocks/preview-store';
import {
  V101_PEOPLE,
  personForRole,
  useV101Store,
} from '../../src/v101/store';
import {
  fetchPeopleDirectoryBundle,
  filterDirectoryEntries,
  formatClockInTimezone,
  type DirectoryEmployeeEntry,
  type PeopleAttFilter,
  type PeopleSortKey,
} from '../../src/services/directory';

type PeopleTab = 'dir' | 'att';
type AttFilter = PeopleAttFilter;

const SORT_OPTIONS: Array<{ key: PeopleSortKey; label: string }> = [
  { key: 'name', label: 'Name' },
  { key: 'status', label: 'Status' },
  { key: 'checkin', label: 'Check-in' },
  { key: 'office', label: 'Office' },
];

function SortStrip({
  sortBy,
  sortDir,
  onSelect,
}: {
  sortBy: PeopleSortKey;
  sortDir: 'asc' | 'desc';
  onSelect: (key: PeopleSortKey) => void;
}) {
  return (
    <View style={styles.sortBar}>
      <Text style={styles.sortLabel}>Sort</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sortChips}>
        {SORT_OPTIONS.map(opt => {
          const active = sortBy === opt.key;
          return (
            <Pressable
              key={opt.key}
              style={[styles.sortChip, active && styles.sortChipActive]}
              onPress={() => onSelect(opt.key)}
            >
              <Text style={[styles.sortChipTxt, active && styles.sortChipTxtActive]}>
                {opt.label}
                {active && sortDir === 'desc' ? ' ↓' : ''}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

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
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewPeopleScreen /> : <ServerPeopleScreen />;
}

function ServerPeopleScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const user = useAuthStore(s => s.user);
  const isManager = canManageTeam(user?.role?.key || 'MEMBER');
  const initialTab: PeopleTab =
    params.tab === 'att'
      ? 'att'
      : params.tab === 'dir'
      ? 'dir'
      : isManager
      ? 'att'
      : 'dir';

  const [tab, setTab] = useState<PeopleTab>(initialTab);
  const [attFilter, setAttFilter] = useState<AttFilter>('');
  const [sortBy, setSortBy] = useState<PeopleSortKey>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [query, setQuery] = useState('');

  const directoryQuery = useQuery({
    queryKey: ['people-directory', user?.id],
    queryFn: ({ signal }) => fetchPeopleDirectoryBundle(signal),
    enabled: !!user?.id,
  });

  const bundle = directoryQuery.data;
  const entries = bundle?.entries ?? [];
  const kpis = bundle?.kpis ?? { checkedIn: 0, late: 0, leave: 0, absent: 0, total: 0 };
  const timezone = bundle?.timezone || 'Asia/Kolkata';

  const filtered = useMemo(
    () =>
      filterDirectoryEntries(entries, {
        tab,
        query: tab === 'dir' ? query : '',
        attFilter,
        sortBy,
        sortDir,
      }),
    [entries, tab, query, attFilter, sortBy, sortDir],
  );

  const handleSortPress = (key: PeopleSortKey) => {
    if (sortBy === key) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir('asc');
    }
  };

  const openProfile = (entry: DirectoryEmployeeEntry) => {
    router.push({
      pathname: '/(app)/profile',
      params: { id: entry.id, name: entry.fullName },
    });
  };

  const renderPersonSubtitle = (entry: DirectoryEmployeeEntry) => {
    if (tab === 'att') {
      const inClock = formatClockInTimezone(entry.attendance.checkInAt, timezone);
      const outClock = formatClockInTimezone(entry.attendance.checkOutAt, timezone);
      if (inClock) {
        return `in ${inClock}${outClock ? ` · out ${outClock}` : ' · on duty'} · ${entry.whereText}`;
      }
      return 'no check-in';
    }
    return [entry.designation, entry.whereText].filter(Boolean).join(' · ');
  };

  return (
    <View style={styles.screen}>
      <V101Header title="People" showBack showBell showAvatar onBack={() => router.back()} />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={directoryQuery.isRefetching}
            onRefresh={() => void directoryQuery.refetch()}
          />
        }
      >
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

        {directoryQuery.isPending ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={Colors.primary} size="small" />
            <Text style={styles.loadingText}>Loading team directory & attendance…</Text>
          </View>
        ) : directoryQuery.isError ? (
          <V101Card style={{ marginTop: 12 }}>
            <Text style={styles.name}>Unable to load directory</Text>
            <Text style={[styles.sub, { marginTop: 4, marginBottom: 10 }]}>
              {directoryQuery.error instanceof Error
                ? directoryQuery.error.message
                : 'Check your connection or permissions and try again.'}
            </Text>
            <PrimaryButton
              small
              label="Retry"
              icon="refresh-cw"
              onPress={() => void directoryQuery.refetch()}
            />
          </V101Card>
        ) : (
          <>
            {tab === 'att' ? (
              <View style={{ marginTop: 10 }}>
                <View style={styles.kpiGrid}>
                  <KpiTile
                    label="Checked in"
                    value={kpis.checkedIn}
                    sub={attFilter === 'in' ? 'tap to show all' : 'tap to filter'}
                    tone="green"
                    active={attFilter === 'in'}
                    onPress={() => setAttFilter(f => (f === 'in' ? '' : 'in'))}
                  />
                  <KpiTile
                    label="Late"
                    value={kpis.late}
                    sub={attFilter === 'late' ? 'tap to show all' : 'tap to filter'}
                    tone="amber"
                    active={attFilter === 'late'}
                    onPress={() => setAttFilter(f => (f === 'late' ? '' : 'late'))}
                  />
                </View>
                <View style={[styles.kpiGrid, { marginTop: 8 }]}>
                  <KpiTile
                    label="On leave"
                    value={kpis.leave}
                    sub={attFilter === 'leave' ? 'tap to show all' : 'tap to filter'}
                    tone="blue"
                    active={attFilter === 'leave'}
                    onPress={() => setAttFilter(f => (f === 'leave' ? '' : 'leave'))}
                  />
                  <KpiTile
                    label="Not in"
                    value={kpis.absent}
                    sub={attFilter === 'absent' ? 'tap to show all' : 'tap to filter'}
                    tone="red"
                    active={attFilter === 'absent'}
                    onPress={() => setAttFilter(f => (f === 'absent' ? '' : 'absent'))}
                  />
                </View>
              </View>
            ) : (
              <View style={{ marginTop: 10 }}>
                <SearchBar
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Name, title or city"
                />
              </View>
            )}

            <SortStrip sortBy={sortBy} sortDir={sortDir} onSelect={handleSortPress} />

            {filtered.length === 0 ? (
              <V101Card style={{ marginTop: 4 }}>
                <Text style={styles.emptyText}>
                  {tab === 'att' ? 'Nobody matches this attendance filter.' : 'Nobody matches your search.'}
                </Text>
              </V101Card>
            ) : (
              filtered.map(entry => (
                <Pressable
                  key={entry.id}
                  style={styles.personCard}
                  onPress={() => openProfile(entry)}
                >
                  <AvatarCircle name={entry.fullName} size={32} color={entry.avatarColor} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{entry.fullName}</Text>
                    <Text style={styles.sub} numberOfLines={2}>
                      {renderPersonSubtitle(entry)}
                    </Text>
                  </View>
                  <TagPill label={entry.attendance.label.toUpperCase()} tone={entry.attendance.tone} />
                </Pressable>
              ))
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function PreviewPeopleScreen() {
  const user = useAuthStore(s => s.user);
  const isManager = canManageTeam(user?.role?.key || 'MEMBER');
  const me = personForRole(user?.role.key);
  const { timings, absentUsers } = useV101Store();

  const [tab, setTab] = useState<PeopleTab>(isManager ? 'att' : 'dir');
  const [attFilter, setAttFilter] = useState<AttFilter>('');
  const [sortBy, setSortBy] = useState<PeopleSortKey>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [query, setQuery] = useState('');

  const handleSortPress = (key: PeopleSortKey) => {
    if (sortBy === key) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir('asc');
    }
  };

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
    const mult = sortDir === 'desc' ? -1 : 1;
    const statusOrder: Record<string, number> = { present: 0, late: 1, leave: 2, absent: 3 };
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
    }).sort((a, b) => {
      const attA = getTodayAtt(a.n, timings, absentUsers);
      const attB = getTodayAtt(b.n, timings, absentUsers);
      if (sortBy === 'status') {
        const diff = (statusOrder[attA.st] ?? 9) - (statusOrder[attB.st] ?? 9);
        if (diff !== 0) return diff * mult;
      } else if (sortBy === 'checkin') {
        if (!attA.inT && !attB.inT) return a.n.localeCompare(b.n);
        if (!attA.inT) return 1;
        if (!attB.inT) return -1;
        const diff = toMin(attA.inT) - toMin(attB.inT);
        if (diff !== 0) return diff * mult;
      } else if (sortBy === 'office') {
        const diff = a.o.localeCompare(b.o);
        if (diff !== 0) return diff * mult;
      }
      return a.n.localeCompare(b.n) * (sortBy === 'name' ? mult : 1);
    });
  }, [tab, attFilter, query, timings, absentUsers, isManager, me.n, sortBy, sortDir]);

  return (
    <View style={styles.screen}>
      <V101Header title="People" showBack showBell showAvatar onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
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

        <SortStrip sortBy={sortBy} sortDir={sortDir} onSelect={handleSortPress} />

        {rows.length === 0 ? (
          <V101Card style={{ marginTop: 4 }}>
            <Text style={styles.emptyText}>Nobody matches</Text>
          </V101Card>
        ) : (
          rows.map(p => {
            const a = getTodayAtt(p.n, timings, absentUsers);
            const meta = PX_META[p.n];
            const whereTxt = /Field|Site/.test(meta?.title || p.t)
              ? `Field · ${(meta?.base || p.o).split(',')[0]}`
              : p.o;
            return (
              <Pressable
                key={p.n}
                style={styles.personCard}
                onPress={() => router.push({ pathname: '/(app)/profile', params: { name: p.n } })}
              >
                <AvatarCircle name={p.n} size={32} color={p.c} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{p.n}</Text>
                  <Text style={styles.sub} numberOfLines={2}>
                    {tab === 'att'
                      ? a.inT
                        ? `in ${formatTime12(a.inT)}${a.outT ? ` · out ${formatTime12(a.outT)}` : ' · on duty'} · ${whereTxt}`
                        : 'no check-in'
                      : `${meta?.title || p.t} · ${whereTxt}`}
                  </Text>
                </View>
                <TagPill label={a.label.toUpperCase()} tone={a.tone} />
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  scrollContent: { padding: 14, paddingBottom: 36 },
  centerBox: { paddingVertical: 32, alignItems: 'center', gap: 10 },
  loadingText: { fontFamily: FontFamily.regular, fontSize: 12.5, color: Colors.textMuted },
  kpiGrid: { flexDirection: 'row', gap: 8 },
  sortBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    marginBottom: 10,
  },
  sortLabel: {
    fontFamily: FontFamily.semibold,
    fontSize: 11,
    color: '#8A8270',
    letterSpacing: 0.2,
  },
  sortChips: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sortChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DED6C4',
  },
  sortChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  sortChipTxt: {
    fontFamily: FontFamily.medium,
    fontSize: 11.5,
    color: '#3B3A36',
  },
  sortChipTxtActive: {
    fontFamily: FontFamily.semibold,
    color: '#FFFFFF',
  },
  personCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.borderWarm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  name: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  sub: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted, marginTop: 1 },
  emptyText: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, paddingVertical: 16, textAlign: 'center' },
});
