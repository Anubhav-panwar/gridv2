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
import { Colors, FontFamily, Radius, formatTime12 } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  AvatarCircle,
  BreadcrumbBar,
  FilterChip,
  KpiTile,
  PrimaryButton,
  SearchBar,
  SectionLabel,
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
  type PeopleRoleFilter,
} from '../../src/services/directory';

type PeopleTab = 'dir' | 'att' | 'org';
type PreviewTab = 'dir' | 'att';
type AttFilter = PeopleAttFilter;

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
  const initialTab: PeopleTab =
    params.tab === 'att' || params.tab === 'org' ? params.tab : 'dir';

  const [tab, setTab] = useState<PeopleTab>(initialTab);
  const [attFilter, setAttFilter] = useState<AttFilter>('');
  const [roleFilter, setRoleFilter] = useState<PeopleRoleFilter>('All');
  const [officeFilter, setOfficeFilter] = useState<string>('All');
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
        roleFilter: tab === 'dir' ? roleFilter : 'All',
        officeId: tab === 'dir' ? officeFilter : 'All',
        attFilter,
      }),
    [entries, tab, query, roleFilter, officeFilter, attFilter],
  );

  // Build Reporting Hierarchy sections for Org Chart tab
  const orgGroups = useMemo(() => {
    const byId = new Map(entries.map(e => [e.id, e]));
    const childrenByMgr = new Map<string, DirectoryEmployeeEntry[]>();
    const roots: DirectoryEmployeeEntry[] = [];
    for (const e of entries) {
      if (e.managerId && byId.has(e.managerId) && e.managerId !== e.id) {
        const list = childrenByMgr.get(e.managerId) || [];
        list.push(e);
        childrenByMgr.set(e.managerId, list);
      } else {
        roots.push(e);
      }
    }
    return { roots, childrenByMgr };
  }, [entries]);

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
      return `no check-in · ${entry.whereText}`;
    }
    const parts = [entry.designation, entry.whereText];
    if (entry.managerName !== '—') parts.push(`↳ ${entry.managerName}`);
    return parts.filter(Boolean).join(' · ');
  };

  return (
    <View style={styles.screen}>
      <V101Header title="People" showBack onBack={() => router.back()} />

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
            { key: 'org', label: 'Org chart' },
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
        ) : tab === 'org' ? (
          <View style={{ marginTop: 10 }}>
            <SectionLabel right={`${entries.length} members`}>Reporting hierarchy</SectionLabel>
            {orgGroups.roots.length === 0 ? (
              <V101Card>
                <Text style={styles.emptyText}>No reporting hierarchy records available.</Text>
              </V101Card>
            ) : (
              orgGroups.roots.map(root => {
                const reports = orgGroups.childrenByMgr.get(root.id) || [];
                return (
                  <V101Card key={root.id} style={{ paddingVertical: 8 }}>
                    <Pressable style={styles.orgParentRow} onPress={() => openProfile(root)}>
                      <AvatarCircle name={root.fullName} size={36} color={root.avatarColor} />
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={styles.name}>{root.fullName}</Text>
                          <TagPill label={root.role.name} tone={root.role.tone} />
                        </View>
                        <Text style={styles.sub} numberOfLines={1}>
                          {`${root.designation} · ${root.whereText}`}
                        </Text>
                      </View>
                      <TagPill label={root.attendance.label} tone={root.attendance.tone} />
                    </Pressable>

                    {reports.length > 0 ? (
                      <View style={styles.orgChildrenWrap}>
                        {reports.map((child, idx) => {
                          const subReports = orgGroups.childrenByMgr.get(child.id) || [];
                          return (
                            <View key={child.id}>
                              <Pressable
                                style={[
                                  styles.orgChildRow,
                                  idx === reports.length - 1 && subReports.length === 0 && { borderBottomWidth: 0 },
                                ]}
                                onPress={() => openProfile(child)}
                              >
                                <View style={styles.orgBranchLine} />
                                <AvatarCircle name={child.fullName} size={30} color={child.avatarColor} />
                                <View style={{ flex: 1 }}>
                                  <Text style={styles.name}>{child.fullName}</Text>
                                  <Text style={styles.sub} numberOfLines={1}>
                                    {`${child.designation} · ${child.role.name}${subReports.length ? ` · ${subReports.length} reports` : ''}`}
                                  </Text>
                                </View>
                                <TagPill label={child.attendance.label} tone={child.attendance.tone} />
                                <Feather name="chevron-right" size={14} color={Colors.textLight} />
                              </Pressable>
                              {subReports.map((leaf, leafIdx) => (
                                <Pressable
                                  key={leaf.id}
                                  style={[
                                    styles.orgLeafRow,
                                    idx === reports.length - 1 && leafIdx === subReports.length - 1 && { borderBottomWidth: 0 },
                                  ]}
                                  onPress={() => openProfile(leaf)}
                                >
                                  <View style={styles.orgBranchLine} />
                                  <AvatarCircle name={leaf.fullName} size={26} color={leaf.avatarColor} />
                                  <View style={{ flex: 1 }}>
                                    <Text style={styles.name}>{leaf.fullName}</Text>
                                    <Text style={styles.sub} numberOfLines={1}>
                                      {`${leaf.designation} · ${leaf.whereText}`}
                                    </Text>
                                  </View>
                                  <TagPill label={leaf.attendance.label} tone={leaf.attendance.tone} />
                                </Pressable>
                              ))}
                            </View>
                          );
                        })}
                      </View>
                    ) : null}
                  </V101Card>
                );
              })
            )}
          </View>
        ) : (
          <>
            {tab === 'att' ? (
              <View style={{ marginTop: 10 }}>
                <SectionLabel right={bundle?.todayDate}>{`Daily status · ${kpis.total} scheduled`}</SectionLabel>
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
                  placeholder="Name, title, role, office or city"
                />
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipStrip}
                >
                  {(['All', 'Admin', 'Manager', 'Member'] as PeopleRoleFilter[]).map(r => (
                    <FilterChip
                      key={r}
                      label={r === 'All' ? 'Everyone' : `${r}s`}
                      active={roleFilter === r}
                      onPress={() => setRoleFilter(r)}
                    />
                  ))}
                  {(bundle?.offices || []).length > 1 ? (
                    <>
                      <View style={styles.chipSep} />
                      <FilterChip
                        label="All offices"
                        active={officeFilter === 'All'}
                        onPress={() => setOfficeFilter('All')}
                      />
                      {(bundle?.offices || []).map(off => (
                        <FilterChip
                          key={off.id}
                          label={off.name}
                          active={officeFilter === off.id}
                          onPress={() => setOfficeFilter(cur => (cur === off.id ? 'All' : off.id))}
                        />
                      ))}
                    </>
                  ) : null}
                </ScrollView>
              </View>
            )}

            <SectionLabel right={`${filtered.length} ${filtered.length === 1 ? 'person' : 'people'}`}>
              {tab === 'att' ? 'Attendance today' : 'Team directory'}
            </SectionLabel>

            <V101Card style={{ paddingVertical: 4 }}>
              {filtered.length === 0 ? (
                <Text style={styles.emptyText}>
                  {tab === 'att' ? 'Nobody matches this attendance filter.' : 'Nobody matches your filters.'}
                </Text>
              ) : (
                filtered.map((entry, idx) => (
                  <Pressable
                    key={entry.id}
                    style={[styles.personRow, idx === filtered.length - 1 && { borderBottomWidth: 0 }]}
                    onPress={() => openProfile(entry)}
                  >
                    <AvatarCircle name={entry.fullName} size={36} color={entry.avatarColor} />
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={styles.name}>{entry.fullName}</Text>
                        <TagPill label={entry.role.name} tone={entry.role.tone} />
                      </View>
                      <Text style={styles.sub} numberOfLines={1}>
                        {renderPersonSubtitle(entry)}
                      </Text>
                    </View>
                    <TagPill label={entry.attendance.label} tone={entry.attendance.tone} />
                    <Feather name="chevron-right" size={14} color={Colors.textLight} />
                  </Pressable>
                ))
              )}
            </V101Card>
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

  const [tab, setTab] = useState<PreviewTab>('dir');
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

        <SegmentedTabs<PreviewTab>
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
  centerBox: { paddingVertical: 32, alignItems: 'center', gap: 10 },
  loadingText: { fontFamily: FontFamily.regular, fontSize: 12.5, color: Colors.textMuted },
  kpiGrid: { flexDirection: 'row', gap: 8 },
  chipStrip: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, paddingBottom: 4 },
  chipSep: { width: 1, height: 18, backgroundColor: Colors.border, marginHorizontal: 2 },
  personRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  orgParentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  orgChildrenWrap: {
    marginTop: 6,
    marginLeft: 16,
    borderLeftWidth: 1.5,
    borderLeftColor: Colors.border,
    paddingLeft: 10,
  },
  orgChildRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  orgLeafRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 7,
    paddingLeft: 18,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  orgBranchLine: {
    width: 10,
    height: 1.5,
    backgroundColor: Colors.border,
    marginLeft: -10,
  },
  name: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  sub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 1 },
  emptyText: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, paddingVertical: 16, textAlign: 'center' },
});
