/**
 * V101 Reporting Timings (`app/(app)/timings.tsx`).
 * Mirrors V101 `SCR.timings`, `SCR.timedit`, `SCR.mytime`:
 * - Admin: Search & role filter across all 12 staff, multi-select bulk update mode,
 *   single/bulk edit modal (reporting time, end time, grace period chips, Mon-Sun day toggles,
 *   live Marked-late-after & Shift duration calculator), and audit history log.
 * - Member / Manager: "My reporting time" view with grace cutoff and personal timing history.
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
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../src/auth/store';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { isValidIsoDate, validateTimeRange } from '../../src/utils/validation';
import { Colors, FontFamily, Radius, formatDateTime, formatTime12 } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  AvatarCircle,
  BreadcrumbBar,
  FilterChip,
  FloatingFab,
  PrimaryButton,
  SearchBar,
  SectionLabel,
  TagPill,
  V101Card,
} from '../../src/components/v101/V101UI';
import { V101_PEOPLE, personForRole, useV101Store } from '../../src/v101/store';
import {
  computeLateCutoff,
  formatShiftDuration,
  listOfficesAdmin,
  listReportingTimingHistory,
  listReportingTimings,
  updateReportingTimingsBulk,
  type ServerReportingTimingRow,
} from '../../src/services/admin';
import { istTodayString } from '../../src/checkins/utils';

const WD = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const GRACE_CHOICES = [0, 5, 10, 15, 20, 30];

function toMin(hm: string) {
  const [h, m] = hm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function hmOf(m: number) {
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function durOf(m: number) {
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return `${h}h ${String(mm).padStart(2, '0')}m`;
}

// UI columns: Mon(1)..Sat(6), Sun(0)
const DAY_NUMBERS = [1, 2, 3, 4, 5, 6, 0];

export default function TimingsScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && preview) return <PreviewTimingsScreen />;
  return <ServerTimingsScreen />;
}

function ServerTimingsScreen() {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role?.key || 'MEMBER';
  const isAdmin = roleKey.toUpperCase() === 'ADMIN';
  const queryClient = useQueryClient();

  const [roleFilter, setRoleFilter] = useState<string>('All');
  const [officeFilter, setOfficeFilter] = useState<string>('All');
  const [query, setQuery] = useState('');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const [editingRows, setEditingRows] = useState<ServerReportingTimingRow[] | null>(null);
  const [editStart, setEditStart] = useState('09:30');
  const [editEnd, setEditEnd] = useState('18:30');
  const [editGrace, setEditGrace] = useState(15);
  const [editDays, setEditDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [editEff, setEditEff] = useState(istTodayString());

  const dataQuery = useQuery({
    queryKey: ['reporting-timings', user?.id, roleKey],
    queryFn: async ({ signal }) => {
      const [timingsRes, offices, history] = await Promise.all([
        listReportingTimings(
          isAdmin ? {} : user?.employeeId ? { employeeId: user.employeeId } : {},
          signal,
        ),
        listOfficesAdmin(signal).catch(() => []),
        listReportingTimingHistory(signal).catch(() => []),
      ]);
      return { ...timingsRes, offices, history };
    },
    enabled: !!user?.id,
  });

  const rows = dataQuery.data?.rows || [];
  const offices = dataQuery.data?.offices || [];
  const history = dataQuery.data?.history || [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(r => {
      if (roleFilter !== 'All' && (r.roleName || '').toLowerCase() !== roleFilter.toLowerCase()) {
        return false;
      }
      if (officeFilter !== 'All' && r.officeId !== officeFilter) return false;
      if (q && !`${r.employeeName} ${r.officeName || ''} ${r.roleName || ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [rows, roleFilter, officeFilter, query]);

  const openEditor = (targets: ServerReportingTimingRow[]) => {
    if (!targets.length) return;
    const first = targets[0];
    setEditStart(first.startTime || '09:30');
    setEditEnd(first.endTime || '18:30');
    setEditGrace(Number(first.graceMinutes ?? 15));
    setEditDays(
      Array.isArray(first.workingDays) && first.workingDays.length
        ? first.workingDays
        : [1, 2, 3, 4, 5, 6],
    );
    setEditEff(istTodayString());
    setEditingRows(targets);
  };

  async function handleSaveTiming() {
    if (!editingRows?.length) return;
    const tErr = validateTimeRange(editStart, editEnd);
    if (tErr) {
      Alert.alert('Invalid time', tErr);
      return;
    }
    if (!editDays.some(Boolean)) {
      Alert.alert('Working days required', 'Select at least one working day.');
      return;
    }
    if (!isValidIsoDate(editEff)) {
      Alert.alert('Invalid date', 'Enter a valid Effective from date as YYYY-MM-DD.');
      return;
    }
    setSaving(true);
    try {
      await updateReportingTimingsBulk(
        editEff.trim(),
        editingRows.map(r => ({
          employeeId: r.employeeId,
          version: Number(r.sourceVersion ?? r.version ?? 0),
          changes: {
            startTime: editStart.trim(),
            endTime: editEnd.trim(),
            graceMinutes: editGrace,
            workingDays: editDays,
          },
        })),
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['reporting-timings'] }),
        queryClient.invalidateQueries({ queryKey: ['today'] }),
        queryClient.invalidateQueries({ queryKey: ['people'] }),
      ]);
      const count = editingRows.length;
      setEditingRows(null);
      setSelectMode(false);
      setSelectedIds([]);
      Alert.alert('Saved', `Updated reporting timing for ${count} ${count === 1 ? 'person' : 'people'}.`);
    } catch (e) {
      Alert.alert('Could not save timings', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  }

  if (!isAdmin) {
    const mine = rows.find(r => r.employeeId === user?.employeeId) || rows[0];
    const startT = mine?.startTime || '09:30';
    const endT = mine?.endTime || '18:30';
    const grace = Number(mine?.graceMinutes ?? 15);
    const workDays = Array.isArray(mine?.workingDays) ? mine.workingDays : [1, 2, 3, 4, 5, 6];
    const lateAfter = computeLateCutoff(startT, grace);

    return (
      <View style={styles.screen}>
        <V101Header title="My reporting time" showBack onBack={() => router.back()} />
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl refreshing={dataQuery.isRefetching} onRefresh={() => void dataQuery.refetch()} tintColor={Colors.primary} />
          }
        >
          <BreadcrumbBar parts={['More', 'My reporting time']} />
          {dataQuery.isPending ? (
            <V101Card><ActivityIndicator color={Colors.primary} /></V101Card>
          ) : (
            <>
              <V101Card style={styles.bigTimeCard}>
                <Text style={styles.sub}>{mine?.officeName || 'Your assigned schedule'}</Text>
                <Text style={styles.bigClock}>{formatTime12(startT)}</Text>
                <Text style={styles.sub}>{`until ${formatTime12(endT)} · ${formatShiftDuration(startT, endT)}`}</Text>
              </V101Card>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <V101Card style={{ flex: 1 }}>
                  <Text style={styles.sub}>Grace period</Text>
                  <Text style={styles.tileVal}>{`${grace} min`}</Text>
                </V101Card>
                <V101Card style={{ flex: 1 }}>
                  <Text style={styles.sub}>Late after</Text>
                  <Text style={[styles.tileVal, { color: Colors.red }]}>{formatTime12(lateAfter)}</Text>
                </V101Card>
              </View>

              <V101Card>
                <SectionLabel>Working days</SectionLabel>
                <View style={styles.daysRow}>
                  {WD.map((lab, idx) => {
                    const dayNum = DAY_NUMBERS[idx];
                    const on = workDays.includes(dayNum);
                    return (
                      <View key={idx} style={[styles.dayDot, on && styles.dayDotOn]}>
                        <Text style={[styles.dayTxt, on && { color: '#FFF' }]}>{lab}</Text>
                      </View>
                    );
                  })}
                </View>
              </V101Card>

              <V101Card accentLeft={Colors.primary} style={{ backgroundColor: Colors.primarySoft }}>
                <Text style={[styles.name, { color: Colors.primary }]}>{`Check in by ${formatTime12(lateAfter)} to be on time`}</Text>
              </V101Card>
              <V101Card accentLeft={Colors.amber} style={{ backgroundColor: Colors.goldSoft }}>
                <Text style={[styles.name, { color: Colors.amber }]}>{`Checking out before ${formatTime12(endT)} is marked Early leave`}</Text>
              </V101Card>

              <V101Card>
                <SectionLabel>Recent schedule updates</SectionLabel>
                {history.length === 0 ? (
                  <Text style={styles.sub}>No changes recorded yet.</Text>
                ) : (
                  history.slice(0, 10).map(h => (
                    <View key={h.id} style={{ marginBottom: 8 }}>
                      <Text style={styles.name}>
                        {`${h.changes?.startTime || '—'}–${h.changes?.endTime || '—'} · grace ${h.changes?.graceMinutes ?? '—'}m`}
                      </Text>
                      <Text style={styles.sub}>
                        {`${h.actorName || 'Admin'}${h.changes?.effectiveFrom ? ` · from ${h.changes.effectiveFrom}` : ''}`}
                      </Text>
                    </View>
                  ))
                )}
              </V101Card>
            </>
          )}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <V101Header
        title="Reporting timings"
        showBack
        showBell={false}
        onBack={() => router.back()}
        rightText={selectMode ? 'Done' : 'Select'}
        onRightText={() => {
          setSelectMode(v => !v);
          setSelectedIds([]);
        }}
      />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={dataQuery.isRefetching} onRefresh={() => void dataQuery.refetch()} tintColor={Colors.primary} />
        }
      >
        <BreadcrumbBar parts={['More', 'Reporting timings']} />
        <Text style={styles.sub}>
          Configure start time, end time, grace period, and working days for each staff member or in bulk.
        </Text>

        <SearchBar value={query} onChangeText={setQuery} placeholder="Search person, office, or role…" />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {(['All', 'Admin', 'Manager', 'Member'] as const).map(r => (
            <FilterChip
              key={r}
              label={r === 'All' ? 'Everyone' : `${r}s`}
              active={roleFilter === r}
              onPress={() => setRoleFilter(r)}
            />
          ))}
          {offices.map(o => (
            <FilterChip
              key={o.id}
              label={o.name}
              active={officeFilter === o.id}
              onPress={() => setOfficeFilter(cur => (cur === o.id ? 'All' : o.id))}
            />
          ))}
        </ScrollView>

        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
          <PrimaryButton
            small
            variant="outline"
            label={selectMode ? 'Cancel selection' : 'Select several'}
            onPress={() => {
              setSelectMode(v => !v);
              setSelectedIds([]);
            }}
            style={{ flex: 1 }}
          />
          {selectMode && selectedIds.length > 0 ? (
            <PrimaryButton
              small
              label={`Edit (${selectedIds.length})`}
              onPress={() => openEditor(filtered.filter(r => selectedIds.includes(r.employeeId)))}
              style={{ flex: 1 }}
            />
          ) : null}
        </View>

        {dataQuery.isPending ? (
          <V101Card><ActivityIndicator color={Colors.primary} /></V101Card>
        ) : dataQuery.isError ? (
          <V101Card>
            <Text style={styles.sub}>{dataQuery.error.message}</Text>
            <PrimaryButton small label="Retry" onPress={() => void dataQuery.refetch()} style={{ marginTop: 8 }} />
          </V101Card>
        ) : (
          <V101Card style={{ paddingVertical: 4 }}>
            {filtered.map((row, idx) => {
              const checked = selectedIds.includes(row.employeeId);
              const lateAfter = computeLateCutoff(row.startTime, row.graceMinutes);
              return (
                <Pressable
                  key={row.employeeId}
                  style={[styles.personRow, idx === filtered.length - 1 && { borderBottomWidth: 0 }]}
                  onPress={() => {
                    if (selectMode) {
                      setSelectedIds(cur =>
                        cur.includes(row.employeeId)
                          ? cur.filter(x => x !== row.employeeId)
                          : [...cur, row.employeeId],
                      );
                    } else {
                      openEditor([row]);
                    }
                  }}
                >
                  {selectMode ? (
                    <View style={[styles.checkBox, checked && styles.checkBoxOn]}>
                      {checked ? <Feather name="check" size={12} color="#FFF" /> : null}
                    </View>
                  ) : null}
                  <AvatarCircle name={row.employeeName} size={34} color={Colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{row.employeeName}</Text>
                    <Text style={styles.sub}>{`${row.roleName || 'Member'} · ${row.officeName || 'No office'}`}</Text>
                    <Text style={styles.sub}>
                      {`${formatTime12(row.startTime)} – ${formatTime12(row.endTime)} · grace ${row.graceMinutes}m · late after ${formatTime12(lateAfter)}`}
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={15} color={Colors.textMuted} />
                </Pressable>
              );
            })}
          </V101Card>
        )}

        <SectionLabel>Recent schedule updates</SectionLabel>
        <V101Card>
          {history.length === 0 ? (
            <Text style={styles.sub}>No reporting time updates recorded yet.</Text>
          ) : (
            history.slice(0, 12).map(h => {
              const emp = rows.find(r => r.employeeId === h.changes?.employeeId);
              return (
                <View key={h.id} style={{ marginBottom: 8 }}>
                  <Text style={styles.name}>
                    {`${emp?.employeeName || 'Staff'} · ${h.changes?.startTime || '—'}–${h.changes?.endTime || '—'} (grace ${h.changes?.graceMinutes ?? '—'}m)`}
                  </Text>
                  <Text style={styles.sub}>
                    {`${h.actorName || 'Admin'} · ${h.changes?.effectiveFrom ? `from ${h.changes.effectiveFrom}` : h.createdAt ? formatDateTime(h.createdAt) : ''}`}
                  </Text>
                </View>
              );
            })
          )}
        </V101Card>
      </ScrollView>

      {!selectMode ? (
        <FloatingFab label="Bulk" onPress={() => filtered.length && openEditor(filtered)} />
      ) : null}

      <Modal visible={!!editingRows} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setEditingRows(null)}>
        {editingRows ? (
          <View style={styles.screen}>
            <V101Header
              title={editingRows.length === 1 ? editingRows[0].employeeName : `${editingRows.length} people`}
              showBack
              onBack={() => setEditingRows(null)}
              showBell={false}
              showAvatar={false}
            />
            <ScrollView contentContainerStyle={styles.scrollContent}>
              <Text style={styles.label}>Reporting time (HH:MM 24h)</Text>
              <TextInput style={styles.input} value={editStart} onChangeText={setEditStart} placeholder="09:30" />

              <Text style={styles.label}>End time (HH:MM 24h)</Text>
              <TextInput style={styles.input} value={editEnd} onChangeText={setEditEnd} placeholder="18:30" />

              <Text style={styles.label}>Grace period</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 8 }}>
                {GRACE_CHOICES.map(g => (
                  <FilterChip key={g} label={`${g} min`} active={editGrace === g} onPress={() => setEditGrace(g)} />
                ))}
              </ScrollView>

              <Text style={styles.label}>Working days</Text>
              <View style={styles.daysRow}>
                {WD.map((lab, idx) => {
                  const dayNum = DAY_NUMBERS[idx];
                  const on = editDays.includes(dayNum);
                  return (
                    <Pressable
                      key={idx}
                      style={[styles.dayDot, on && styles.dayDotOn]}
                      onPress={() =>
                        setEditDays(cur =>
                          cur.includes(dayNum) ? cur.filter(d => d !== dayNum) : [...cur, dayNum],
                        )
                      }
                    >
                      <Text style={[styles.dayTxt, on && { color: '#FFF' }]}>{lab}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <V101Card style={{ flex: 1 }}>
                  <Text style={styles.sub}>Marked late after</Text>
                  <Text style={[styles.tileVal, { color: Colors.red }]}>
                    {formatTime12(computeLateCutoff(editStart, editGrace))}
                  </Text>
                </V101Card>
                <V101Card style={{ flex: 1 }}>
                  <Text style={styles.sub}>Shift</Text>
                  <Text style={styles.tileVal}>{formatShiftDuration(editStart, editEnd)}</Text>
                </V101Card>
              </View>

              <Text style={styles.label}>Effective from (YYYY-MM-DD)</Text>
              <TextInput style={styles.input} value={editEff} onChangeText={setEditEff} placeholder="2026-12-04" />

              <PrimaryButton
                icon="check"
                label={saving ? 'Saving…' : editingRows.length === 1 ? 'Save timing' : `Save for ${editingRows.length} people`}
                disabled={saving}
                onPress={() => void handleSaveTiming()}
                style={{ marginTop: 14 }}
              />
            </ScrollView>
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

function PreviewTimingsScreen() {
  const user = useAuthStore(s => s.user);
  const isAdmin = user?.role.key === 'ADMIN';
  const me = personForRole(user?.role.key);

  const { timings, timingHistory, setUserTiming } = useV101Store();

  const [roleFilter, setRoleFilter] = useState<'All' | 'Admin' | 'Manager' | 'Member'>('All');
  const [query, setQuery] = useState('');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedNames, setSelectedNames] = useState<string[]>([]);

  // Edit modal state
  const [editingWho, setEditingWho] = useState<string[] | null>(null);
  const [editStart, setEditStart] = useState('09:30');
  const [editEnd, setEditEnd] = useState('18:30');
  const [editGrace, setEditGrace] = useState(15);
  const [editDays, setEditDays] = useState<number[]>([1, 1, 1, 1, 1, 1, 0]);
  const [editEff, setEditEff] = useState('04 Dec 2026');

  const filteredPeople = useMemo(() => {
    const q = query.trim().toLowerCase();
    return V101_PEOPLE.filter(p => {
      if (roleFilter !== 'All' && p.r !== roleFilter) return false;
      if (q && !`${p.n} ${p.o}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [roleFilter, query]);

  const openEditor = (names: string[]) => {
    const first = timings[names[0]] || { s: '09:30', e: '18:30', g: 15, d: [1, 1, 1, 1, 1, 1, 0] };
    setEditStart(first.s);
    setEditEnd(first.e);
    setEditGrace(first.g);
    setEditDays([...first.d]);
    setEditEff('04 Dec 2026');
    setEditingWho(names);
  };

  const handleSaveTiming = () => {
    if (!editingWho?.length) return;
    const tErr = validateTimeRange(editStart, editEnd);
    if (tErr) {
      Alert.alert('Invalid time', tErr);
      return;
    }
    if (!editDays.some(Boolean)) {
      Alert.alert('Working days required', 'Select at least one working day.');
      return;
    }
    editingWho.forEach(who => {
      setUserTiming(
        who,
        { s: editStart, e: editEnd, g: editGrace, d: editDays },
        me.n,
        editEff,
      );
    });
    setEditingWho(null);
    setSelectMode(false);
    setSelectedNames([]);
    Alert.alert('Saved', `Updated reporting timing for ${editingWho.length} person(s).`);
  };

  if (!isAdmin) {
    const myT = timings[me.n] || { s: '09:30', e: '18:30', g: 15, d: [1, 1, 1, 1, 1, 1, 0] };
    const lateAfter = hmOf(toMin(myT.s) + myT.g);
    const mineHist = timingHistory.filter(h => h.who === me.n);

    return (
      <View style={styles.screen}>
        <V101Header title="My reporting time" showBack onBack={() => router.back()} />
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <BreadcrumbBar parts={['More', 'My reporting time']} />

          <V101Card style={styles.bigTimeCard}>
            <Text style={styles.sub}>You report at</Text>
            <Text style={styles.bigClock}>{formatTime12(myT.s)}</Text>
            <Text style={styles.sub}>
              {`until ${formatTime12(myT.e)} · ${durOf(Math.max(0, toMin(myT.e) - toMin(myT.s)))}`}
            </Text>
          </V101Card>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <V101Card style={{ flex: 1 }}>
              <Text style={styles.sub}>Grace period</Text>
              <Text style={styles.tileVal}>{`${myT.g} min`}</Text>
            </V101Card>
            <V101Card style={{ flex: 1 }}>
              <Text style={styles.sub}>Late after</Text>
              <Text style={[styles.tileVal, { color: Colors.red }]}>{formatTime12(lateAfter)}</Text>
            </V101Card>
          </View>

          <V101Card>
            <SectionLabel>Working days</SectionLabel>
            <View style={styles.daysRow}>
              {WD.map((lab, idx) => {
                const on = !!myT.d[idx];
                return (
                  <View key={idx} style={[styles.dayDot, on && styles.dayDotOn]}>
                    <Text style={[styles.dayTxt, on && { color: '#FFF' }]}>{lab}</Text>
                  </View>
                );
              })}
            </View>
          </V101Card>

          <V101Card accentLeft={Colors.primary} style={{ backgroundColor: Colors.primarySoft }}>
            <Text style={[styles.name, { color: Colors.primary }]}>{`✓ Check in by ${formatTime12(lateAfter)} to be on time`}</Text>
          </V101Card>
          <V101Card accentLeft={Colors.amber} style={{ backgroundColor: Colors.goldSoft }}>
            <Text style={[styles.name, { color: Colors.amber }]}>{`⚠ Checking out before ${formatTime12(myT.e)} is marked Early leave`}</Text>
          </V101Card>

          <V101Card>
            <SectionLabel>Changes to your timing</SectionLabel>
            {mineHist.length === 0 ? (
              <Text style={styles.sub}>No changes yet.</Text>
            ) : (
              mineHist.map((h, i) => (
                <View key={i} style={{ marginBottom: 8 }}>
                  <Text style={styles.name}>{h.txt}</Text>
                  <Text style={styles.sub}>{`by ${h.by} · from ${h.eff}`}</Text>
                </View>
              ))
            )}
          </V101Card>
        </ScrollView>
      </View>
    );
  }

  const latePreview = hmOf(toMin(editStart) + editGrace);
  const shiftMin = toMin(editEnd) - toMin(editStart);

  return (
    <View style={styles.screen}>
      <V101Header
        title="Reporting timings"
        showBack
        showBell={false}
        onBack={() => router.back()}
        rightText={selectMode ? 'Done' : 'Select'}
        onRightText={() => {
          setSelectMode(s => !s);
          setSelectedNames([]);
        }}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <BreadcrumbBar parts={['More', 'Reporting timings']} />
        <Text style={styles.sub}>
          Each person has their own reporting time, end time and grace — not by position.
        </Text>

        <View style={{ marginTop: 8 }}>
          <SearchBar value={query} onChangeText={setQuery} placeholder="Search name or office…" />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {(['All', 'Admin', 'Manager', 'Member'] as const).map(r => (
            <FilterChip
              key={r}
              label={r === 'All' ? 'Everyone' : `${r}s`}
              active={roleFilter === r}
              onPress={() => setRoleFilter(r)}
            />
          ))}
        </ScrollView>

        <V101Card style={{ paddingVertical: 4 }}>
          {filteredPeople.map((p, idx) => {
            const t = timings[p.n] || { s: '09:30', e: '18:30', g: 15, d: [1, 1, 1, 1, 1, 1, 0] };
            const isSel = selectedNames.includes(p.n);
            return (
              <Pressable
                key={p.n}
                style={[styles.personRow, idx === filteredPeople.length - 1 && { borderBottomWidth: 0 }]}
                onPress={() => {
                  if (selectMode) {
                    setSelectedNames(prev =>
                      prev.includes(p.n) ? prev.filter(x => x !== p.n) : [...prev, p.n],
                    );
                  } else {
                    openEditor([p.n]);
                  }
                }}
              >
                {selectMode ? (
                  <View style={[styles.checkBox, isSel && styles.checkBoxOn]}>
                    {isSel ? <Feather name="check" size={12} color="#FFF" /> : null}
                  </View>
                ) : null}
                <AvatarCircle name={p.n} size={32} color={p.c} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{p.n}</Text>
                  <Text style={styles.sub}>{`${formatTime12(t.s)} – ${formatTime12(t.e)}`}</Text>
                  <Text style={[styles.sub, { color: Colors.red }]}>
                    {`Late after ${formatTime12(hmOf(toMin(t.s) + t.g))} · ${t.g} min grace`}
                  </Text>
                </View>
                {!selectMode ? <Feather name="chevron-right" size={15} color={Colors.textLight} /> : null}
              </Pressable>
            );
          })}
        </V101Card>

        <SectionLabel>Recent changes</SectionLabel>
        <V101Card>
          {timingHistory.slice(0, 4).map((h, i) => (
            <View key={i} style={{ marginBottom: 8 }}>
              <Text style={styles.name}>{`${h.who} · ${h.txt}`}</Text>
              <Text style={styles.sub}>{`by ${h.by} · from ${h.eff}`}</Text>
            </View>
          ))}
        </V101Card>
      </ScrollView>

      {selectMode && selectedNames.length > 0 ? (
        <FloatingFab
          label={`Set timing (${selectedNames.length})`}
          onPress={() => openEditor(selectedNames)}
        />
      ) : null}

      {/* Edit Timing Modal */}
      <Modal visible={!!editingWho} animationType="slide" onRequestClose={() => setEditingWho(null)}>
        {editingWho ? (
          <View style={styles.screen}>
            <V101Header
              title={editingWho.length === 1 ? 'Edit timing' : `Set timing (${editingWho.length})`}
              showBack
              onBack={() => setEditingWho(null)}
            />
            <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
              <Text style={styles.modalTitle}>
                {editingWho.length === 1 ? editingWho[0] : `${editingWho.length} people selected`}
              </Text>

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Reporting time (HH:MM)</Text>
                  <TextInput style={styles.input} value={editStart} onChangeText={setEditStart} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>End time (HH:MM)</Text>
                  <TextInput style={styles.input} value={editEnd} onChangeText={setEditEnd} />
                </View>
              </View>

              <SectionLabel>Grace period</SectionLabel>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {GRACE_CHOICES.map(g => (
                  <FilterChip
                    key={g}
                    label={`${g} min`}
                    active={editGrace === g}
                    onPress={() => setEditGrace(g)}
                  />
                ))}
              </View>

              <SectionLabel>Working days</SectionLabel>
              <View style={styles.daysRow}>
                {WD.map((lab, idx) => {
                  const on = !!editDays[idx];
                  return (
                    <Pressable
                      key={idx}
                      style={[styles.dayDot, on && styles.dayDotOn]}
                      onPress={() =>
                        setEditDays(prev => prev.map((v, j) => (j === idx ? (v ? 0 : 1) : v)))
                      }
                    >
                      <Text style={[styles.dayTxt, on && { color: '#FFF' }]}>{lab}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <V101Card style={{ flex: 1 }}>
                  <Text style={styles.sub}>Marked late after</Text>
                  <Text style={[styles.tileVal, { color: Colors.red }]}>{formatTime12(latePreview)}</Text>
                </V101Card>
                <V101Card style={{ flex: 1 }}>
                  <Text style={styles.sub}>Shift</Text>
                  <Text style={styles.tileVal}>{shiftMin > 0 ? durOf(shiftMin) : '—'}</Text>
                </V101Card>
              </View>

              <Text style={styles.label}>Applies from</Text>
              <TextInput style={styles.input} value={editEff} onChangeText={setEditEff} />

              <PrimaryButton
                icon="check"
                label={editingWho.length === 1 ? 'Save timing' : `Save for ${editingWho.length} people`}
                onPress={handleSaveTiming}
                style={{ marginTop: 14 }}
              />
            </ScrollView>
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 40 },
  chipRow: { flexDirection: 'row', gap: 6, marginVertical: 10 },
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
  bigTimeCard: { alignItems: 'center', paddingVertical: 18 },
  bigClock: { fontFamily: FontFamily.bold, fontSize: 30, color: Colors.primary, marginTop: 4 },
  tileVal: { fontFamily: FontFamily.bold, fontSize: 17, color: Colors.text, marginTop: 2 },
  daysRow: { flexDirection: 'row', gap: 6, justifyContent: 'space-between', marginTop: 4 },
  dayDot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.cream,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayDotOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  dayTxt: { fontFamily: FontFamily.bold, fontSize: 12, color: Colors.textMuted },
  checkBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBoxOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  modalTitle: { fontFamily: FontFamily.bold, fontSize: 18, color: Colors.text },
  label: { fontFamily: FontFamily.semibold, fontSize: 11.5, color: Colors.textMuted, marginTop: 10, marginBottom: 4 },
  input: {
    backgroundColor: Colors.cream,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: FontFamily.regular,
    fontSize: 13,
    color: Colors.text,
  },
});
