/**
 * V101 Management Dashboard & Member "My numbers" (`app/(app)/dashboard.tsx`).
 * Matches V101 `SCR.dash`: period chips, delta KPIs, Today ops tiles,
 * Pipeline by stage funnel, and Sales engineers leaderboard.
 */

import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../src/auth/store';
import { canManageTeam } from '../../src/auth/roles';
import { Colors, FontFamily, Radius } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import {
  AvatarCircle,
  BreadcrumbBar,
  FilterChip,
  PrimaryButton,
  SectionLabel,
  V101Card,
} from '../../src/components/v101/V101UI';
import { V101_PEOPLE, V101_TODAY, personForRole, useV101Store } from '../../src/v101/store';
import {
  DASH_RANGES,
  buildAnalyticsSnapshot,
  type AnalyticsRangeKey,
} from '../../src/v101/analyticsEngine';
import { usePreviewStore } from '../../src/mocks/preview-store';
import {
  DASHBOARD_RANGES,
  formatPeriodDescription,
  formatSavingCrore,
  getDashboard,
  sortTeamEngineers,
  type DashboardRangeKey,
  type TeamSortKey,
  type TrendMetric,
} from '../../src/services/dashboard';

function DeltaLine({ cur, prev }: { cur: number; prev?: number }) {
  if (prev == null) return <Text style={styles.deltaMuted}>no earlier period</Text>;
  if (prev === 0) return <Text style={styles.deltaMuted}>{cur ? 'up from 0' : 'none before'}</Text>;
  const pct = Math.round(((cur - prev) / prev) * 100);
  const up = pct >= 0;
  return (
    <Text style={[styles.deltaText, { color: up ? Colors.primary : Colors.red }]}>
      {`${up ? '▲' : '▼'} ${Math.abs(pct)}%`}
    </Text>
  );
}

function TrendDeltaLine({ metric }: { metric: TrendMetric }) {
  if (metric.previous === 0) {
    return <Text style={styles.deltaMuted}>{metric.value ? 'up from 0' : 'none before'}</Text>;
  }
  if (metric.percent == null) return <Text style={styles.deltaMuted}>no earlier period</Text>;
  const up = metric.percent >= 0;
  return (
    <Text style={[styles.deltaText, { color: up ? Colors.green : Colors.red }]}>
      {`${up ? '▲' : '▼'} ${Math.abs(metric.percent)} %`}
    </Text>
  );
}

const STAGES_BAR = ['New', 'Contacted', 'Qualified', 'Site survey', 'Proposal', 'Won'];
const TEAM_SORTS: Array<[TeamSortKey, string]> = [
  ['leads', 'Leads'],
  ['won', 'Won'],
  ['name', 'Name'],
  ['state', 'State'],
];

export default function DashboardScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  return __DEV__ && preview ? <PreviewDashboardScreen /> : <ServerDashboardScreen />;
}

