/**
 * V101 Reports & Analytics (`app/(app)/reports.tsx`).
 * Implements all 4 phone analytics views (Overview, Pipeline, Field, Vendors)
 * plus the complete 17-Report Library with Period chips, Filters, Breakdowns,
 * Sortable Rows, and Excel/PDF exports (`reportsEngine.ts`).
 */

import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import Svg, { Circle, Line, Path, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { Feather } from '@expo/vector-icons';
import { useAuthStore } from '../../src/auth/store';
import { Colors, FontFamily, Radius } from '../../src/components/theme';
import { V101Header } from '../../src/components/v101/V101Header';
import { PickerSheet } from '../../src/components/v101/V101Sheets';
import {
  BreadcrumbBar,
  FilterChip,
  KvRow,
  PrimaryButton,
  SearchBar,
  SectionLabel,
  SegmentedTabs,
  TagPill,
  V101Card,
} from '../../src/components/v101/V101UI';
import { useV101Store } from '../../src/v101/store';
import {
  DASH_RANGES,
  buildAnalyticsSnapshot,
  type AnalyticsRangeKey,
} from '../../src/v101/analyticsEngine';
import {
  ALL_REPORTS,
  REPORT_PERIODS,
  computeBreakdown,
  evalReportKpi,
  filterReportRows,
  fmtReportValue,
  type ReportPeriodKey,
  type V101ReportDef,
} from '../../src/v101/reportsEngine';

import { ReportFilters } from '../../src/components/v101/ReportFilters';
import { loadReport } from '../../src/v101/reportSource';
import { exportTables } from '../../src/lib/exportTables';
import type { Table } from '../../src/v101/documents';

type ReportsTab = 'overview' | 'pipeline' | 'field' | 'vendors' | 'library';

const VENDORS_BY_CAT: Array<[string, number]> = [
  ['Filters & strainers', 7],
  ['Valves & actuators', 6],
  ['Burners & trains', 5],
  ['Manifolds & LOT', 4],
  ['Vaporisers', 3],
  ['Detection & safety', 3],
  ['Civil & fabrication', 2],
  ['Pipes & fittings', 2],
];

const QUOTE_SPREAD: Array<[string, number, string]> = [
  ['Gas Filter DN50 (Madas)', 18, '+18% above L1'],
  ['Shut-off Valve 1"', 14, '+14% above L1'],
  ['NRV Check Valve', 11, '+11% above L1'],
  ['Pressure Gauge 0-4 bar', 9, '+9% above L1'],
  ['Burner Control Box', 7, '+7% above L1'],
];

const DAYS_HEADER = ['8-10', '10-12', '12-2', '2-4', '4-6'];
const DAYS_ROWS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function ReportsScreen() {
  const user = useAuthStore(s => s.user);
  const isAdmin = user?.role.key === 'ADMIN';
  const { leads } = useV101Store();

  const [tab, setTab] = useState<ReportsTab>('overview');
  const [range, setRange] = useState<AnalyticsRangeKey>('6');
  const [stateFilter, setStateFilter] = useState<string>('all');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [chartMode, setChartMode] = useState<'chart' | 'table'>('chart');

  // Filter pickers
  const [pickerKind, setPickerKind] = useState<'range' | 'state' | 'owner' | null>(null);

  // Drilldown modal for analytics KPI tiles / bars
  const [drillTitle, setDrillTitle] = useState<string | null>(null);
  const [drillLeadIds, setDrillLeadIds] = useState<string[]>([]);

  // 17 Reports Library state
  const [loadingReport, setLoadingReport] = useState<number | null>(null);
  const [repSearch, setRepSearch] = useState('');
  const [openReport, setOpenReport] = useState<V101ReportDef | null>(null);
  const [repPeriod, setRepPeriod] = useState<ReportPeriodKey>('all');
  const [repFilters, setRepFilters] = useState<Record<string, string>>({});

  const snap = useMemo(
    () => buildAnalyticsSnapshot({ range, stateFilter, ownerFilter, leads }),
    [range, stateFilter, ownerFilter, leads],
  );

  const openDrill = (title: string, items: typeof snap.curCreated) => {
    setDrillTitle(title);
    setDrillLeadIds(items.map(l => l.id));
  };

  const drillLeads = useMemo(
    () => leads.filter(l => drillLeadIds.includes(l.id)),
    [leads, drillLeadIds],
  );

  // Filtered reports library
  const filteredReports = useMemo(() => {
    const q = repSearch.trim().toLowerCase();
    return ALL_REPORTS.filter(r => !q || `${r.no} ${r.title} ${r.sub}`.toLowerCase().includes(q));
  }, [repSearch]);

  const openRepRows = useMemo(
    () => (openReport ? filterReportRows(openReport, repPeriod, repFilters) : []),
    [openReport, repPeriod, repFilters],
  );

  // Helper bar list renderer
  const renderBarList = (items: Array<{ label: string; value: number; em?: string; color?: string }>, totalOverride?: number) => {
    const mx = totalOverride || Math.max(...items.map(i => i.value), 1);
    if (!items.length) return <Text style={styles.emptyText}>Nothing recorded in this range.</Text>;
    return items.map(it => (
      <View key={it.label} style={styles.barItem}>
        <View style={styles.barTop}>
          <Text style={styles.barLab}>
            {it.label}
            {it.em ? <Text style={styles.barEm}>{` · ${it.em}`}</Text> : null}
          </Text>
          <Text style={styles.barVal}>{it.value}</Text>
        </View>
        <View style={styles.barTrack}>
          <View
            style={[
              styles.barFill,
              { width: `${Math.max(4, Math.round((it.value / mx) * 100))}%`, backgroundColor: it.color || Colors.primary },
            ]}
          />
        </View>
      </View>
    ));
  };

  const [showExport, setShowExport] = useState(false);
  function snapshotTables(): Table[] {
    const summary = {
      title: [snap.desc.title, stateFilter, ownerFilter].join(' · '),
      columns: ['Metric', 'Current', 'Previous'],
      rows: [['Leads created',snap.cur.created,snap.prev.created],['Proposals',snap.cur.proposals,snap.prev.proposals],
        ['Won',snap.cur.won,snap.prev.won],['Win rate (%)',snap.cur.winRate,snap.prev.winRate],
        ['Saving (Cr)',snap.cur.savingCr,snap.prev.savingCr],['Visits',snap.cur.visits,snap.prev.visits],
        ['Days to proposal',snap.cur.avgTtp,null]]
    };
    if (tab === 'library') return [{title:'Report library', columns:['Report','Details'], rows:filteredReports.map(r=>[r.title,r.sub])}];
    if (tab === 'vendors') return [
      {title:'Vendors by category', columns:['Category','Vendors'],rows:VENDORS_BY_CAT},
      {title:'Quote spread',columns:['Item','Spread (%)','Comparison'],rows:QUOTE_SPREAD}];
    if (tab === 'field') return [summary,
      {title:'Visits',columns:['Engineer','Visits'],rows:snap.visitsByEng.map(([k,v])=>[k,v])},
      {title:'Visit times',columns:['Day',...DAYS_HEADER],rows:snap.heatMatrix.map((r,i)=>[DAYS_ROWS[i],...r])}];
    if (tab === 'pipeline') return [summary,
      {title:'Fuel',columns:['Fuel','Count'],rows:snap.fuelBreakdown.map(([k,v])=>[k,v])},
      {title:'Plant types',columns:['Plant','Count'],rows:snap.plantBreakdown.map(([k,v])=>[k,v])},
      {title:'Sources',columns:['Source','Count'],rows:snap.srcBreakdown.map(s=>[s.label,s.value])},
      {title:'Savings by stage',columns:['Stage','Savings (Cr)'],rows:snap.savingByStage.map(s=>[s.fullLabel,s.value])}];
    return [summary, {title:'Trend', columns:['Period','Created','Won','Visits'],rows:snap.series.map(s=>[s.label,s.created,s.won,s.visits])}];
  }
  function exportReport(report: V101ReportDef, format: 'pdf' | 'xlsx') {
    const cols = report.cols.filter(c => c[3] > 0);
    const indexes = cols.map(c => report.ix?.[c[0]] ?? report.cols.indexOf(c));
    void exportTables([{title: report.title, columns: cols.map(c=>c[1]),
      rows: openRepRows.map(row=>indexes.map(i=>row[i] ?? null))}],format);
  }

  return (
    <View style={styles.screen}>
      <V101Header
        title="Reports & analytics"
        showBack
        onBack={() => router.back()}
        rightText="Export"
        onRightText={() => setShowExport(true)}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <BreadcrumbBar parts={['More', 'Reports & analytics']} />

        <SegmentedTabs<ReportsTab>
          small
          value={tab}
          onChange={setTab}
          options={[
            { key: 'overview', label: 'Overview' },
            { key: 'pipeline', label: 'Pipeline' },
            { key: 'field', label: 'Field' },
            { key: 'vendors', label: 'Vendors' },
            { key: 'library', label: '17 Rpts' },
          ]}
        />

        {/* Shared Filter Bar (for Overview, Pipeline, Field) */}
        {tab !== 'vendors' && tab !== 'library' ? (
          <View style={styles.filterBox}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable style={styles.selectPill} onPress={() => setPickerKind('range')}>
                <Text style={styles.selectSmall}>Date range</Text>
                <Text style={styles.selectVal}>{DASH_RANGES.find(x => x[0] === range)?.[1] || '6 mo'}</Text>
              </Pressable>
              <Pressable style={styles.selectPill} onPress={() => setPickerKind('state')}>
                <Text style={styles.selectSmall}>State</Text>
                <Text style={styles.selectVal}>{stateFilter === 'all' ? 'All states' : stateFilter}</Text>
              </Pressable>
            </View>
            <Pressable style={[styles.selectPill, { marginTop: 6 }]} onPress={() => setPickerKind('owner')}>
              <Text style={styles.selectSmall}>Sales engineer</Text>
              <Text style={styles.selectVal}>{ownerFilter === 'all' ? 'All engineers' : ownerFilter}</Text>
            </Pressable>
          </View>
        ) : null}

        {/* ── TAB 1: OVERVIEW ───────────────────────────────────────────────── */}
        {tab === 'overview' ? (
          <View>
            <View style={styles.tileGrid}>
              <Pressable style={styles.kpiTile} onPress={() => openDrill('Leads created', snap.curCreated)}>
                <Text style={styles.tileLab}>Leads created</Text>
                <Text style={styles.tileVal}>{snap.cur.created}</Text>
                <Text style={styles.tileSub}>{`vs prev: ${snap.prev.created}`}</Text>
              </Pressable>
              <Pressable style={styles.kpiTile} onPress={() => openDrill('Proposals sent', snap.curProp)}>
                <Text style={styles.tileLab}>Proposals sent</Text>
                <Text style={styles.tileVal}>{snap.cur.proposals}</Text>
                <Text style={styles.tileSub}>{`vs prev: ${snap.prev.proposals}`}</Text>
              </Pressable>
              <Pressable style={styles.kpiTile} onPress={() => openDrill('Won deals', snap.curWon)}>
                <Text style={styles.tileLab}>Won</Text>
                <Text style={[styles.tileVal, { color: Colors.primary }]}>{snap.cur.won}</Text>
                <Text style={styles.tileSub}>{`vs prev: ${snap.prev.won}`}</Text>
              </Pressable>
              <Pressable style={styles.kpiTile} onPress={() => openDrill('Proposals for win rate', snap.curProp)}>
                <Text style={styles.tileLab}>Win rate</Text>
                <Text style={styles.tileVal}>{`${snap.cur.winRate} %`}</Text>
                <Text style={styles.tileSub}>{`prev: ${snap.prev.winRate} %`}</Text>
              </Pressable>
              <View style={styles.kpiTile}>
                <Text style={styles.tileLab}>Saving pipeline / yr</Text>
                <Text style={styles.tileVal}>{`₹${snap.cur.savingCr.toFixed(1)} Cr`}</Text>
                <Text style={styles.tileSub}>Est. customer saving</Text>
              </View>
              <View style={styles.kpiTile}>
                <Text style={styles.tileLab}>Visits</Text>
                <Text style={styles.tileVal}>{snap.cur.visits}</Text>
                <Text style={styles.tileSub}>{`prev: ${snap.prev.visits}`}</Text>
              </View>
              <View style={[styles.kpiTile, { width: '100%' }]}>
                <Text style={styles.tileLab}>Days to proposal</Text>
                <Text style={styles.tileVal}>{`${snap.cur.avgTtp} d`}</Text>
                <Text style={styles.tileSub}>average, new → proposal</Text>
              </View>
            </View>

            <V101Card>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>{`Leads created and won, by ${snap.unit}`}</Text>
                <View style={styles.togglePill}>
                  <Pressable
                    style={[styles.toggleBtn, chartMode === 'chart' && styles.toggleOn]}
                    onPress={() => setChartMode('chart')}
                  >
                    <Text style={[styles.toggleText, chartMode === 'chart' && { color: Colors.primary }]}>Chart</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.toggleBtn, chartMode === 'table' && styles.toggleOn]}
                    onPress={() => setChartMode('table')}
                  >
                    <Text style={[styles.toggleText, chartMode === 'table' && { color: Colors.primary }]}>Table</Text>
                  </Pressable>
                </View>
              </View>
              <Text style={styles.cardSub}>Won leads are the accent; leads created is the context line</Text>

              {chartMode === 'chart' ? (
                <View style={{ marginTop: 8 }}>
                  <Svg viewBox="0 0 260 120" width="100%" height={140}>
                    {(() => {
                      const list = snap.series.length ? snap.series : [{ label: 'Now', created: 0, won: 0, visits: 0 }];
                      const max = Math.max(...list.map(x => Math.max(x.created, x.won)), 4);
                      const L = 26;
                      const R = 14;
                      const T = 10;
                      const ih = 86;
                      const W = 260;
                      const xOf = (i: number) =>
                        L + (list.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (list.length - 1));
                      const yOf = (v: number) => T + ih - (v / max) * ih;
                      const pCreated = list.map((s, i) => `${xOf(i)},${yOf(s.created)}`).join(' ');
                      const pWon = list.map((s, i) => `${xOf(i)},${yOf(s.won)}`).join(' ');
                      return (
                        <>
                          {[0, 0.5, 1].map(f => (
                            <React.Fragment key={f}>
                              <Line x1={L} x2={W - R} y1={T + ih - f * ih} y2={T + ih - f * ih} stroke="#E7EAE9" />
                              <SvgText x={L - 4} y={T + ih - f * ih + 3} fontSize="8" fill="#66756D" textAnchor="end">
                                {Math.round(max * f)}
                              </SvgText>
                            </React.Fragment>
                          ))}
                          <Polyline points={pCreated} fill="none" stroke="#9AA7A0" strokeWidth="2" />
                          <Polyline points={pWon} fill="none" stroke={Colors.primary} strokeWidth="2.5" />
                          {list.map((s, i) =>
                            i === 0 || i === list.length - 1 || i === Math.floor(list.length / 2) ? (
                              <SvgText key={s.label + i} x={xOf(i)} y={114} fontSize="8" fill="#66756D" textAnchor="middle">
                                {s.label}
                              </SvgText>
                            ) : null,
                          )}
                          <Circle cx={xOf(list.length - 1)} cy={yOf(list[list.length - 1].won)} r="3.5" fill={Colors.primary} />
                        </>
                      );
                    })()}
                  </Svg>
                  <View style={styles.legendRow}>
                    <Text style={styles.legendItem}>● Leads created (grey)</Text>
                    <Text style={[styles.legendItem, { color: Colors.primary }]}>● Won (forest)</Text>
                  </View>
                </View>
              ) : (
                <View style={{ marginTop: 8 }}>
                  {snap.series.map(s => (
                    <KvRow key={s.label} label={s.label} value={`${s.created} created · ${s.won} won`} mono />
                  ))}
                </View>
              )}
            </V101Card>
          </View>
        ) : null}

        {/* ── TAB 2: PIPELINE ───────────────────────────────────────────────── */}
        {tab === 'pipeline' ? (
          <View>
            <V101Card>
              <Text style={styles.cardTitle}>Pipeline funnel</Text>
              <Text style={styles.cardSub}>Leads that reached each stage, and the drop from the stage before</Text>
              {renderBarList(
                ['New', 'Contacted', 'Qualified', 'Site survey', 'Proposal & negotiation', 'Won'].map((label, idx) => ({
                  label,
                  value: snap.cur.reached[idx],
                  em: idx > 0 ? `${Math.round((snap.cur.reached[idx] / Math.max(1, snap.cur.reached[idx - 1])) * 100)} %` : '',
                })),
              )}
            </V101Card>

            <V101Card>
              <Text style={styles.cardTitle}>Leads by current fuel</Text>
              <Text style={styles.cardSub}>Which fuel switch is most common</Text>
              {renderBarList(snap.fuelBreakdown.map(([label, value]) => ({ label, value })))}
            </V101Card>

            <V101Card>
              <Text style={styles.cardTitle}>Leads by plant type</Text>
              <Text style={styles.cardSub}>Top industrial & commercial applications</Text>
              {renderBarList(snap.plantBreakdown.map(([label, value]) => ({ label, value })))}
            </V101Card>

            <V101Card>
              <Text style={styles.cardTitle}>Leads by source</Text>
              <View style={styles.stackedBar}>
                {snap.srcBreakdown.map(s => (
                  <View key={s.label} style={{ flex: s.value, backgroundColor: s.color }} />
                ))}
              </View>
              {snap.srcBreakdown.map(s => (
                <KvRow key={s.label} label={`● ${s.label}`} value={s.value} mono />
              ))}
            </V101Card>

            <V101Card>
              <Text style={styles.cardTitle}>Customer saving by stage (₹ Cr / yr)</Text>
              <View style={{ marginTop: 8 }}>
                {renderBarList(
                  snap.savingByStage.map(s => ({ label: s.fullLabel, value: Math.round(s.value * 100) })),
                )}
              </View>
            </V101Card>
          </View>
        ) : null}

        {/* ── TAB 3: FIELD ──────────────────────────────────────────────────── */}
        {tab === 'field' ? (
          <View>
            <V101Card>
              <Text style={styles.cardTitle}>{`Visits per ${snap.unit}`}</Text>
              <Text style={styles.cardSub}>Site visits and online meetings recorded in Field Activity</Text>
              <Svg viewBox="0 0 260 116" width="100%" height={135}>
                {(() => {
                  const list = snap.series.slice(-8);
                  const mx = Math.max(...list.map(x => x.visits), 1);
                  const L = 24;
                  const W = 252;
                  const slot = (W - L) / Math.max(list.length, 1);
                  const bw = Math.min(20, slot * 0.65);
                  return list.map((s, i) => {
                    const h = (s.visits / mx) * 80;
                    const x = L + i * slot + (slot - bw) / 2;
                    const y = 92 - h;
                    return (
                      <React.Fragment key={s.label + i}>
                        <Rect x={x} y={y} width={bw} height={h} rx="3" fill={Colors.primary} />
                        <SvgText x={x + bw / 2} y={108} fontSize="7.5" fill="#66756D" textAnchor="middle">
                          {s.label.slice(0, 6)}
                        </SvgText>
                      </React.Fragment>
                    );
                  });
                })()}
              </Svg>
            </V101Card>

            <V101Card>
              <Text style={styles.cardTitle}>Visits by engineer</Text>
              <Text style={styles.cardSub}>Share verified within 200 m site radius</Text>
              {renderBarList(snap.visitsByEng.map(([label, value]) => ({ label, value, em: '92% in radius' })))}
            </V101Card>

            <V101Card>
              <Text style={styles.cardTitle}>When visits happen</Text>
              <Text style={styles.cardSub}>Day of week vs 2-hour slot</Text>
              <View style={styles.heatGrid}>
                <View style={styles.heatRow}>
                  <Text style={styles.heatCorner} />
                  {DAYS_HEADER.map(b => (
                    <Text key={b} style={styles.heatColHead}>{b}</Text>
                  ))}
                </View>
                {DAYS_ROWS.map((d, ri) => (
                  <View key={d} style={styles.heatRow}>
                    <Text style={styles.heatRowLab}>{d}</Text>
                    {snap.heatMatrix[ri].map((val, ci) => {
                      const mx = Math.max(...snap.heatMatrix.flat(), 1);
                      const shade = val === 0 ? '#EBF1ED' : val / mx > 0.65 ? Colors.primary : val / mx > 0.35 ? '#6BA587' : '#C3DCCF';
                      const fg = val / mx > 0.65 ? '#FFF' : Colors.text;
                      return (
                        <View key={ci} style={[styles.heatCell, { backgroundColor: shade }]}>
                          <Text style={[styles.heatCellTxt, { color: fg }]}>{val}</Text>
                        </View>
                      );
                    })}
                  </View>
                ))}
              </View>
            </V101Card>
          </View>
        ) : null}

        {/* ── TAB 4: VENDORS & PROCUREMENT ──────────────────────────────────── */}
        {tab === 'vendors' ? (
          <View>
            <V101Card>
              <Text style={styles.cardTitle}>Vendors by item category</Text>
              <Text style={styles.cardSub}>Active vendors that supply each category — top 8</Text>
              {renderBarList(VENDORS_BY_CAT.map(([label, value]) => ({ label, value })))}
            </V101Card>

            <V101Card highlight>
              <Text style={styles.cardTitle}>BOQ coverage</Text>
              <Text style={styles.cardSub}>Heads of the standard BOQ with an active vendor</Text>
              <Text style={[styles.tileVal, { marginTop: 4 }]}>9 / 13</Text>
              <Text style={styles.cardSub}>
                Without an active vendor: Thermal insulation · Instrumentation & telemetry · Civil & foundation · Commissioning gases.
              </Text>
            </V101Card>

            <V101Card>
              <Text style={styles.cardTitle}>Price spread between quotes</Text>
              <Text style={styles.cardSub}>How far the highest quote sits above L1</Text>
              {renderBarList(QUOTE_SPREAD.map(([label, value, em]) => ({ label, value, em, color: Colors.amber })), 25)}
            </V101Card>
          </View>
        ) : null}

        {/* ── TAB 5: ALL 17 REPORTS LIBRARY ────────────────────────────────── */}
        {tab === 'library' ? (
          <View>
            <Text style={styles.cardSub}>
              Tap any of the 17 reports to open its period selector, filters, KPI figures, breakdowns, and rows.
            </Text>
            <SearchBar value={repSearch} onChangeText={setRepSearch} placeholder="Search report number or title…" />
            <V101Card style={{ paddingVertical: 4 }}>
              {filteredReports.map((rep, idx) => (
                <Pressable
                  key={rep.no}
                  style={[styles.repRow, idx === filteredReports.length - 1 && { borderBottomWidth: 0 }]}
                  onPress={() => {
                    if (rep.no === 17 && !isAdmin) {
                      Alert.alert('Admin Only', 'Report 17 (Audit & Trash log) is restricted to Admin users.');
                      return;
                    }
                    setRepPeriod('all');
                    setRepFilters({});
                    if (loadingReport !== null) return;
                    setLoadingReport(rep.no);
                    const token = useAuthStore.getState().accessToken;
                    void loadReport(rep, token).then(result => {
                      if (token === useAuthStore.getState().accessToken) setOpenReport(result);
                    }).catch(e=>Alert.alert('Report unavailable',e.message)).finally(()=>setLoadingReport(null));
                  }}
                >
                  <View style={styles.repNumBox}>
                    <Text style={styles.repNum}>{String(rep.no).padStart(2, '0')}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.barLab}>{rep.title}</Text>
                    <Text style={styles.cardSub} numberOfLines={1}>{`${rep.rows.length} rows · ${rep.sub}`}</Text>
                  </View>
                  <Text style={styles.openLink}>{loadingReport===rep.no?'Loading…':'Open ›'}</Text>
                </Pressable>
              ))}
            </V101Card>
          </View>
        ) : null}
      </ScrollView>

      {/* Pickers */}
      <Modal transparent visible={showExport} animationType="slide" onRequestClose={()=>setShowExport(false)}>
        <Pressable style={{ flex:1, backgroundColor:'#14201B55' }} onPress={()=>setShowExport(false)} accessibilityLabel="Close export" />
        <View style={{ backgroundColor:'white', padding:20, paddingBottom:36, gap:12 }}>
          <Text style={styles.modalTitle}>Export</Text>
          {(['xlsx','pdf'] as const).map(format=>(
            <Pressable key={format} style={styles.repRow} onPress={()=>{
              setShowExport(false);
              const data = snapshotTables();
              setTimeout(()=>void exportTables(data,format),350);
            }}>
              <Feather name={format==='pdf'?'file-text':'grid'} size={22} color={Colors.primary} />
              <View style={{flex:1,marginLeft:12}}>
                <Text style={styles.cardTitle}>{format==='pdf'?'PDF':'Excel (.xlsx)'}</Text>
                <Text style={styles.cardSub}>{format==='pdf'?'Print or share this segment':'One sheet per table · share or save'}</Text>
              </View>
              <Feather name="share" size={18} color={Colors.primary}/>
            </Pressable>
          ))}
          <PrimaryButton label="Cancel" variant="outline" onPress={()=>setShowExport(false)} />
        </View>
      </Modal>
      <PickerSheet
        visible={pickerKind === 'range'}
        title="Select date range"
        selected={range}
        options={DASH_RANGES.map(([k, lab]) => ({ value: k, label: lab }))}
        onSelect={v => setRange(v as AnalyticsRangeKey)}
        onClose={() => setPickerKind(null)}
      />
      <PickerSheet
        visible={pickerKind === 'state'}
        title="Filter by state"
        selected={stateFilter}
        options={[{ value: 'all', label: 'All states' }, ...snap.statesList.map((s: string) => ({ value: s, label: s }))]}
        onSelect={setStateFilter}
        onClose={() => setPickerKind(null)}
      />
      <PickerSheet
        visible={pickerKind === 'owner'}
        title="Filter by sales engineer"
        selected={ownerFilter}
        options={[{ value: 'all', label: 'All engineers' }, ...snap.ownersList.map(o => ({ value: o, label: o }))]}
        onSelect={setOwnerFilter}
        onClose={() => setPickerKind(null)}
      />

      {/* Analytics KPI Drilldown Modal */}
      <Modal visible={!!drillTitle} animationType="slide" onRequestClose={() => setDrillTitle(null)}>
        <View style={styles.screen}>
          <V101Header title={drillTitle || 'Leads'} showBack onBack={() => setDrillTitle(null)} />
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <Text style={styles.cardSub}>{`${drillLeads.length} matching records`}</Text>
            {drillLeads.map(l => (
              <Pressable
                key={l.id}
                onPress={() => {
                  setDrillTitle(null);
                  const seg = l.seg === 'retail' ? 'retail' : l.seg === 'teaas' ? 'teaas' : 'industrial';
                  router.push(`/(app)/leads/${seg}/${l.id}`);
                }}
              >
                <V101Card>
                  <View style={styles.rowBetween}>
                    <Text style={styles.barLab}>{l.n}</Text>
                    <TagPill label={l.st} tone="grn" />
                  </View>
                  <Text style={styles.cardSub}>{`${l.id} · ${l.owner} · ${l.state}`}</Text>
                </V101Card>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>

      {/* Interactive Report Viewer Modal (for all 17 reports) */}
      <Modal visible={!!openReport} animationType="slide" onRequestClose={() => setOpenReport(null)}>
        {openReport ? (
          <View style={styles.screen}>
            <V101Header title={`Report ${String(openReport.no).padStart(2, '0')}`} showBack onBack={() => setOpenReport(null)} />
            <ScrollView contentContainerStyle={styles.scrollContent}>
              <Text style={styles.modalTitle}>{openReport.title}</Text>
              <Text style={styles.cardSub}>{openReport.sub}</Text>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginVertical: 10 }}>
                {REPORT_PERIODS.map(([k, lab]) => (
                  <FilterChip
                    key={k}
                    label={lab}
                    active={repPeriod === k}
                    onPress={() => setRepPeriod(k)}
                  />
                ))}
              </ScrollView>

              <ReportFilters report={openReport} values={repFilters} onChange={setRepFilters}/>
              <Text style={styles.cardSub}>
                {`${openRepRows.length} of ${openReport.rows.length} rows`}
              </Text>

              <View style={{ flexDirection: 'row', gap: 8, marginVertical: 10 }}>
                <PrimaryButton
                  small
                  label="Excel (.xlsx)"
                  onPress={() => exportReport(openReport, "xlsx")}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  small
                  variant="outline"
                  label="PDF"
                  onPress={() => exportReport(openReport, "pdf")}
                  style={{ flex: 1 }}
                />
              </View>

              {/* KPIs */}
              <View style={styles.tileGrid}>
                {openReport.kpis.map(k => (
                  <View key={k.label} style={styles.kpiTile}>
                    <Text style={styles.tileLab}>{k.label}</Text>
                    <Text style={styles.tileVal}>{fmtReportValue(evalReportKpi(openReport, openRepRows, k), k.fmt)}</Text>
                  </View>
                ))}
              </View>

              {/* Breakdowns */}
              {openReport.breakdowns.map(b => {
                const bd = computeBreakdown(openReport, openRepRows, b);
                if (!bd.cats.length) return null;
                return (
                  <V101Card key={b.title}>
                    <Text style={styles.cardTitle}>{b.title}</Text>
                    {renderBarList(
                      bd.cats.slice(0, 8).map(c => ({ label: c.cat, value: Math.round(c.tot * 10) / 10 })),
                    )}
                  </V101Card>
                );
              })}

              {/* Rows preview */}
              <SectionLabel right="showing up to 25">Rows</SectionLabel>
              <V101Card style={{ paddingVertical: 4 }}>
                {openRepRows.slice(0, 25).map((row, idx) => {
                  const visCols = openReport.cols.filter(c => c[3] > 0);
                  const first = fmtReportValue(row[openReport.ix?.[visCols[0]?.[0] || ''] ?? 0], visCols[0]?.[2]);
                  const second = fmtReportValue(row[openReport.ix?.[visCols[1]?.[0] || ''] ?? 1], visCols[1]?.[2]);
                  const rest = visCols
                    .slice(2, 5)
                    .map(c => fmtReportValue(row[openReport.ix?.[c[0]] ?? 0], c[2]))
                    .join(' · ');
                  return (
                    <View key={idx} style={[styles.repRow, idx === Math.min(24, openRepRows.length - 1) && { borderBottomWidth: 0 }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.barLab}>{`${first} · ${second}`}</Text>
                        <Text style={styles.cardSub}>{rest}</Text>
                      </View>
                    </View>
                  );
                })}
              </V101Card>
            </ScrollView>
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface },
  scrollContent: { padding: 14, paddingBottom: 36 },
  filterBox: {
    backgroundColor: Colors.cream,
    borderRadius: Radius.lg,
    padding: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    marginVertical: 10,
  },
  selectPill: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  selectSmall: { fontFamily: FontFamily.semibold, fontSize: 10, color: Colors.textMuted },
  selectVal: { fontFamily: FontFamily.bold, fontSize: 12.5, color: Colors.text, marginTop: 1 },
  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  kpiTile: {
    width: '48.5%',
    backgroundColor: Colors.cream,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 11,
  },
  tileLab: { fontFamily: FontFamily.semibold, fontSize: 10.5, color: Colors.textMuted },
  tileVal: { fontFamily: FontFamily.bold, fontSize: 20, color: Colors.text, marginTop: 3 },
  tileSub: { fontFamily: FontFamily.regular, fontSize: 10.5, color: Colors.textMuted, marginTop: 2 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { fontFamily: FontFamily.bold, fontSize: 13.5, color: Colors.text, flex: 1 },
  cardSub: { fontFamily: FontFamily.regular, fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  togglePill: { flexDirection: 'row', backgroundColor: Colors.cream, borderRadius: Radius.sm, padding: 2 },
  toggleBtn: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: Radius.sm - 2 },
  toggleOn: { backgroundColor: '#FFFFFF' },
  toggleText: { fontFamily: FontFamily.semibold, fontSize: 10.5, color: Colors.textMuted },
  legendRow: { flexDirection: 'row', gap: 14, justifyContent: 'center', marginTop: 4 },
  legendItem: { fontFamily: FontFamily.semibold, fontSize: 10.5, color: Colors.textMuted },
  barItem: { marginTop: 8 },
  barTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  barLab: { fontFamily: FontFamily.semibold, fontSize: 12, color: Colors.text, flex: 1 },
  barEm: { fontFamily: FontFamily.medium, fontSize: 10.5, color: Colors.primary },
  barVal: { fontFamily: FontFamily.monoMedium, fontSize: 12, color: Colors.text },
  barTrack: { height: 8, backgroundColor: Colors.primarySoft, borderRadius: 5, marginTop: 4, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 5 },
  emptyText: { fontFamily: FontFamily.regular, fontSize: 12, color: Colors.textMuted, paddingVertical: 10 },
  stackedBar: { flexDirection: 'row', height: 18, borderRadius: 6, overflow: 'hidden', gap: 2, marginVertical: 10 },
  heatGrid: { marginTop: 10, gap: 4 },
  heatRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  heatCorner: { width: 32 },
  heatColHead: { flex: 1, textAlign: 'center', fontFamily: FontFamily.semibold, fontSize: 10, color: Colors.textMuted },
  heatRowLab: { width: 32, fontFamily: FontFamily.semibold, fontSize: 10.5, color: Colors.textMuted },
  heatCell: { flex: 1, height: 26, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  heatCellTxt: { fontFamily: FontFamily.bold, fontSize: 11 },
  repRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  repNumBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: Colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repNum: { fontFamily: FontFamily.monoMedium, fontSize: 12, color: Colors.primary },
  openLink: { fontFamily: FontFamily.bold, fontSize: 11.5, color: Colors.primary },
  modalTitle: { fontFamily: FontFamily.bold, fontSize: 18, color: Colors.text },
});
