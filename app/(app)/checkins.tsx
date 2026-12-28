/**
 * V101 Field Activity Hub (M06 · `app/(app)/checkins.tsx`).
 * Mirrors all 9 Grid V101 Field Activity screens cleanly:
 * - Member mode: On duty / End of day, My day (route + timeline + replay), Location setup switches.
 * - Manager / Admin mode: Live map, Check-ins, Day report, Performance, and One person's day.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuthStore } from '../../src/auth/store';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { ServerFieldActivityScreen } from '../../src/components/v101/ServerFieldActivityScreen';
import { canManageTeam } from '../../src/auth/roles';
import { Colors, FontFamily, Radius } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import { TeamRouteMapCanvas } from '../../src/components/v101/V101MapCanvas';
import {
  AvatarCircle,
  BreadcrumbBar,
  FilterChip,
  KpiTile,
  KvRow,
  PrimaryButton,
  SearchBar,
  SectionLabel,
  SegmentedTabs,
  TagPill,
  V101Card,
  WhatsAppIcon,
  openExternalPhone,
  openExternalWhatsApp,
  type TagTone,
} from '../../src/components/v101/V101UI';
import { V101_TODAY, useV101Store } from '../../src/v101/store';
import {
  FIELD_DATES_7,
  FIELD_NARESH,
  FIELD_OFFICE,
  FIELD_REPS,
  LOCATION_SETUP_SWITCHES,
  buildFieldDayReport,
  buildPerformanceDay,
  buildPerformanceRange,
  dayLabelShort,
  durText,
} from '../../src/v101/fieldActivityData';

type MgrTab = 'live' | 'checkins' | 'report' | 'perf';
type MemberTab = 'duty' | 'myday' | 'setup';
type MapFilter = 'all' | 'visit' | 'travel' | 'flag';
type CheckinFilter = 'all' | 'office' | 'field' | 'attn';
type PerfPreset = 'today' | 'yday' | 'week' | '7d';

const ST_TAG: Record<string, { label: string; tone: TagTone }> = {
  visit: { label: 'On visit', tone: 'grn' },
  travel: { label: 'Moving', tone: 'blue' },
  idle: { label: 'Stopped', tone: 'gld' },
  off: { label: 'No signal', tone: 'gry' },
  in: { label: 'In office', tone: 'grn' },
  late: { label: 'Late', tone: 'gld' },
  leave: { label: 'On leave', tone: 'gry' },
  missed: { label: 'Not in', tone: 'ter' },
  reminded: { label: 'Reminded', tone: 'ter' },
  absent: { label: 'Absent', tone: 'gry' },
  done: { label: 'Checked out', tone: 'gry' },
  week: { label: 'Week off', tone: 'gry' },
};

function fmtTimer(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function FieldActivityScreen() {
  const isPreview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && isPreview) return <PreviewFieldActivityScreen />;
  return <ServerFieldActivityScreen />;
}

function PreviewFieldActivityScreen() {
  const user = useAuthStore(s => s.user);
  const isManager = canManageTeam(user?.role?.key || 'MEMBER');

  const {
    leads,
    tasks,
    fieldDuty,
    toggleFieldDuty,
    absentUsers,
    markAbsent,
  } = useV101Store();

  // Mode & tabs
  const [mgrTab, setMgrTab] = useState<MgrTab>('live');
  const [memTab, setMemTab] = useState<MemberTab>('duty');
  const [personDayId, setPersonDayId] = useState<string | null>(null);

  // Member field session state
  const [visitOnSite, setVisitOnSite] = useState(true);
  const [visitSecs, setVisitSecs] = useState(34 * 60);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [setupSwitches, setSetupSwitches] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(LOCATION_SETUP_SWITCHES.map(s => [s.key, s.defaultOn])),
  );

  // Manager filters
  const [selectedRepId, setSelectedRepId] = useState<string>('ravi');
  const [mapFilter, setMapFilter] = useState<MapFilter>('all');
  const [ciFilter, setCiFilter] = useState<CheckinFilter>('all');
  const [ciSearch, setCiSearch] = useState('');
  const [nareshReminded, setNareshReminded] = useState(false);
  const [reportDate, setReportDate] = useState(V101_TODAY);
  const [showAllVisits, setShowAllVisits] = useState(false);

  // Performance state
  const [perfPreset, setPerfPreset] = useState<PerfPreset>('today');
  const [perfDate, setPerfDate] = useState(V101_TODAY);
  const [perfOpenId, setPerfOpenId] = useState<string | null>(null);

  // Replay animation state for One Person's Day / My Day
  const [replayProgress, setReplayProgress] = useState<number>(1);
  const [playing, setPlaying] = useState(false);

  // Live timer for member on-site visit
  useEffect(() => {
    if (!fieldDuty || !visitOnSite) return;
    const t = setInterval(() => setVisitSecs(v => v + 1), 1000);
    return () => clearInterval(t);
  }, [fieldDuty, visitOnSite]);

  // Route replay timer (smooth 80ms frame steps)
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      setReplayProgress(p => {
        const next = Math.min(1, Number((p + 0.015).toFixed(3)));
        if (next >= 1) {
          setPlaying(false);
          return 1;
        }
        return next;
      });
    }, 80);
    return () => clearInterval(t);
  }, [playing]);

  const personDayRepsById = useMemo(
    () => new Map(FIELD_REPS.map(r => [r.id, [r]])),
    [],
  );

  const nareshState: 'missed' | 'reminded' | 'absent' = absentUsers.naresh
    ? 'absent'
    : nareshReminded
    ? 'reminded'
    : 'missed';

  const selectedRep = useMemo(
    () => FIELD_REPS.find(r => r.id === selectedRepId) || FIELD_REPS[0],
    [selectedRepId],
  );

  const visibleReps = useMemo(() => {
    return FIELD_REPS.filter(r => {
      if (mapFilter === 'visit') return r.st === 'visit';
      if (mapFilter === 'travel') return r.st === 'travel';
      if (mapFilter === 'flag') return r.st === 'idle' || r.st === 'off';
      return true;
    });
  }, [mapFilter]);

  const dayReport = useMemo(
    () => buildFieldDayReport(reportDate, nareshState),
    [reportDate, nareshState],
  );

  const perfDayData = useMemo(
    () => buildPerformanceDay(perfDate, leads, tasks, nareshState),
    [perfDate, leads, tasks, nareshState],
  );

  const perfRangeData = useMemo(() => {
    const from = perfPreset === 'week' ? '2026-11-30' : '2026-11-27';
    return buildPerformanceRange(from, V101_TODAY, leads, tasks, nareshState);
  }, [perfPreset, leads, tasks, nareshState]);

  // Combined people list for Check-ins
  const checkinPeople = useMemo(() => {
    const office = FIELD_OFFICE.map(o => ({
      kind: 'office' as const,
      id: o.name,
      name: o.name,
      role: o.role,
      st: o.st,
      time: o.time,
      sub: o.note || 'Mansoorabad office · 120 m',
    }));
    const field = FIELD_REPS.map(e => ({
      kind: 'field' as const,
      id: e.id,
      name: e.name,
      role: e.role,
      st: e.st as string,
      time: e.checkin,
      sub: `${e.where} · ${e.short}`,
    }));
    field.push({
      kind: 'field',
      id: 'naresh',
      name: FIELD_NARESH.name,
      role: FIELD_NARESH.role,
      st: nareshState as string,
      time: '—',
      sub:
        nareshState === 'absent'
          ? 'Marked absent for today'
          : nareshState === 'reminded'
          ? 'WhatsApp reminder sent 13:15 · waiting'
          : `No Start my day yet · due ${FIELD_NARESH.due}`,
    });
    return [...office, ...field];
  }, [nareshState]);

  const isAttention = (st: string) => ['late', 'missed', 'reminded', 'idle', 'off'].includes(st);

  const filteredCheckins = useMemo(() => {
    const q = ciSearch.trim().toLowerCase();
    return checkinPeople.filter(p => {
      if (q && !`${p.name} ${p.role}`.toLowerCase().includes(q)) return false;
      if (ciFilter === 'office') return p.kind === 'office';
      if (ciFilter === 'field') return p.kind === 'field';
      if (ciFilter === 'attn') return isAttention(p.st);
      return true;
    });
  }, [checkinPeople, ciSearch, ciFilter]);

  const openPersonDay = (id: string) => {
    setSelectedRepId(id);
    setReplayProgress(1);
    setPlaying(false);
    setPersonDayId(id);
  };

  // ─── Render One Person's Day (shared between Manager drill-down & Member My Day) ──
  const renderPersonDayView = (repId: string, isEmbeddedMyDay = false) => {
    const rep = FIELD_REPS.find(r => r.id === repId) || FIELD_REPS[0];
    return (
      <View>
        {!isEmbeddedMyDay ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {FIELD_REPS.map(r => (
              <FilterChip
                key={r.id}
                label={r.name.split(' ')[0]}
                active={r.id === rep.id}
                onPress={() => openPersonDay(r.id)}
              />
            ))}
          </ScrollView>
        ) : null}

        <View style={styles.heroBlock}>
          <Text style={styles.eyebrow}>{rep.role} · on duty since {rep.checkin}</Text>
          <Text style={styles.h1}>{rep.where}</Text>
          <View style={styles.tagRow}>
            <TagPill label={rep.short} tone={ST_TAG[rep.st]?.tone || 'grn'} />
            <TagPill label={`Visits ${rep.visits}`} tone="gry" />
          </View>
        </View>

        <TeamRouteMapCanvas
          reps={personDayRepsById.get(rep.id) || FIELD_REPS}
          selectedId={rep.id}
          replayProgress={replayProgress}
          legendText={`Route replay · ${Math.round(replayProgress * 100)}%`}
          height={215}
        />

        <View style={styles.replayBar}>
          <PrimaryButton
            small
            label={playing ? '■ Stop' : '▶ Replay route'}
            onPress={() => {
              if (playing) {
                setPlaying(false);
              } else {
                if (replayProgress >= 0.99) setReplayProgress(0);
                setPlaying(true);
              }
            }}
            style={{ width: 120 }}
          />
          <View style={styles.replaySteps}>
            {[0.25, 0.5, 0.75, 1].map(p => (
              <Pressable
                key={p}
                style={[styles.replayTick, replayProgress >= p - 0.05 && styles.replayTickOn]}
                onPress={() => {
                  setPlaying(false);
                  setReplayProgress(p);
                }}
              >
                <Text style={[styles.replayTickText, replayProgress >= p - 0.05 && { color: '#FFF' }]}>
                  {p === 1 ? 'Now' : `${Math.round(p * 100)}%`}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.tileRow4}>
          <KpiTile label="Distance" value={rep.dist} />
          <KpiTile label="Travel" value={rep.travel} tone="blue" />
          <KpiTile label="At sites" value={rep.onsite} tone="green" />
          <KpiTile
            label="Stops"
            value={rep.idle}
            tone={rep.idle === 'none' ? 'default' : 'amber'}
          />
        </View>

        {!isEmbeddedMyDay ? (
          <View style={styles.btnRow3}>
            <PrimaryButton
              small
              variant="outline"
              icon="phone"
              label="Call"
              onPress={() => openExternalPhone('+919800000007')}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              small
              variant="outline"
              label="WhatsApp"
              onPress={() => openExternalWhatsApp('919800000007', `Hi ${rep.name}, checking in on today's route.`)}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              small
              label="Team map"
              onPress={() => {
                setPersonDayId(null);
                setMgrTab('live');
              }}
              style={{ flex: 1 }}
            />
          </View>
        ) : null}

        <SectionLabel right={`Total ${rep.km} km`}>{`Today's timeline`}</SectionLabel>
        <Text style={styles.routeSummary}>{rep.routeText}</Text>

        <View style={{ marginTop: 8 }}>
          {rep.tl.map((item, idx) => {
            const [kind, tm, title, sub, badge] = item;
            const tone: TagTone =
              kind === 'visit' || kind === 'live'
                ? 'grn'
                : kind === 'travel' || kind === 'moving'
                ? 'blue'
                : kind === 'idle' || kind === 'idleNow'
                ? 'gld'
                : kind === 'offline'
                ? 'ter'
                : 'gry';
            const dotColor =
              tone === 'grn'
                ? Colors.primary
                : tone === 'blue'
                ? Colors.blue
                : tone === 'gld'
                ? Colors.gold
                : tone === 'ter'
                ? Colors.red
                : Colors.textLight;

            return (
              <View key={`${tm}-${idx}`} style={styles.tlRow}>
                <Text style={styles.tlTime}>{tm}</Text>
                <View style={[styles.tlDot, { backgroundColor: dotColor }]} />
                <V101Card
                  accentLeft={dotColor}
                  highlight={kind === 'live' || kind === 'idleNow'}
                  style={styles.tlCard}
                >
                  <View style={styles.tlTop}>
                    <Text style={styles.tlTitle}>{kind === 'travel' ? 'Drive' : String(title)}</Text>
                    {badge ? <TagPill label={String(badge)} tone={tone} /> : null}
                  </View>
                  <Text style={styles.tlSub}>{String(sub)}</Text>
                </V101Card>
              </View>
            );
          })}
        </View>
      </View>
    );
  };

  // ─── Person's Day Screen Overlay (Manager Drilldown) ────────────────────────
  if (isManager && personDayId) {
    const rep = FIELD_REPS.find(r => r.id === personDayId) || FIELD_REPS[0];
    return (
      <View style={styles.screen}>
        <V101Header
          title={rep.name}
          showBack
          onBack={() => {
            setPlaying(false);
            setPersonDayId(null);
          }}
        />
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <BreadcrumbBar parts={['More', 'Field Activity', rep.name]} />
          {renderPersonDayView(personDayId, false)}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <V101Header
        title={isManager ? 'Field Activity' : memTab === 'setup' ? 'Location setup' : memTab === 'myday' ? 'My day' : 'Today · on duty'}
        showBack
        onBack={() => router.back()}
        showSearch={!isManager}
        showBell
      />

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <BreadcrumbBar parts={['More', 'Field Activity', isManager ? mgrTab.toUpperCase() : memTab.toUpperCase()]} />

        {isManager ? (
          <>
            <SegmentedTabs<MgrTab>
              small
              value={mgrTab}
              onChange={setMgrTab}
              options={[
                { key: 'live', label: 'Live map' },
                { key: 'checkins', label: 'Check-ins' },
                { key: 'report', label: 'Report' },
                { key: 'perf', label: 'Performance' },
              ]}
            />

            {/* ── TAB 1: LIVE MAP ────────────────────────────────────────────── */}
            {mgrTab === 'live' ? (
              <View style={{ marginTop: 10 }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  <FilterChip
                    label={`All ${FIELD_REPS.length}`}
                    active={mapFilter === 'all'}
                    onPress={() => setMapFilter('all')}
                  />
                  <FilterChip
                    label={`On a visit ${FIELD_REPS.filter(r => r.st === 'visit').length}`}
                    active={mapFilter === 'visit'}
                    onPress={() => setMapFilter('visit')}
                  />
                  <FilterChip
                    label={`Moving ${FIELD_REPS.filter(r => r.st === 'travel').length}`}
                    active={mapFilter === 'travel'}
                    onPress={() => setMapFilter('travel')}
                  />
                  <FilterChip
                    label="Flags"
                    badge={FIELD_REPS.filter(r => r.st === 'idle' || r.st === 'off').length}
                    active={mapFilter === 'flag'}
                    onPress={() => setMapFilter('flag')}
                  />
                </ScrollView>

                <TeamRouteMapCanvas
                  reps={FIELD_REPS}
                  selectedId={selectedRep.id}
                  onSelectRep={id => setSelectedRepId(id)}
                  legendText="Live · updated 12 s ago · tap a pin"
                  height={225}
                />

                <V101Card highlight style={{ marginBottom: 10 }}>
                  <View style={styles.personTop}>
                    <AvatarCircle name={selectedRep.name} size={34} color={Colors.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.personName}>{selectedRep.name}</Text>
                      <Text style={styles.personSub}>{selectedRep.where}</Text>
                    </View>
                    <TagPill
                      label={ST_TAG[selectedRep.st]?.label || selectedRep.st}
                      tone={ST_TAG[selectedRep.st]?.tone || 'grn'}
                    />
                  </View>
                  <View style={styles.stat3Row}>
                    <View style={styles.stat3Cell}>
                      <Text style={styles.stat3Val}>{selectedRep.dist}</Text>
                      <Text style={styles.stat3Lab}>distance</Text>
                    </View>
                    <View style={styles.stat3Cell}>
                      <Text style={styles.stat3Val}>{selectedRep.travel}</Text>
                      <Text style={styles.stat3Lab}>travel</Text>
                    </View>
                    <View style={styles.stat3Cell}>
                      <Text style={styles.stat3Val}>{selectedRep.visits}</Text>
                      <Text style={styles.stat3Lab}>visits</Text>
                    </View>
                  </View>
                  <Text style={styles.sinceText}>{selectedRep.since}</Text>
                  <PrimaryButton
                    small
                    label={`Open ${selectedRep.name.split(' ')[0]}'s day ›`}
                    onPress={() => openPersonDay(selectedRep.id)}
                    style={{ marginTop: 8 }}
                  />
                </V101Card>

                <SectionLabel>{`Field team · ${visibleReps.length} of ${FIELD_REPS.length} · tap to pick`}</SectionLabel>
                <V101Card style={{ paddingVertical: 4 }}>
                  {visibleReps.map((r, idx) => (
                    <Pressable
                      key={r.id}
                      style={[
                        styles.teamRow,
                        idx === visibleReps.length - 1 && { borderBottomWidth: 0 },
                        r.id === selectedRep.id && styles.teamRowOn,
                      ]}
                      onPress={() => setSelectedRepId(r.id)}
                    >
                      <AvatarCircle name={r.name} size={30} color={r.st === 'idle' ? Colors.amber : r.st === 'travel' ? Colors.blue : Colors.primary} />
                      <View style={{ flex: 1 }}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.personName}>{r.name}</Text>
                          <TagPill label={ST_TAG[r.st]?.label || r.st} tone={ST_TAG[r.st]?.tone || 'gry'} />
                        </View>
                        <Text style={styles.personSub} numberOfLines={1}>{`${r.where} · ${r.short}`}</Text>
                      </View>
                    </Pressable>
                  ))}
                </V101Card>

                {nareshState !== 'absent' ? (
                  <Pressable onPress={() => setMgrTab('checkins')}>
                    <V101Card highlight accentLeft={Colors.red} style={{ backgroundColor: '#FDF4F5' }}>
                      <Text style={[styles.personName, { color: Colors.red }]}>
                        {`${FIELD_NARESH.name} · ${nareshState === 'reminded' ? 'reminded, not in yet' : 'not checked in'}`}
                      </Text>
                      <Text style={styles.personSub}>{`Due ${FIELD_NARESH.due} · tap to open Check-ins ›`}</Text>
                    </V101Card>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {/* ── TAB 2: CHECK-INS ──────────────────────────────────────────── */}
            {mgrTab === 'checkins' ? (
              <View style={{ marginTop: 10 }}>
                <View style={styles.kpiRow3}>
                  <KpiTile
                    label="In office"
                    value={FIELD_OFFICE.filter(o => o.st !== 'leave').length}
                    sub="of 6 · 120 m"
                    tone="green"
                    active={ciFilter === 'office'}
                    onPress={() => setCiFilter(f => (f === 'office' ? 'all' : 'office'))}
                  />
                  <KpiTile
                    label="In field"
                    value={5}
                    sub="of 6 · live"
                    tone="blue"
                    active={ciFilter === 'field'}
                    onPress={() => setCiFilter(f => (f === 'field' ? 'all' : 'field'))}
                  />
                  <KpiTile
                    label="Attention"
                    value={nareshState === 'absent' ? 1 : 2}
                    sub="Late / Not in"
                    tone="red"
                    active={ciFilter === 'attn'}
                    onPress={() => setCiFilter(f => (f === 'attn' ? 'all' : 'attn'))}
                  />
                </View>

                <V101Card accentLeft={Colors.red} style={{ backgroundColor: '#FDF4F5', marginTop: 4 }}>
                  <Text style={[styles.personName, { color: Colors.red }]}>
                    {`${nareshState === 'absent' ? 1 : 2} need attention`}
                  </Text>
                  <View style={styles.alertActionRow}>
                    <Text style={styles.alertRowText}>Dhiraj · 22 min late (09:52)</Text>
                    <Pressable
                      style={styles.miniBtn}
                      onPress={() => Alert.alert('Ask reason', 'Notification sent to Dhiraj for late check-in reason.')}
                    >
                      <Text style={styles.miniBtnText}>Ask reason</Text>
                    </Pressable>
                  </View>
                  {nareshState !== 'absent' ? (
                    <View style={styles.alertActionRow}>
                      <Text style={styles.alertRowText}>
                        {`Amit Patil · ${nareshState === 'reminded' ? 'reminded 13:15' : 'not checked in'}`}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        {nareshState === 'missed' ? (
                          <Pressable
                            style={[styles.miniBtn, { backgroundColor: Colors.primary, borderColor: Colors.primary }]}
                            onPress={() => {
                              setNareshReminded(true);
                              openExternalWhatsApp('919800000012', 'Hi Amit, please start your day in Grid.');
                            }}
                          >
                            <Text style={[styles.miniBtnText, { color: '#FFF' }]}>Remind</Text>
                          </Pressable>
                        ) : null}
                        <Pressable
                          style={[styles.miniBtn, { backgroundColor: '#FDE8EA', borderColor: Colors.red }]}
                          onPress={() => markAbsent('naresh', true)}
                        >
                          <Text style={[styles.miniBtnText, { color: Colors.red }]}>Absent</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : null}
                </V101Card>

                <SearchBar value={ciSearch} onChangeText={setCiSearch} placeholder="Search name or role…" />

                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {([
                    ['all', `All ${checkinPeople.length}`],
                    ['office', `Office ${FIELD_OFFICE.length}`],
                    ['field', `Field ${FIELD_REPS.length + 1}`],
                    ['attn', `Attention ${checkinPeople.filter(p => isAttention(p.st)).length}`],
                  ] as Array<[CheckinFilter, string]>).map(([k, lab]) => (
                    <FilterChip key={k} label={lab} active={ciFilter === k} onPress={() => setCiFilter(k)} />
                  ))}
                </ScrollView>

                <V101Card style={{ paddingVertical: 4 }}>
                  {filteredCheckins.map((p, idx) => {
                    const st = ST_TAG[p.st] || { label: p.st, tone: 'gry' as TagTone };
                    return (
                      <View
                        key={`${p.kind}-${p.id}`}
                        style={[styles.teamRow, idx === filteredCheckins.length - 1 && { borderBottomWidth: 0 }]}
                      >
                        <AvatarCircle name={p.name} size={30} color={p.st === 'late' || p.st === 'missed' ? Colors.red : Colors.primary} />
                        <View style={{ flex: 1 }}>
                          <View style={styles.rowBetween}>
                            <Text style={styles.personName}>{p.name}</Text>
                            <TagPill label={st.label} tone={st.tone} />
                          </View>
                          <Text style={styles.personSub}>
                            {`${p.sub}${p.time !== '—' ? ` · in ${p.time}` : ''}`}
                          </Text>
                          {p.kind === 'field' ? (
                            <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                              {p.id === 'naresh' ? (
                                nareshState === 'absent' ? (
                                  <Pressable style={styles.miniBtn} onPress={() => markAbsent('naresh', false)}>
                                    <Text style={styles.miniBtnText}>Undo absent</Text>
                                  </Pressable>
                                ) : (
                                  <>
                                    {nareshState === 'missed' ? (
                                      <Pressable
                                        style={[styles.miniBtn, { backgroundColor: Colors.primary, borderColor: Colors.primary }]}
                                        onPress={() => setNareshReminded(true)}
                                      >
                                        <Text style={[styles.miniBtnText, { color: '#FFF' }]}>Remind</Text>
                                      </Pressable>
                                    ) : null}
                                    <Pressable
                                      style={styles.miniBtn}
                                      onPress={() => markAbsent('naresh', true)}
                                    >
                                      <Text style={styles.miniBtnText}>Mark absent</Text>
                                    </Pressable>
                                  </>
                                )
                              ) : (
                                <>
                                  <Pressable
                                    style={styles.miniBtn}
                                    onPress={() => {
                                      setSelectedRepId(p.id);
                                      setMgrTab('live');
                                    }}
                                  >
                                    <Text style={styles.miniBtnText}>Map</Text>
                                  </Pressable>
                                  <Pressable
                                    style={styles.miniBtn}
                                    onPress={() => openPersonDay(p.id)}
                                  >
                                    <Text style={styles.miniBtnText}>Day route</Text>
                                  </Pressable>
                                </>
                              )}
                            </View>
                          ) : null}
                        </View>
                      </View>
                    );
                  })}
                </V101Card>
              </View>
            ) : null}

            {/* ── TAB 3: DAY REPORT ─────────────────────────────────────────── */}
            {mgrTab === 'report' ? (
              <View style={{ marginTop: 10 }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {FIELD_DATES_7.map(ds => {
                    const d = new Date(`${ds}T12:00:00`);
                    const isSun = d.getDay() === 0;
                    const active = reportDate === ds;
                    return (
                      <Pressable
                        key={ds}
                        onPress={() => setReportDate(ds)}
                        style={[styles.dayPill, active && styles.dayPillOn, isSun && { opacity: 0.7 }]}
                      >
                        <Text style={[styles.dayPillTop, active && { color: Colors.primarySoft }]}>
                          {dayLabelShort(ds).slice(0, 3)}
                        </Text>
                        <Text style={[styles.dayPillNum, active && { color: '#FFF' }]}>
                          {d.getDate()}
                        </Text>
                        <Text style={[styles.dayPillBot, active && { color: Colors.primarySoft }]}>
                          {ds === V101_TODAY ? 'today' : isSun ? 'off' : ''}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <SectionLabel right={reportDate === V101_TODAY ? 'up to 1:15 PM' : dayReport.off ? 'weekly off' : 'full day'}>
                  {dayLabelShort(reportDate)}
                </SectionLabel>

                {dayReport.off ? (
                  <V101Card highlight>
                    <Text style={styles.personName}>Sunday · weekly off</Text>
                    <Text style={styles.personSub}>No field work is recorded on Sundays. Pick another day above.</Text>
                  </V101Card>
                ) : (
                  <>
                    <View style={styles.tileRow4}>
                      <KpiTile label="Distance" value={dayReport.total.dist} />
                      <KpiTile label="Travel" value={dayReport.total.travel} tone="blue" />
                      <KpiTile label="At sites" value={dayReport.total.onsite} tone="green" />
                      <KpiTile label="Visits" value={dayReport.total.visits} />
                    </View>
                    <Text style={[styles.personSub, { marginVertical: 4 }]}>
                      {`${dayReport.total.checkin} · ${dayReport.total.flags}`}
                    </Text>

                    <SectionLabel>By person</SectionLabel>
                    <V101Card style={{ paddingVertical: 4 }}>
                      {dayReport.rows.map((r, idx) => (
                        <Pressable
                          key={r.id}
                          style={[styles.teamRow, idx === dayReport.rows.length - 1 && { borderBottomWidth: 0 }]}
                          onPress={() => {
                            if (reportDate === V101_TODAY && r.id !== 'naresh') openPersonDay(r.id);
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <View style={styles.rowBetween}>
                              <Text style={styles.personName}>{r.name}</Text>
                              <TagPill
                                label={r.now.label}
                                tone={ST_TAG[r.now.st]?.tone || 'gry'}
                              />
                            </View>
                            <Text style={styles.personSub}>
                              {r.checkin === '—'
                                ? r.flags === 'on leave'
                                  ? 'On leave for the day'
                                  : 'No check-in recorded'
                                : `${r.checkin} → ${r.checkout} · ${r.dist} · ${r.visits} visits`}
                            </Text>
                            {r.flagWarn && r.checkin !== '—' ? (
                              <Text style={{ fontFamily: FontFamily.semibold, fontSize: 10.5, color: Colors.amber, marginTop: 2 }}>
                                {`⚑ ${r.flags}`}
                              </Text>
                            ) : null}
                          </View>
                        </Pressable>
                      ))}
                    </V101Card>

                    <SectionLabel>{`Visit log · ${dayReport.visits.length} customer visits`}</SectionLabel>
                    <V101Card style={{ paddingVertical: 4 }}>
                      {(showAllVisits ? dayReport.visits : dayReport.visits.slice(0, 5)).map((v, idx) => (
                        <View key={`${v.name}-${v.arrT}-${idx}`} style={styles.teamRow}>
                          <View style={{ flex: 1 }}>
                            <View style={styles.rowBetween}>
                              <Text style={styles.personName}>{v.cust}</Text>
                              <TagPill label={v.onsiteT} tone={v.live ? 'grn' : 'gry'} />
                            </View>
                            <Text style={styles.personSub}>
                              {`${v.name} · ${v.arrT} → ${v.leftT} · drive ${v.travelTxt}`}
                            </Text>
                          </View>
                        </View>
                      ))}
                      {dayReport.visits.length > 5 ? (
                        <PrimaryButton
                          small
                          variant="ghost"
                          label={showAllVisits ? 'Show fewer' : `Show all ${dayReport.visits.length} visits`}
                          onPress={() => setShowAllVisits(v => !v)}
                        />
                      ) : null}
                    </V101Card>

                    <SectionLabel>{`Flags to check · ${dayReport.flags.length}`}</SectionLabel>
                    {dayReport.flags.length === 0 ? (
                      <V101Card highlight>
                        <Text style={styles.personName}>No flags</Text>
                        <Text style={styles.personSub}>Every stop was at a customer and signal never dropped.</Text>
                      </V101Card>
                    ) : (
                      dayReport.flags.map((f, idx) => (
                        <V101Card key={`${f.id}-${idx}`} accentLeft={Colors.amber}>
                          <Text style={styles.personName}>{`${f.name} · ${f.type === 'idle' ? 'Unplanned stop' : f.type === 'offline' ? 'No signal' : 'Not checked in'}`}</Text>
                          <Text style={styles.personSub}>{`${f.from} · ${f.dur} — ${f.text}`}</Text>
                        </V101Card>
                      ))
                    )}

                    <View style={styles.btnRow2}>
                      <PrimaryButton
                        small
                        label="Download Excel"
                        onPress={() => Alert.alert('Export Ready', `Prepared ${reportDate} Field Activity CSV (${dayReport.visits.length} visits).`)}
                        style={{ flex: 1 }}
                      />
                      <PrimaryButton
                        small
                        variant="outline"
                        label="PDF Summary"
                        onPress={() => Alert.alert('PDF Summary', `Day report PDF prepared for ${dayLabelShort(reportDate)}.`)}
                        style={{ flex: 1 }}
                      />
                    </View>
                  </>
                )}
              </View>
            ) : null}

            {/* ── TAB 4: DAILY / WEEKLY PERFORMANCE ─────────────────────────── */}
            {mgrTab === 'perf' ? (
              <View style={{ marginTop: 10 }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {([
                    ['today', 'Today', V101_TODAY],
                    ['yday', 'Yesterday', '2026-12-02'],
                    ['week', 'This week', V101_TODAY],
                    ['7d', '7 days', V101_TODAY],
                  ] as Array<[PerfPreset, string, string]>).map(([k, lab, targetDate]) => (
                    <FilterChip
                      key={k}
                      label={lab}
                      active={perfPreset === k}
                      onPress={() => {
                        setPerfPreset(k);
                        setPerfDate(targetDate);
                        setPerfOpenId(null);
                      }}
                    />
                  ))}
                </ScrollView>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {FIELD_DATES_7.map(ds => {
                    const d = new Date(`${ds}T12:00:00`);
                    const active = (perfPreset === 'today' || perfPreset === 'yday') && perfDate === ds;
                    return (
                      <FilterChip
                        key={ds}
                        label={dayLabelShort(ds)}
                        active={active}
                        onPress={() => {
                          setPerfPreset(ds === V101_TODAY ? 'today' : 'yday');
                          setPerfDate(ds);
                        }}
                      />
                    );
                  })}
                </ScrollView>

                {perfPreset === 'week' || perfPreset === '7d' ? (
                  <>
                    <SectionLabel right="working days summary">
                      {perfPreset === 'week' ? '30 Nov – 3 Dec' : '27 Nov – 3 Dec'}
                    </SectionLabel>
                    {perfRangeData.map(r => {
                      const open = perfOpenId === r.id;
                      return (
                        <Pressable key={r.id} onPress={() => setPerfOpenId(open ? null : r.id)}>
                          <V101Card highlight={open}>
                            <View style={styles.rowBetween}>
                              <Text style={styles.personName}>{r.name}</Text>
                              <TagPill label={`${r.worked}/${r.wd} days`} tone={r.absent ? 'ter' : 'grn'} />
                            </View>
                            <Text style={styles.personSub}>
                              {`Avg in ${r.avgIn} · Visits ${r.vDone}/${r.vPlan} · ${r.km.toFixed(0)} km · Leads ${r.lNew} new, ${r.lMoved} moved`}
                            </Text>
                            {open ? (
                              <View style={{ marginTop: 8, borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 6 }}>
                                {r.days.map(d => (
                                  <KvRow
                                    key={d.ds}
                                    label={dayLabelShort(d.ds)}
                                    value={d.checkin ? `${d.checkin} · ${d.vDone}/${d.vPlan} visits · ${d.km.toFixed(0)} km` : d.stLabel}
                                  />
                                ))}
                              </View>
                            ) : null}
                          </V101Card>
                        </Pressable>
                      );
                    })}
                  </>
                ) : perfDayData.off ? (
                  <V101Card highlight>
                    <Text style={styles.personName}>Sunday · weekly off</Text>
                    <Text style={styles.personSub}>No field work recorded on Sundays.</Text>
                  </V101Card>
                ) : (
                  <>
                    <SectionLabel>{`${dayLabelShort(perfDate)} · team performance`}</SectionLabel>
                    {perfDayData.rows.map(r => {
                      const open = perfOpenId === r.id;
                      if (!r.checkin) {
                        return (
                          <V101Card key={r.id} style={{ opacity: 0.85 }}>
                            <View style={styles.rowBetween}>
                              <Text style={styles.personName}>{r.name}</Text>
                              <TagPill label={r.stLabel} tone={ST_TAG[r.st]?.tone || 'gry'} />
                            </View>
                            <Text style={styles.personSub}>
                              {r.st === 'leave' ? 'On leave' : r.due ? `Was due by ${r.due}` : 'Absent'}
                            </Text>
                          </V101Card>
                        );
                      }
                      return (
                        <Pressable key={r.id} onPress={() => setPerfOpenId(open ? null : r.id)}>
                          <V101Card highlight={open}>
                            <View style={styles.rowBetween}>
                              <Text style={styles.personName}>{r.name}</Text>
                              <TagPill label={r.stLabel} tone={ST_TAG[r.st]?.tone || 'gry'} />
                            </View>
                            <Text style={styles.personSub}>
                              {`In ${r.checkin} (${r.late ? `${durText(r.late)} late` : 'on time'}) · Visits ${r.vDone}/${r.vPlan} · ${r.km.toFixed(1)} km`}
                            </Text>
                            <Text style={styles.personSub}>
                              {`Leads ${r.lNew} new · ${r.lMoved} moved · F-ups ${r.fuDone} done${r.fuMiss ? ` · ${r.fuMiss} missed` : ''} · 🔋${r.battery}%`}
                            </Text>
                            {r.flags.length ? (
                              <Text style={{ fontFamily: FontFamily.semibold, fontSize: 10.5, color: Colors.amber, marginTop: 4 }}>
                                {`${r.flags.length} flag · ${r.flags.join(' · ')}`}
                              </Text>
                            ) : null}
                            {open ? (
                              <View style={{ marginTop: 8, borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 6 }}>
                                {r.visits.map((v, i) => (
                                  <KvRow
                                    key={`${v.cust}-${i}`}
                                    label={`${v.arr} · ${v.cust}`}
                                    value={`${v.onsite} · ${v.out}`}
                                  />
                                ))}
                                {perfDate === V101_TODAY ? (
                                  <PrimaryButton
                                    small
                                    variant="outline"
                                    label="Route & timeline ›"
                                    onPress={() => openPersonDay(r.id)}
                                    style={{ marginTop: 8 }}
                                  />
                                ) : null}
                              </View>
                            ) : null}
                          </V101Card>
                        </Pressable>
                      );
                    })}
                  </>
                )}
              </View>
            ) : null}
          </>
        ) : (
          /* ── MEMBER / FIELD REP MODE ─────────────────────────────────────── */
          <>
            <SegmentedTabs<MemberTab>
              value={memTab}
              onChange={setMemTab}
              options={[
                { key: 'duty', label: 'On duty' },
                { key: 'myday', label: 'My day' },
                { key: 'setup', label: 'Setup' },
              ]}
            />

            {memTab === 'duty' ? (
              <View style={{ marginTop: 10 }}>
                {fieldDuty ? (
                  <>
                    <V101Card highlight>
                      <View style={styles.rowBetween}>
                        <Text style={[styles.personName, { color: Colors.primary }]}>● On duty · sharing location</Text>
                        <Text style={{ fontFamily: FontFamily.monoMedium, fontSize: 12, color: Colors.primary }}>
                          4 h 03 m
                        </Text>
                      </View>
                      <Text style={[styles.personSub, { marginTop: 4 }]}>
                        Checked in 09:12 · office, Mansoorabad. Your manager sees your location only while you are on duty.
                      </Text>

                      {confirmEnd ? (
                        <View style={{ marginTop: 10, padding: 10, backgroundColor: '#FFF', borderRadius: Radius.md }}>
                          <Text style={styles.personName}>End your day now?</Text>
                          <Text style={styles.personSub}>Location sharing stops and your day report goes to your manager.</Text>
                          <View style={styles.btnRow2}>
                            <PrimaryButton
                              small
                              label="Yes, end day"
                              onPress={() => {
                                setConfirmEnd(false);
                                toggleFieldDuty(false);
                              }}
                              style={{ flex: 1 }}
                            />
                            <PrimaryButton
                              small
                              variant="outline"
                              label="Not yet"
                              onPress={() => setConfirmEnd(false)}
                              style={{ flex: 1 }}
                            />
                          </View>
                        </View>
                      ) : (
                        <PrimaryButton
                          small
                          variant="outline"
                          label="End my day"
                          onPress={() => setConfirmEnd(true)}
                          style={{ marginTop: 10 }}
                        />
                      )}
                    </V101Card>

                    <SectionLabel right="3 of 5 visits">Thursday, 3 Dec</SectionLabel>

                    <View style={styles.tlRow}>
                      <Text style={styles.tlTime}>09:38</Text>
                      <View style={[styles.tlDot, { backgroundColor: Colors.primary }]} />
                      <V101Card accentLeft={Colors.primary} style={styles.tlCard}>
                        <View style={styles.tlTop}>
                          <Text style={styles.tlTitle}>Nilachal Bakery · Vanasthalipuram</Text>
                          <TagPill label="43 MIN" tone="grn" />
                        </View>
                        <Text style={styles.tlSub}>Left 10:21 · drive 24 min · 6.2 km</Text>
                      </V101Card>
                    </View>

                    <View style={styles.tlRow}>
                      <Text style={styles.tlTime}>10:58</Text>
                      <View style={[styles.tlDot, { backgroundColor: Colors.primary }]} />
                      <V101Card accentLeft={Colors.primary} style={styles.tlCard}>
                        <View style={styles.tlTop}>
                          <Text style={styles.tlTitle}>City Care Clinic · Nagole</Text>
                          <TagPill label="1 H 04" tone="grn" />
                        </View>
                        <Text style={styles.tlSub}>Left 12:02 · drive 37 min · 8.9 km</Text>
                      </V101Card>
                    </View>

                    <View style={styles.tlRow}>
                      <Text style={styles.tlTime}>12:41</Text>
                      <View style={[styles.tlDot, { backgroundColor: Colors.primary }]} />
                      <V101Card highlight accentLeft={Colors.primary} style={styles.tlCard}>
                        <View style={styles.tlTop}>
                          <Text style={styles.tlTitle}>Vasavi Ladies Hostel · Kothapet</Text>
                          <TagPill label={visitOnSite ? 'ON SITE' : `${Math.round(visitSecs / 60)} MIN`} tone="grn" />
                        </View>
                        <Text style={styles.tlSub}>
                          {visitOnSite
                            ? 'Checked in 12:41 · inside 200 m · drive 39 min'
                            : 'Checked out just now · place saved'}
                        </Text>
                        {visitOnSite ? (
                          <>
                            <Text style={styles.liveClock}>{fmtTimer(visitSecs)}</Text>
                            <View style={styles.btnRow2}>
                              <PrimaryButton
                                small
                                label="Log visit"
                                onPress={() => router.push('/(app)/leads')}
                                style={{ flex: 1 }}
                              />
                              <PrimaryButton
                                small
                                variant="outline"
                                label="Check out"
                                onPress={() => setVisitOnSite(false)}
                                style={{ flex: 1 }}
                              />
                            </View>
                          </>
                        ) : null}
                      </V101Card>
                    </View>

                    <View style={styles.tlRow}>
                      <Text style={styles.tlTime}>14:00</Text>
                      <View style={[styles.tlDot, { backgroundColor: Colors.blue }]} />
                      <V101Card accentLeft={Colors.blue} style={styles.tlCard}>
                        <Text style={styles.tlTitle}>Maryadha Ramana · Dilsukhnagar</Text>
                        <Text style={styles.tlSub}>Planned · 3.1 km · about 12 min</Text>
                      </V101Card>
                    </View>
                  </>
                ) : (
                  <>
                    <V101Card style={{ backgroundColor: Colors.cream }}>
                      <Text style={[styles.personName, { color: Colors.textMuted }]}>Off duty · location sharing stopped</Text>
                      <Text style={styles.personSub}>Day ended at 13:16 · report sent to your manager.</Text>
                    </V101Card>
                    <V101Card>
                      <KvRow label="Checked in → out" value="09:12 → 13:16" mono />
                      <KvRow label="Distance" value="21.4 km" mono />
                      <KvRow label="Travel time" value="1 h 40 m" mono />
                      <KvRow label="At customers" value={durText(141)} mono />
                      <KvRow label="Visits" value="3 of 5" mono last />
                    </V101Card>
                    <PrimaryButton label="Start my day" onPress={() => toggleFieldDuty(true)} />
                  </>
                )}
              </View>
            ) : null}

            {memTab === 'myday' ? (
              <View style={{ marginTop: 10 }}>
                {renderPersonDayView('ravi', true)}
              </View>
            ) : null}

            {memTab === 'setup' ? (
              <View style={{ marginTop: 10 }}>
                <Text style={styles.eyebrow}>One time · before your first day</Text>
                <Text style={styles.h1}>Let Grid log your visits</Text>
                <Text style={[styles.personSub, { marginBottom: 12 }]}>
                  Grid records your route and customer visits only while you are on duty — from Start my day to End my day.
                </Text>

                <V101Card style={{ paddingVertical: 4 }}>
                  {LOCATION_SETUP_SWITCHES.map((item, idx) => (
                    <View
                      key={item.key}
                      style={[
                        styles.switchRow,
                        idx === LOCATION_SETUP_SWITCHES.length - 1 && { borderBottomWidth: 0 },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.personName}>{item.title}</Text>
                        <Text style={styles.personSub}>{item.sub}</Text>
                      </View>
                      <Switch
                        value={!!setupSwitches[item.key]}
                        onValueChange={v => setSetupSwitches(s => ({ ...s, [item.key]: v }))}
                        trackColor={{ true: Colors.primary, false: Colors.border }}
                      />
                    </View>
                  ))}
                </V101Card>

                <Text style={[styles.personSub, { marginVertical: 10, textAlign: 'center' }]}>
                  {`${Object.values(setupSwitches).filter(v => !v).length} switches still off · turn all 4 on before starting duty`}
                </Text>
                <PrimaryButton
                  label="Save & continue"
                  onPress={() => {
                    const left = Object.values(setupSwitches).filter(v => !v).length;
                    Alert.alert('Saved', left ? `${left} permission(s) still off.` : 'All permissions ready for field duty.');
                    setMemTab('duty');
                  }}
                />
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 36 },
  chipRow: { flexDirection: 'row', gap: 6, marginBottom: 10, paddingVertical: 2 },
  heroBlock: { marginBottom: 10 },
  eyebrow: {
    fontFamily: FontFamily.semibold,
    fontSize: 10.5,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    color: Colors.textMuted,
  },
  h1: { fontFamily: FontFamily.bold, fontSize: 18, color: Colors.text, marginTop: 2 },
  tagRow: { flexDirection: 'row', gap: 6, marginTop: 6 },
  personTop: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  personName: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  personSub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 1 },
  sinceText: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 6 },
  stat3Row: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.md,
    padding: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  stat3Cell: { flex: 1, alignItems: 'center' },
  stat3Val: { fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.text },
  stat3Lab: { fontFamily: FontFamily.regular, fontSize: 10, color: Colors.textMuted },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  teamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  teamRowOn: { backgroundColor: '#F3F8F5', marginHorizontal: -6, paddingHorizontal: 6, borderRadius: 8 },
  kpiRow3: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  tileRow4: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  alertActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 6,
  },
  alertRowText: { fontFamily: FontFamily.medium, fontSize: 11.5, color: Colors.text, flex: 1 },
  miniBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.sm,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  miniBtnText: { fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.text },
  dayPill: {
    width: 48,
    paddingVertical: 6,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },
  dayPillOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  dayPillTop: { fontFamily: FontFamily.semibold, fontSize: 10, color: Colors.textMuted },
  dayPillNum: { fontFamily: FontFamily.bold, fontSize: 15, color: Colors.text },
  dayPillBot: { fontFamily: FontFamily.semibold, fontSize: 9, color: Colors.primary },
  btnRow2: { flexDirection: 'row', gap: 8, marginTop: 10 },
  btnRow3: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  replayBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  replaySteps: { flex: 1, flexDirection: 'row', gap: 4 },
  replayTick: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },
  replayTickOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  replayTickText: { fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.text },
  routeSummary: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted },
  tlRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 6 },
  tlTime: { width: 40, fontFamily: FontFamily.monoMedium, fontSize: 11, color: Colors.textMuted, paddingTop: 10 },
  tlDot: { width: 9, height: 9, borderRadius: 5, marginTop: 12 },
  tlCard: { flex: 1, marginBottom: 2 },
  tlTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  tlTitle: { fontFamily: FontFamily.bold, fontSize: 12.5, color: Colors.text, flex: 1 },
  tlSub: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  liveClock: {
    fontFamily: FontFamily.monoMedium,
    fontSize: 22,
    color: Colors.primary,
    marginTop: 6,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
});