function ServerDashboardScreen() {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role.key || 'MEMBER';
  const isManager = canManageTeam(roleKey);

  const [range, setRange] = useState<DashboardRangeKey>('6');
  const [teamSort, setTeamSort] = useState<TeamSortKey>('leads');
  const [pipeOpen, setPipeOpen] = useState(true);
  const [teamOpen, setTeamOpen] = useState(true);

  const query = useQuery({
    queryKey: ['dashboard', user?.id, range],
    queryFn: ({ signal }) => getDashboard(range, signal),
    enabled: !!user?.id,
  });

  const data = query.data?.data;
  const periodDesc = useMemo(
    () => (data ? formatPeriodDescription(data.period) : null),
    [data],
  );

  const stageRows = useMemo(() => {
    if (!data) return [];
    if (data.pipelineByStage.length > 0) return data.pipelineByStage;
    return STAGES_BAR.map(label => ({ id: label, name: label, count: 0 }));
  }, [data]);

  const maxStage = useMemo(
    () => Math.max(...stageRows.map(s => s.count), 1),
    [stageRows],
  );

  const sortedTeam = useMemo(
    () => (data ? sortTeamEngineers(data.team, teamSort) : []),
    [data, teamSort],
  );

  return (
    <View style={styles.screen}>
      <V101Header title="Dashboard" showBack showBell showAvatar onBack={() => router.back()} />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            tintColor={Colors.primary}
          />
        }
      >
        <BreadcrumbBar parts={['More', isManager ? 'Dashboard' : 'My numbers']} />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {DASHBOARD_RANGES.map(([key, lab]) => (
            <FilterChip
              key={key}
              label={lab}
              active={range === key}
              onPress={() => setRange(key)}
            />
          ))}
        </ScrollView>

        {periodDesc ? (
          <Text style={styles.rangeSub}>{`${periodDesc.title} · ${periodDesc.vs} — sales figures, pipeline conversion & team activity`}</Text>
        ) : (
          <Text style={styles.rangeSub}>Role-based figures for leads, pipeline, overdue tasks &amp; field attendance.</Text>
        )}

        {query.isPending ? (
          <View style={styles.stateCard}>
            <ActivityIndicator color={Colors.primary} />
            <Text style={[styles.deltaMuted, { marginTop: 8 }]}>Loading dashboard metrics…</Text>
          </View>
        ) : query.isError || !data ? (
          <View style={styles.stateCard}>
            <Text style={styles.engName}>Unable to load Dashboard</Text>
            <Text style={[styles.deltaMuted, { textAlign: 'center', marginTop: 4 }]}>
              {query.error instanceof Error ? query.error.message : 'Check your connection and try again.'}
            </Text>
            <View style={{ marginTop: 12, width: '100%' }}>
              <PrimaryButton label="Try again" small onPress={() => void query.refetch()} />
            </View>
          </View>
        ) : (
          <>
            {/* Sales KPI 2x2 Grid (matching Grid V101 view123) */}
            <View style={styles.kpiGrid}>
              <Pressable style={styles.kpiCard} onPress={() => router.push('/(app)/reports')}>
                <Text style={styles.kpiLabelUpper}>LEADS CREATED</Text>
                <Text style={styles.kpiVal}>{data.sales.leadsCreated.value}</Text>
                <TrendDeltaLine metric={data.sales.leadsCreated} />
              </Pressable>
              <Pressable style={styles.kpiCard} onPress={() => router.push('/(app)/reports')}>
                <Text style={styles.kpiLabelUpper}>PROPOSALS</Text>
                <Text style={styles.kpiVal}>{data.sales.proposalsSent.value}</Text>
                <TrendDeltaLine metric={data.sales.proposalsSent} />
              </Pressable>
              <Pressable style={styles.kpiCard} onPress={() => router.push('/(app)/reports')}>
                <Text style={styles.kpiLabelUpper}>WON</Text>
                <Text style={[styles.kpiVal, { color: Colors.primary }]}>{data.sales.won.value}</Text>
                <TrendDeltaLine metric={data.sales.won} />
              </Pressable>
              <Pressable style={styles.kpiCard} onPress={() => router.push('/(app)/reports')}>
                <Text style={styles.kpiLabelUpper}>SAVING / YR</Text>
                <Text style={styles.kpiVal}>{formatSavingCrore(data.sales.annualSaving.value)}</Text>
                <TrendDeltaLine metric={data.sales.annualSaving} />
              </Pressable>
            </View>

            {/* Today Operations */}
            <SectionLabel>Today</SectionLabel>
            <View style={styles.kpiGrid}>
              <Pressable style={styles.kpiCard} onPress={() => router.push('/(app)/tasks')}>
                <Text style={styles.kpiLabelUpper}>TASKS OVERDUE</Text>
                <Text style={[styles.kpiVal, data.operations.tasksOverdue.count > 0 && { color: Colors.red }]}>
                  {data.operations.tasksOverdue.count}
                </Text>
                <Text style={styles.deltaMuted}>tap to see</Text>
              </Pressable>
              <Pressable style={styles.kpiCard} onPress={() => router.push('/(app)/followups')}>
                <Text style={styles.kpiLabelUpper}>FOLLOW-UPS OVERDUE</Text>
                <Text style={[styles.kpiVal, data.operations.followUpsOverdue.count > 0 && { color: Colors.red }]}>
                  {data.operations.followUpsOverdue.count}
                </Text>
                <Text style={styles.deltaMuted}>tap to see</Text>
              </Pressable>
              <Pressable style={styles.kpiCard} onPress={() => router.push('/(app)/people')}>
                <Text style={styles.kpiLabelUpper}>CHECKED IN</Text>
                <Text style={styles.kpiVal}>
                  {`${data.operations.attendance.checkedIn}/${data.operations.attendance.total}`}
                </Text>
                <Text style={styles.deltaMuted}>{`${data.operations.attendance.late} late`}</Text>
              </Pressable>
              <Pressable style={styles.kpiCard} onPress={() => router.push('/(app)/leaves')}>
                <Text style={styles.kpiLabelUpper}>APPROVALS</Text>
                <Text style={[styles.kpiVal, data.operations.approvals.total > 0 && { color: Colors.amber }]}>
                  {data.operations.approvals.total}
                </Text>
                <Text style={styles.deltaMuted}>leave and appeals</Text>
              </Pressable>
            </View>

            {/* Pipeline by stage */}
            <Pressable style={styles.collapseHdr} onPress={() => setPipeOpen(v => !v)}>
              <Text style={styles.collapseTxt}>PIPELINE BY STAGE</Text>
              <Feather name={pipeOpen ? 'chevron-down' : 'chevron-right'} size={15} color={Colors.textMuted} />
            </Pressable>
            {pipeOpen ? (
              <V101Card>
                {stageRows.map(stage => {
                  const pct = stage.count > 0 ? Math.max(4, Math.round((stage.count / maxStage) * 100)) : 2;
                  return (
                    <View key={stage.id} style={styles.funnelRow}>
                      <Text style={styles.funnelLab} numberOfLines={1}>{stage.name}</Text>
                      <View style={styles.funnelTrack}>
                        <View style={[styles.funnelFill, { width: `${pct}%` }]} />
                      </View>
                      <Text style={styles.funnelVal}>{stage.count}</Text>
                    </View>
                  );
                })}
              </V101Card>
            ) : null}

            {/* Sales engineers (Manager / Admin only) */}
            {isManager ? (
              <>
                <Pressable style={styles.collapseHdr} onPress={() => setTeamOpen(v => !v)}>
                  <Text style={styles.collapseTxt}>SALES ENGINEERS</Text>
                  <Feather name={teamOpen ? 'chevron-down' : 'chevron-right'} size={15} color={Colors.textMuted} />
                </Pressable>
                {teamOpen ? (
                  <>
                    <View style={styles.sortRow}>
                      <Text style={styles.sortLbl}>Sort</Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                        {TEAM_SORTS.map(([key, lab]) => (
                          <FilterChip
                            key={key}
                            label={lab}
                            active={teamSort === key}
                            onPress={() => setTeamSort(key)}
                          />
                        ))}
                      </ScrollView>
                    </View>
                    {sortedTeam.length === 0 ? (
                      <V101Card>
                        <Text style={styles.deltaMuted}>No sales engineer activity recorded in this period.</Text>
                      </V101Card>
                    ) : (
                      <V101Card style={{ paddingVertical: 4 }}>
                        {sortedTeam.map((eng, idx) => (
                          <Pressable
                            key={eng.id}
                            style={[styles.engRow, idx === sortedTeam.length - 1 && { borderBottomWidth: 0 }]}
                            onPress={() => router.push({ pathname: '/(app)/profile', params: { id: eng.id, name: eng.name } })}
                          >
                            <AvatarCircle name={eng.name} size={32} color={Colors.primary} />
                            <View style={{ flex: 1 }}>
                              <Text style={styles.engName}>{eng.name}</Text>
                              <Text style={styles.engSub}>
                                {`${eng.state} · ${eng.leads} leads · ${eng.won} won${eng.visits ? ` · ${eng.visits} visits` : ''}`}
                              </Text>
                            </View>
                            <Feather name="chevron-right" size={16} color={Colors.textLight} />
                          </Pressable>
                        ))}
                      </V101Card>
                    )}
                  </>
                ) : null}
              </>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function PreviewDashboardScreen() {
  const user = useAuthStore(s => s.user);
  const roleKey = user?.role.key || 'MEMBER';
  const isManager = canManageTeam(user?.role?.key || 'MEMBER');
  const me = personForRole(roleKey);

  const { leads, tasks, leaves, absentUsers } = useV101Store();
  const [range, setRange] = useState<AnalyticsRangeKey>('6');

  const ownerFilter = !isManager ? me.n : 'all';
  const snap = useMemo(
    () => buildAnalyticsSnapshot({ range, stateFilter: 'all', ownerFilter, leads }),
    [range, ownerFilter, leads],
  );

  // Operational "Today" metrics
  const teamNames = useMemo(() => {
    if (roleKey === 'ADMIN') return V101_PEOPLE.map(p => p.n);
    return V101_PEOPLE.filter(p => p.n === me.n || p.to === me.n).map(p => p.n);
  }, [roleKey, me.n]);

  const tasksOverdue = useMemo(
    () => tasks.filter(t => t.col !== 'done' && !!t.due && t.due < V101_TODAY && teamNames.some(n => (t.a || '').includes(n))).length,
    [tasks, teamNames],
  );

  const followupsOverdue = useMemo(
    () => leads.filter(l => l.st !== 'Won' && l.st !== 'Lost' && !!l.fu && l.fu < V101_TODAY && teamNames.includes(l.owner)).length,
    [leads, teamNames],
  );

  const approvalsPending = useMemo(
    () =>
      leaves.filter(
        l =>
          (l.st === 'Pending' || l.st === 'Appealed') &&
          (roleKey === 'ADMIN' || l.ap === me.n),
      ).length,
    [leaves, roleKey, me.n],
  );

  const checkedInCount = useMemo(
    () =>
      teamNames.filter(n => !absentUsers[n] && n !== 'Naveen Kumar S' && n !== 'Amit Patil').length,
    [teamNames, absentUsers],
  );

  const maxReached = Math.max(snap.cur.reached[0], 1);

  return (
    <View style={styles.screen}>
      <V101Header title={isManager ? 'Dashboard' : 'My numbers'} showBack onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <BreadcrumbBar parts={['More', isManager ? 'Dashboard' : 'My numbers']} />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {DASH_RANGES.map(([key, lab]) => (
            <FilterChip
              key={key}
              label={lab}
              active={range === key}
              onPress={() => setRange(key)}
            />
          ))}
        </ScrollView>

        <Text style={styles.rangeSub}>{`${snap.desc.title} · ${snap.desc.vs} — sales figures, pipeline conversion & team activity`}</Text>

        {/* Sales KPI 2x2 Grid */}
        <View style={styles.kpiGrid}>
          <Pressable style={styles.kpiCard} onPress={() => router.push('/(app)/reports')}>
            <Text style={styles.kpiLabel}>Leads created</Text>
            <Text style={styles.kpiVal}>{snap.cur.created}</Text>
            <DeltaLine cur={snap.cur.created} prev={snap.prev.created} />
          </Pressable>
          <Pressable style={styles.kpiCard} onPress={() => router.push('/(app)/reports')}>
            <Text style={styles.kpiLabel}>Proposals</Text>
            <Text style={styles.kpiVal}>{snap.cur.proposals}</Text>
            <DeltaLine cur={snap.cur.proposals} prev={snap.prev.proposals} />
          </Pressable>
          <Pressable style={styles.kpiCard} onPress={() => router.push('/(app)/reports')}>
            <Text style={styles.kpiLabel}>Won</Text>
            <Text style={[styles.kpiVal, { color: Colors.primary }]}>{snap.cur.won}</Text>
            <DeltaLine cur={snap.cur.won} prev={snap.prev.won} />
          </Pressable>
          <Pressable style={styles.kpiCard} onPress={() => router.push('/(app)/reports')}>
            <Text style={styles.kpiLabel}>Saving / yr</Text>
            <Text style={styles.kpiVal}>{`₹${snap.cur.savingCr.toFixed(1)} Cr`}</Text>
            <DeltaLine cur={snap.cur.savingCr} prev={snap.prev.savingCr} />
          </Pressable>
        </View>

        {/* Today Operations */}
        <SectionLabel>Today</SectionLabel>
        <View style={styles.kpiGrid}>
          <Pressable style={styles.kpiCard} onPress={() => router.push('/(app)/tasks')}>
            <Text style={styles.kpiLabel}>Tasks overdue</Text>
            <Text style={[styles.kpiVal, tasksOverdue > 0 && { color: Colors.red }]}>{tasksOverdue}</Text>
            <Text style={styles.deltaMuted}>tap to see</Text>
          </Pressable>
          <Pressable style={styles.kpiCard} onPress={() => router.push('/(app)/followups')}>
            <Text style={styles.kpiLabel}>Follow-ups overdue</Text>
            <Text style={[styles.kpiVal, followupsOverdue > 0 && { color: Colors.red }]}>{followupsOverdue}</Text>
            <Text style={styles.deltaMuted}>tap to see</Text>
          </Pressable>
          <Pressable style={styles.kpiCard} onPress={() => router.push('/(app)/people')}>
            <Text style={styles.kpiLabel}>Checked in</Text>
            <Text style={styles.kpiVal}>{`${checkedInCount}/${teamNames.length}`}</Text>
            <Text style={styles.deltaMuted}>1 late today</Text>
          </Pressable>
          <Pressable style={styles.kpiCard} onPress={() => router.push('/(app)/leaves')}>
            <Text style={styles.kpiLabel}>Approvals</Text>
            <Text style={[styles.kpiVal, approvalsPending > 0 && { color: Colors.amber }]}>{approvalsPending}</Text>
            <Text style={styles.deltaMuted}>leave & appeals</Text>
          </Pressable>
        </View>

        {/* Pipeline by stage */}
        <SectionLabel right="tap Reports ›">Pipeline by stage</SectionLabel>
        <V101Card>
          {STAGES_BAR.map((label, idx) => {
            const val = snap.cur.reached[idx] || 0;
            const pct = Math.max(4, Math.round((val / maxReached) * 100));
            return (
              <View key={label} style={styles.funnelRow}>
                <Text style={styles.funnelLab}>{label}</Text>
                <View style={styles.funnelTrack}>
                  <View style={[styles.funnelFill, { width: `${pct}%` }]} />
                </View>
                <Text style={styles.funnelVal}>{val}</Text>
              </View>
            );
          })}
        </V101Card>

        {/* Sales engineers */}
        {isManager ? (
          <>
            <SectionLabel>Sales engineers</SectionLabel>
            <V101Card style={{ paddingVertical: 4 }}>
              {snap.engineers.map((eng, idx) => (
                <Pressable
                  key={eng.name}
                  style={[styles.engRow, idx === snap.engineers.length - 1 && { borderBottomWidth: 0 }]}
                  onPress={() => router.push({ pathname: '/(app)/profile', params: { name: eng.name } })}
                >
                  <AvatarCircle name={eng.name} size={32} color={Colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.engName}>{eng.name}</Text>
                    <Text style={styles.engSub}>{`${eng.state} · ${eng.created} leads · ${eng.won} won · ${eng.visits} visits`}</Text>
                  </View>
                  <Feather name="chevron-right" size={16} color={Colors.textLight} />
                </Pressable>
              ))}
            </V101Card>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 36 },
  chipRow: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  rangeSub: { fontFamily: FontFamily.medium, fontSize: 11.5, color: Colors.textMuted, marginBottom: 10 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  kpiCard: {
    width: '48.5%',
    backgroundColor: Colors.creamWarm,
    borderRadius: 14,
    borderWidth: 0,
    paddingVertical: 9,
    paddingHorizontal: 10,
  },
  kpiLabel: { fontFamily: FontFamily.semibold, fontSize: 10.5, color: Colors.textMuted },
  kpiLabelUpper: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    letterSpacing: 0.45,
    textTransform: 'uppercase',
    color: Colors.textMuted,
  },
  kpiVal: { fontFamily: FontFamily.extraBold, fontSize: 19, letterSpacing: -0.3, color: Colors.text, marginTop: 2 },
  stateCard: {
    backgroundColor: Colors.cream,
    borderRadius: 16,
    borderWidth: 0,
    padding: 18,
    alignItems: 'center',
    marginTop: 8,
  },
  collapseHdr: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    marginBottom: 8,
  },
  collapseTxt: {
    fontFamily: FontFamily.bold,
    fontSize: 10.5,
    letterSpacing: 0.7,
    color: Colors.textMuted,
  },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  sortLbl: {
    fontFamily: FontFamily.medium,
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  deltaText: { fontFamily: FontFamily.bold, fontSize: 11, marginTop: 2 },
  deltaMuted: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  funnelRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  funnelLab: { width: 78, fontFamily: FontFamily.medium, fontSize: 11.5, color: Colors.text },
  funnelTrack: {
    flex: 1,
    height: 10,
    backgroundColor: Colors.primarySoft,
    borderRadius: 6,
    overflow: 'hidden',
  },
  funnelFill: { height: '100%', backgroundColor: Colors.primary, borderRadius: 6 },
  funnelVal: { width: 28, textAlign: 'right', fontFamily: FontFamily.bold, fontSize: 12, color: Colors.text },
  engRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  engName: { fontFamily: FontFamily.bold, fontSize: 13, color: Colors.text },
  engSub: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.textMuted, marginTop: 1 },
});
