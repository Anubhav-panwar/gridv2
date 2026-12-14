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
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuthStore } from '../../src/auth/store';
import { Colors, FontFamily, Radius, formatTime12 } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  AvatarCircle,
  BreadcrumbBar,
  FilterChip,
  FloatingFab,
  PrimaryButton,
  SearchBar,
  SectionLabel,
  V101Card,
} from '../../src/components/v101/V101UI';
import { V101_PEOPLE, personForRole, useV101Store } from '../../src/v101/store';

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

export default function TimingsScreen() {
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
    if (!/^\d{2}:\d{2}$/.test(editStart) || !/^\d{2}:\d{2}$/.test(editEnd)) {
      Alert.alert('Invalid time', 'Use HH:MM format, e.g. 09:00 and 18:00.');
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
