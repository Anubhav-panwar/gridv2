/**
 * V101 Reports & Analytics (`app/(app)/reports.tsx`).
 * Live mode connects to `/reports/*`, `/dashboard`, `/leads`, `/proposals`, `/visits`,
 * `/vendors`, `/vendors/:id/quotes`, and `/price-bases` for all 4 analytics segments + 17 reports
 * (shown below Screen Totals Parity in Overview), with custom dates, state/engineer filters,
 * price-basis history selector, Chart/Table toggles, and Excel (.xlsx) / CSV (.csv) / PDF downloads.
 */

import React, { useEffect, useMemo, useState } from 'react';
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
import Svg, { Circle, Line, Path, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { Feather } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../src/auth/store';
import { canManageTeam, hasModuleAccess } from '../../src/auth/roles';
import { usePreviewStore } from '../../src/mocks/preview-store';
import { Colors, FontFamily, Radius, formatDMY, inr } from '../../src/components/theme';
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
import { exportTables, type ExportFormat } from '../../src/lib/exportTables';
import type { Table } from '../../src/v101/documents';
import { formatSavingCrore } from '../../src/services/dashboard';
import {
  ANALYTICS_RANGE_OPTIONS,
  buildServerReportTables,
  exportServerReport,
  fetchLiveAnalyticsSnapshot,
  listServerReports,
  runServerReport,
  type LiveAnalyticsLeadRef,
  type LiveAnalyticsRangeKey,
  type ServerReportRunResult,
} from '../../src/services/reports';
import { listPriceBases } from '../../src/services/priceBases';
import { istTodayString } from '../../src/checkins/utils';
import { validateDateRange } from '../../src/utils/validation';

type ReportsTab = 'overview' | 'pipeline' | 'field' | 'vendors';

const DAYS_HEADER = ['8-10', '10-12', '12-2', '2-4', '4-6'];
const DAYS_ROWS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PRICE_BASIS_REPORT_NOS = new Set([1, 11, 13, 14, 15, 16, 17]);

function trendDeltaLabel(
  cur: number,
  prev: number,
  mode: 'pct' | 'pts' = 'pct',
): { text: string; tone: 'up' | 'down' | 'neutral' } {
  if (mode === 'pts') {
    const diff = Math.round(cur - prev);
    if (!Number.isFinite(diff)) return { text: 'no earlier period', tone: 'neutral' };
    return {
      text: `${diff >= 0 ? '▲' : '▼'} ${Math.abs(diff)} pts vs previous`,
      tone: diff >= 0 ? 'up' : 'down',
    };
  }
  if (!(prev > 0)) {
    return { text: 'no earlier period', tone: 'neutral' };
  }
  const pct = Math.round(((cur - prev) / prev) * 100);
  return {
    text: `${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct)} % vs previous`,
    tone: pct >= 0 ? 'up' : 'down',
  };
}

function ChartTableToggle({
  mode,
  onChange,
}: {
  mode: 'chart' | 'table';
  onChange: (next: 'chart' | 'table') => void;
}) {
  return (
    <View style={styles.togglePill}>
      <Pressable style={[styles.toggleBtn, mode === 'chart' && styles.toggleOn]} onPress={() => onChange('chart')}>
        <Text style={[styles.toggleText, mode === 'chart' && { color: Colors.primary }]}>Chart</Text>
      </Pressable>
      <Pressable style={[styles.toggleBtn, mode === 'table' && styles.toggleOn]} onPress={() => onChange('table')}>
        <Text style={[styles.toggleText, mode === 'table' && { color: Colors.primary }]}>Table</Text>
      </Pressable>
    </View>
  );
}

function buildFilterFileName(stateFilter: string, ownerFilter: string, range: string): string {
  const parts = ['Grid_Reports'];
  if (stateFilter !== 'all') parts.push(stateFilter.replace(/[^a-zA-Z0-9]+/g, '-'));
  if (ownerFilter !== 'all') parts.push(ownerFilter.replace(/[^a-zA-Z0-9]+/g, '-'));
  parts.push(range === '3' || range === '6' || range === '12' ? `${range}m` : range);
  return parts.join('_');
}

export default function ReportsScreen() {
  const preview = usePreviewStore(s => s.isPreview);
  if (__DEV__ && preview) return <PreviewReportsScreen />;
  return <ServerReportsScreen />;
}

// ─── Live Server Reports Screen ───────────────────────────────────────────────

function ServerReportsScreen() {
  const user = useAuthStore(s => s.user);
  const permissions = useAuthStore(s => s.permissions);
  const roleKey = user?.role?.key || 'MEMBER';
  const isAdmin = roleKey.toUpperCase() === 'ADMIN';
  const isManager = canManageTeam(roleKey);
  const canApproveReports = isAdmin || hasModuleAccess(permissions, roleKey, 'reports', 'approve');

  const todayStr = istTodayString();
  const [tab, setTab] = useState<ReportsTab>('overview');
  const [range, setRange] = useState<LiveAnalyticsRangeKey>('6');
  const [customFrom, setCustomFrom] = useState(todayStr.slice(0, 8) + '01');
  const [customTo, setCustomTo] = useState(todayStr);
  const [stateFilter, setStateFilter] = useState<string>('all');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [priceBasisId, setPriceBasisId] = useState<string>('latest');

  // Card display toggles (Chart | Table)
  const [overviewMode, setOverviewMode] = useState<'chart' | 'table'>('chart');
  const [pipelineMode, setPipelineMode] = useState<'chart' | 'table'>('chart');
  const [fieldMode, setFieldMode] = useState<'chart' | 'table'>('chart');
  const [vendorsMode, setVendorsMode] = useState<'chart' | 'table'>('chart');

  // Pickers & export modals
  const [pickerKind, setPickerKind] = useState<'range' | 'state' | 'owner' | 'priceBasis' | null>(null);
  const [showFiltersSheet, setShowFiltersSheet] = useState(false);
  const [draftRange, setDraftRange] = useState<LiveAnalyticsRangeKey>('6');
  const [draftFrom, setDraftFrom] = useState(todayStr.slice(0, 8) + '01');
  const [draftTo, setDraftTo] = useState(todayStr);
  const [draftState, setDraftState] = useState<string>('all');
  const [draftOwner, setDraftOwner] = useState<string>('all');
  const [draftBasisId, setDraftBasisId] = useState<string>('latest');
  const [customDateError, setCustomDateError] = useState<string>('');
  const [showCustomDates, setShowCustomDates] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [drillTitle, setDrillTitle] = useState<string | null>(null);
  const [drillItems, setDrillItems] = useState<LiveAnalyticsLeadRef[]>([]);

  // 17 Reports Library state
  const [repSearch, setRepSearch] = useState('');
  const [loadingReport, setLoadingReport] = useState<number | null>(null);
  const [exportingReport, setExportingReport] = useState<ExportFormat | null>(null);
  const [openReportNo, setOpenReportNo] = useState<number | null>(null);
  const [openReportDef, setOpenReportDef] = useState<V101ReportDef | null>(null);
  const [openReportRun, setOpenReportRun] = useState<ServerReportRunResult | null>(null);
  const [repBaseChoices, setRepBaseChoices] = useState<Record<string, string[]>>({});
  const [repPeriod, setRepPeriod] = useState<ReportPeriodKey>('all');
  const [repCustomFrom, setRepCustomFrom] = useState(todayStr.slice(0, 8) + '01');
  const [repCustomTo, setRepCustomTo] = useState(todayStr);
  const [repFilters, setRepFilters] = useState<Record<string, string>>({});
  const [repAsOfDate, setRepAsOfDate] = useState<string>('');
  const [repSortBy, setRepSortBy] = useState<string>('');
  const [repSortOrder, setRepSortOrder] = useState<'asc' | 'desc'>('asc');
  const [repPicker, setRepPicker] = useState<'sort' | 'asOf' | null>(null);
  const [repTableView, setRepTableView] = useState(false);
  const [knownStates, setKnownStates] = useState<Array<{ id: string; name: string }>>([]);
  const [knownOwners, setKnownOwners] = useState<Array<{ id: string; name: string; stateName: string }>>([]);

  const selectedStateId = useMemo(
    () => (stateFilter === 'all' ? undefined : knownStates.find(s => s.name === stateFilter)?.id),
    [stateFilter, knownStates],
  );
  const selectedOwnerId = useMemo(
    () => (ownerFilter === 'all' ? undefined : knownOwners.find(o => o.name === ownerFilter)?.id),
    [ownerFilter, knownOwners],
  );

  const analyticsQuery = useQuery({
    queryKey: ['reports-analytics', user?.id, range, customFrom, customTo, stateFilter, selectedStateId || '', ownerFilter, selectedOwnerId || '', priceBasisId],
    queryFn: ({ signal }) =>
      fetchLiveAnalyticsSnapshot(
        {
          range,
          customFrom,
          customTo,
          stateFilter,
          stateId: selectedStateId,
          ownerFilter,
          ownerId: selectedOwnerId,
          priceBasisId,
          permissions,
          roleKey,
        },
        signal,
      ),
    enabled: !!user?.id,
  });

  useEffect(() => {
    const d = analyticsQuery.data;
    if (!d) return;
    if (d.statesList?.length) setKnownStates(d.statesList);
    if (d.ownersList?.length) setKnownOwners(d.ownersList);
  }, [analyticsQuery.data]);

  const catalogQuery = useQuery({
    queryKey: ['reports-catalog', user?.id],
    queryFn: ({ signal }) => listServerReports('', signal),
    enabled: !!user?.id,
  });

  const priceBasesQuery = useQuery({
    queryKey: ['reports-price-bases', user?.id],
    queryFn: ({ signal }) => listPriceBases({}, signal).catch(() => []),
    enabled: !!user?.id,
  });

  const snap = analyticsQuery.data;
  const priceBases = priceBasesQuery.data || snap?.priceBases || [];

  const catalogItems = useMemo(() => {
    const fallbackByNo = new Map(ALL_REPORTS.map(r => [r.no, r]));
    const source = catalogQuery.data
      ? [...catalogQuery.data]
          .map(srv => {
            const no = Number(srv.id);
            const fb = fallbackByNo.get(no);
            return {
              no,
              title: srv.name || fb?.title || `Report ${srv.id}`,
              sub: srv.description || fb?.sub || 'Live server report',
            };
          })
          .filter(r => Number.isFinite(r.no) && r.no > 0)
          .sort((a, b) => a.no - b.no)
      : ALL_REPORTS.map(r => ({ no: r.no, title: r.title, sub: r.sub }));
    const q = repSearch.trim().toLowerCase();
    return source.filter(r => !q || `${r.no} ${r.title} ${r.sub}`.toLowerCase().includes(q));
  }, [catalogQuery.data, repSearch]);

  const ownerOptions = useMemo(() => {
    const all = snap?.ownersList || [];
    const scoped = stateFilter === 'all' ? all : all.filter(o => o.stateName === stateFilter);
    return [{ value: 'all', label: stateFilter === 'all' ? 'All engineers' : `All in ${stateFilter}` }, ...scoped.map(o => ({ value: o.name, label: o.stateName ? `${o.name} · ${o.stateName}` : o.name }))];
  }, [snap?.ownersList, stateFilter]);

  function handleSelectState(nextState: string) {
    setStateFilter(nextState);
    if (nextState !== 'all' && ownerFilter !== 'all') {
      const match = (snap?.ownersList || []).find(o => o.name === ownerFilter);
      if (match?.stateName && match.stateName !== nextState) {
        setOwnerFilter('all');
      }
    }
  }

  function handleSelectOwner(nextOwner: string) {
    setOwnerFilter(nextOwner);
    if (nextOwner !== 'all') {
      const match = (snap?.ownersList || []).find(o => o.name === nextOwner);
      if (match?.stateName) {
        setStateFilter(match.stateName);
      }
    }
  }

  function resetAnalyticsFilters() {
    setRange('6');
    setStateFilter('all');
    setOwnerFilter('all');
    setPriceBasisId('latest');
    setShowCustomDates(false);
    setCustomDateError('');
  }

  function openCombinedFiltersSheet() {
    setDraftRange(range);
    setDraftFrom(customFrom);
    setDraftTo(customTo);
    setDraftState(stateFilter);
    setDraftOwner(ownerFilter);
    setDraftBasisId(priceBasisId);
    setCustomDateError('');
    setShowFiltersSheet(true);
  }

  function applyCombinedFilters() {
    if (draftRange === 'custom') {
      const err = validateDateRange(draftFrom, draftTo);
      if (err) {
        setCustomDateError(err);
        return;
      }
      setCustomFrom(draftFrom.trim());
      setCustomTo(draftTo.trim());
      setShowCustomDates(true);
    } else {
      setShowCustomDates(false);
    }
    setRange(draftRange);
    setStateFilter(draftState);
    setOwnerFilter(draftOwner);
    setPriceBasisId(draftBasisId);
    setCustomDateError('');
    setShowFiltersSheet(false);
  }

  async function executeReport(
    repNo: number,
    overrides?: {
      period?: ReportPeriodKey;
      fromDate?: string;
      toDate?: string;
      asOfDate?: string;
      filters?: Record<string, string>;
      sortBy?: string;
      sortOrder?: 'asc' | 'desc';
      cacheChoices?: boolean;
    },
  ) {
    if (repNo === 12 && !canApproveReports) {
      Alert.alert('Restricted Report', 'Report 12 (System activity) requires Admin or Reports approval permission.');
      return;
    }
    if (repNo === 17 && !isAdmin) {
      Alert.alert('Admin Only', 'Report 17 (Retail margin - Admin only) is restricted to Admin users.');
      return;
    }
    const nextPeriod = overrides?.period ?? repPeriod;
    const nextFrom = (overrides?.fromDate ?? repCustomFrom).trim();
    const nextTo = (overrides?.toDate ?? repCustomTo).trim();
    if (nextPeriod === 'custom') {
      const dateErr = validateDateRange(nextFrom, nextTo);
      if (dateErr) {
        Alert.alert('Invalid date range', dateErr);
        return;
      }
      if (repNo === 7) {
        const diffDays = Math.round((Date.parse(`${nextTo}T12:00:00Z`) - Date.parse(`${nextFrom}T12:00:00Z`)) / 86400000);
        if (diffDays > 366) {
          Alert.alert('Range too large', 'Attendance report range must be 366 days or less.');
          return;
        }
      }
    }
    const nextAsOf = overrides?.asOfDate ?? repAsOfDate;
    const nextFilters = overrides?.filters ?? repFilters;
    const nextSortBy = overrides?.sortBy ?? repSortBy;
    const nextSortOrder = overrides?.sortOrder ?? repSortOrder;

    setLoadingReport(repNo);
    try {
      const { run, asV101 } = await runServerReport(repNo, {
        period: nextPeriod,
        fromDate: nextPeriod === 'custom' ? nextFrom : undefined,
        toDate: nextPeriod === 'custom' ? nextTo : undefined,
        asOfDate: nextAsOf || undefined,
        filters: nextFilters,
        sortBy: nextSortBy || undefined,
        sortOrder: nextSortBy ? nextSortOrder : undefined,
        referenceDate: todayStr,
      });
      setOpenReportNo(repNo);
      setOpenReportRun(run);
      setOpenReportDef(asV101);
      const hasActiveColFilter = Object.values(nextFilters || {}).some(Boolean);
      if (overrides?.cacheChoices || openReportNo !== repNo || (!hasActiveColFilter && asV101.rows.length > 0)) {
        const choiceMap: Record<string, string[]> = {};
        for (const fKey of asV101.filters || []) {
          const colIdx = asV101.ix?.[fKey];
          if (colIdx != null) {
            choiceMap[fKey] = [...new Set(asV101.rows.map(r => String(r[colIdx] ?? '')).filter(Boolean))].sort();
          }
        }
        setRepBaseChoices(choiceMap);
      }
    } catch (e) {
      Alert.alert('Report unavailable', e instanceof Error ? e.message : 'Unable to load report.');
    } finally {
      setLoadingReport(null);
    }
  }

  function openLibraryReport(
    repNo: number,
    initialFilters?: Record<string, string>,
    initialPeriod?: ReportPeriodKey,
  ) {
    const defaultPeriod: ReportPeriodKey = initialPeriod || (repNo === 7 || repNo === 5 ? 'today' : 'all');
    const nextFilters = initialFilters || {};
    setRepPeriod(defaultPeriod);
    setRepFilters(nextFilters);
    const initialAsOf =
      snap?.activePriceBasis && PRICE_BASIS_REPORT_NOS.has(repNo) && priceBasisId !== 'latest'
        ? snap.activePriceBasis.effectiveFrom
        : '';
    setRepAsOfDate(initialAsOf);
    setRepSortBy('');
    setRepSortOrder('asc');
    setRepTableView(false);
    void executeReport(repNo, {
      period: defaultPeriod,
      asOfDate: initialAsOf,
      filters: nextFilters,
      sortBy: '',
      cacheChoices: true,
    });
  }

  async function handleExportOpenReport(format: ExportFormat) {
    if (!openReportDef || !openReportRun) return;
    setExportingReport(format);
    try {
      await exportServerReport(
        openReportDef.no,
        {
          period: repPeriod,
          fromDate: repPeriod === 'custom' ? repCustomFrom : undefined,
          toDate: repPeriod === 'custom' ? repCustomTo : undefined,
          asOfDate: repAsOfDate || undefined,
          filters: repFilters,
          sortBy: repSortBy || undefined,
          sortOrder: repSortBy ? repSortOrder : undefined,
          referenceDate: todayStr,
        },
        format,
        openReportDef.title,
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      if (/forbidden|admin|permission|403/i.test(msg)) {
        Alert.alert('Export not permitted', msg);
      } else {
        const tables = buildServerReportTables(openReportRun, openReportDef);
        await exportTables(tables, format, `Grid_Report_${String(openReportDef.no).padStart(2, '0')}_${openReportDef.title}`);
      }
    } finally {
      setExportingReport(null);
    }
  }

  function buildAnalyticsExportTables(): Table[] {
    if (!snap) return [];
    const summary: Table = {
      title: snap.scopeLabel,
      columns: ['Metric', 'Current', 'Previous'],
      rows: [
        ['Leads created', snap.cur.created, snap.prev.created],
        ['Proposals sent', snap.cur.proposals, snap.prev.proposals],
        ['Won', snap.cur.won, snap.prev.won],
        ['Win rate (%)', snap.cur.winRate, snap.prev.winRate],
        ['Open saving pipeline (Cr/yr)', snap.cur.openSavingCr, null],
        ['Visits', snap.cur.visits, snap.prev.visits],
        ['Days to proposal', snap.cur.avgTtp, null],
      ],
    };
    if (tab === 'vendors') {
      return [
        { title: 'Vendors by category', columns: ['Category', 'Active Vendors'], rows: snap.vendorsByCat },
        {
          title: 'BOQ coverage',
          columns: ['Covered heads', 'Total heads', 'Uncovered'],
          rows: [[snap.boqCoverage.covered, snap.boqCoverage.total, snap.boqCoverage.missingCategories.join(', ') || 'None']],
        },
        {
          title: 'Price spread between quotes',
          columns: ['Item', 'Spread (%)', 'L1 Price', 'Max Price'],
          rows: snap.quoteSpread.map(q => [q.item, q.spreadPct, q.l1Price, q.maxPrice]),
        },
      ];
    }
    if (tab === 'field') {
      return [
        summary,
        { title: 'Visit outcomes', columns: ['Outcome', 'Visits'], rows: snap.visitOutcomes },
        {
          title: 'Visits by engineer',
          columns: ['Engineer', 'Visits', 'Inside 200m (%)'],
          rows: snap.visitsByEng.map(e => [e.label, e.value, e.inRadiusPct]),
        },
        {
          title: 'When visits happen',
          columns: ['Day', ...DAYS_HEADER],
          rows: snap.heatMatrix.map((r, i) => [DAYS_ROWS[i], ...r]),
        },
      ];
    }
    if (tab === 'pipeline') {
      return [
        summary,
        {
          title: 'Pipeline funnel',
          columns: ['Stage', 'Reached in period', 'Step conversion', 'Open/Total snapshot'],
          rows: snap.funnelStages.map(f => [f.label, f.count, f.dropPct || '100 %', f.snapshotCount]),
        },
        { title: 'Leads by current fuel', columns: ['Fuel', 'Leads'], rows: snap.fuelBreakdown },
        { title: 'Leads by plant type', columns: ['Plant type', 'Leads'], rows: snap.plantBreakdown },
        { title: 'Leads by source', columns: ['Source', 'Leads'], rows: snap.srcBreakdown.map(s => [s.label, s.value]) },
        { title: 'Saving by stage (Cr/yr)', columns: ['Stage', 'Saving (Cr/yr)'], rows: snap.savingByStage.map(s => [s.fullLabel, s.value]) },
        { title: 'Won LPG volume (tonnes/mo)', columns: ['Period', 'Added (T)', 'Cumulative (T)'], rows: snap.wonLpgSeries.map(x => [x.label, x.tonnes, x.cumulativeTonnes]) },
      ];
    }
    return [
      summary,
      { title: 'Trend', columns: ['Period', 'Created', 'Won', 'Visits'], rows: snap.series.map(s => [s.label, s.created, s.won, s.visits]) },
      {
        title: `Report library (${catalogItems.length} reports)`,
        columns: ['No.', 'Title', 'Description'],
        rows: catalogItems.map(r => [String(r.no).padStart(2, '0'), r.title, r.sub]),
      },
    ];
  }

  const renderBarList = (
    items: Array<{ label: string; value: number; suffix?: string; em?: string; color?: string }>,
    totalOverride?: number,
  ) => {
    const mx = totalOverride || Math.max(...items.map(i => i.value), 1);
    if (!items.length) return <Text style={styles.emptyText}>Nothing recorded in this range.</Text>;
    return items.map(it => (
      <View key={it.label} style={styles.barItem}>
        <View style={styles.barTop}>
          <Text style={styles.barLab}>
            {it.label}
            {it.em ? <Text style={styles.barEm}>{` · ${it.em}`}</Text> : null}
          </Text>
          <Text style={styles.barVal}>{it.suffix ? `${it.value}${it.suffix}` : it.value}</Text>
        </View>
        <View style={styles.barTrack}>
          <View
            style={[
              styles.barFill,
              { width: `${Math.max(4, Math.min(100, Math.round((it.value / mx) * 100)))}%`, backgroundColor: it.color || Colors.primary },
            ]}
          />
        </View>
      </View>
    ));
  };

  return (
    <View style={styles.screen}>
      <V101Header
        title="Reports & analytics"
        showBack
        onBack={() => router.back()}
        rightText="Export"
        onRightText={() => setShowExport(true)}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={analyticsQuery.isRefetching}
            onRefresh={() => {
              void analyticsQuery.refetch();
              void catalogQuery.refetch();
              void priceBasesQuery.refetch();
            }}
            tintColor={Colors.primary}
          />
        }
      >
        <BreadcrumbBar parts={['More', 'Reports & analytics']} />
        <Text style={[styles.cardSub, { marginBottom: 8 }]}>
          Filter by period, state, engineer &amp; price basis, switch between chart and table, or export Excel, CSV &amp; PDF.
        </Text>

        <SegmentedTabs<ReportsTab>
          small
          value={tab}
          onChange={setTab}
          options={[
            { key: 'overview', label: 'Overview' },
            { key: 'pipeline', label: 'Pipeline' },
            { key: 'field', label: 'Field' },
            { key: 'vendors', label: 'Vendors' },
          ]}
        />

        {tab !== 'vendors' ? (
          <View style={styles.filterBox}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable style={styles.selectPill} onPress={() => setPickerKind('range')}>
                <Text style={styles.selectSmall}>Date range</Text>
                <Text style={styles.selectVal} numberOfLines={1}>
                  {range === 'custom'
                    ? `${customFrom.slice(5)} → ${customTo.slice(5)}`
                    : ANALYTICS_RANGE_OPTIONS.find(x => x[0] === range)?.[1] || '6 mo'}
                </Text>
              </Pressable>
              <Pressable style={styles.selectPill} onPress={() => setPickerKind('state')}>
                <Text style={styles.selectSmall}>State</Text>
                <Text style={styles.selectVal} numberOfLines={1}>
                  {stateFilter === 'all' ? 'All states' : stateFilter}
                </Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
              <Pressable
                style={styles.selectPill}
                onPress={() => {
                  if (!isManager) {
                    Alert.alert('Own & Team Scope', 'Your role sees your permitted leads and visits.');
                    return;
                  }
                  setPickerKind('owner');
                }}
              >
                <Text style={styles.selectSmall}>Sales engineer</Text>
                <Text style={styles.selectVal} numberOfLines={1}>
                  {!isManager ? `${user?.displayName || 'My scope'} (own)` : ownerFilter === 'all' ? 'All engineers' : ownerFilter}
                </Text>
              </Pressable>
              <Pressable style={styles.selectPill} onPress={() => setPickerKind('priceBasis')}>
                <Text style={styles.selectSmall}>Price basis</Text>
                <Text style={styles.selectVal} numberOfLines={1}>
                  {snap?.activePriceBasis
                    ? `${snap.activePriceBasis.priceMonth} · ₹${Number(snap.activePriceBasis.lpgPricePerKg || 0).toFixed(0)}/kg`
                    : 'Current'}
                </Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'center' }}>
              <FilterChip
                label="Filters sheet"
                icon="sliders"
                active={stateFilter !== 'all' || ownerFilter !== 'all' || range !== '6' || priceBasisId !== 'latest'}
                onPress={openCombinedFiltersSheet}
              />
              {stateFilter !== 'all' || ownerFilter !== 'all' || range !== '6' || priceBasisId !== 'latest' ? (
                <FilterChip label="Reset" onPress={resetAnalyticsFilters} />
              ) : null}
            </View>
            {showCustomDates ? (
              <View style={{ marginTop: 8 }}>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <TextInput
                    style={[styles.dateInput, !!customDateError && { borderColor: Colors.red }]}
                    value={customFrom}
                    onChangeText={v => {
                      setCustomFrom(v);
                      setCustomDateError('');
                    }}
                    placeholder="YYYY-MM-DD"
                  />
                  <Text style={styles.selectSmall}>to</Text>
                  <TextInput
                    style={[styles.dateInput, !!customDateError && { borderColor: Colors.red }]}
                    value={customTo}
                    onChangeText={v => {
                      setCustomTo(v);
                      setCustomDateError('');
                    }}
                    placeholder="YYYY-MM-DD"
                  />
                  <PrimaryButton
                    small
                    label="Apply"
                    onPress={() => {
                      const err = validateDateRange(customFrom, customTo);
                      if (err) {
                        setCustomDateError(err);
                        return;
                      }
                      setCustomDateError('');
                      setShowCustomDates(false);
                    }}
                  />
                </View>
                {customDateError ? (
                  <Text style={{ fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.red, marginTop: 4 }}>
                    {customDateError}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}

        {snap ? (
          <View style={[styles.scopeBanner, styles.rowBetween]}>
            <Text style={[styles.scopeTxt, { flex: 1 }]}>{snap.scopeLabel}</Text>
            {stateFilter !== 'all' || ownerFilter !== 'all' || range !== '6' || priceBasisId !== 'latest' ? (
              <Pressable onPress={resetAnalyticsFilters}>
                <Text style={{ fontFamily: FontFamily.bold, fontSize: 11, color: Colors.primary }}>Reset</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {analyticsQuery.isPending ? (
          <V101Card>
            <ActivityIndicator color={Colors.primary} />
            <Text style={[styles.cardSub, { textAlign: 'center', marginTop: 8 }]}>Loading live analytics…</Text>
          </V101Card>
        ) : analyticsQuery.isError ? (
          <V101Card>
            <Text style={styles.cardTitle}>Unable to load analytics</Text>
            <Text style={styles.cardSub}>
              {analyticsQuery.error instanceof Error ? analyticsQuery.error.message : 'Check your connection.'}
            </Text>
            <PrimaryButton small label="Retry" onPress={() => void analyticsQuery.refetch()} style={{ marginTop: 10 }} />
          </V101Card>
        ) : null}

        {/* ── TAB 1: OVERVIEW ───────────────────────────────────────────────── */}
        {tab === 'overview' ? (
          <View>
            {snap ? (
              <>
                <View style={styles.tileGrid}>
              {(() => {
                const dCreated = trendDeltaLabel(snap.cur.created, snap.prev.created);
                const dProp = trendDeltaLabel(snap.cur.proposals, snap.prev.proposals);
                const dWon = trendDeltaLabel(snap.cur.won, snap.prev.won);
                const dRate = trendDeltaLabel(snap.cur.winRate, snap.prev.winRate, 'pts');
                const dVisits = trendDeltaLabel(snap.cur.visits, snap.prev.visits);
                const deltaColor = (t: 'up' | 'down' | 'neutral') =>
                  t === 'up' ? Colors.primary : t === 'down' ? Colors.terracotta : Colors.textMuted;
                return (
                  <>
                    <Pressable
                      style={styles.kpiTile}
                      onPress={() => {
                        setDrillTitle('Leads created');
                        setDrillItems(snap.curCreated);
                      }}
                    >
                      <Text style={styles.tileLab}>Leads created</Text>
                      <Text style={styles.tileVal}>{snap.cur.created}</Text>
                      <Text style={[styles.tileSub, { color: deltaColor(dCreated.tone) }]}>{dCreated.text}</Text>
                    </Pressable>
                    <Pressable
                      style={styles.kpiTile}
                      onPress={() => {
                        setDrillTitle('Proposals sent');
                        setDrillItems(snap.curProp);
                      }}
                    >
                      <Text style={styles.tileLab}>Proposals sent</Text>
                      <Text style={styles.tileVal}>{snap.cur.proposals}</Text>
                      <Text style={[styles.tileSub, { color: deltaColor(dProp.tone) }]}>{dProp.text}</Text>
                    </Pressable>
                    <Pressable
                      style={styles.kpiTile}
                      onPress={() => {
                        setDrillTitle('Won deals');
                        setDrillItems(snap.curWon);
                      }}
                    >
                      <Text style={styles.tileLab}>Won</Text>
                      <Text style={[styles.tileVal, { color: Colors.primary }]}>{snap.cur.won}</Text>
                      <Text style={[styles.tileSub, { color: deltaColor(dWon.tone) }]}>{dWon.text}</Text>
                    </Pressable>
                    <Pressable
                      style={styles.kpiTile}
                      onPress={() => {
                        setDrillTitle('Proposals & won conversion');
                        setDrillItems(snap.curProp);
                      }}
                    >
                      <Text style={styles.tileLab}>Win rate</Text>
                      <Text style={styles.tileVal}>{`${snap.cur.winRate} %`}</Text>
                      <Text style={[styles.tileSub, { color: deltaColor(dRate.tone) }]}>{dRate.text}</Text>
                    </Pressable>
                    <View style={styles.kpiTile}>
                      <Text style={styles.tileLab}>Saving pipeline / yr</Text>
                      <Text style={styles.tileVal}>{formatSavingCrore(snap.cur.openSavingInr)}</Text>
                      {snap.cur.openSavingChangePct != null ? (
                        <Text
                          style={[
                            styles.tileSub,
                            {
                              color:
                                snap.cur.openSavingChangePct >= 0 ? Colors.primary : Colors.terracotta,
                            },
                          ]}
                        >
                          {`${snap.cur.openSavingChangePct >= 0 ? '▲' : '▼'} ${Math.abs(snap.cur.openSavingChangePct)} % vs previous`}
                        </Text>
                      ) : (
                        <Text style={styles.tileSub}>{`Open leads (${snap.cur.openLeadsSnapshot} / ${snap.cur.totalLeadsSnapshot})`}</Text>
                      )}
                    </View>
                    <View style={styles.kpiTile}>
                      <Text style={styles.tileLab}>Visits</Text>
                      <Text style={styles.tileVal}>{snap.cur.visits}</Text>
                      <Text style={[styles.tileSub, { color: deltaColor(dVisits.tone) }]}>{dVisits.text}</Text>
                    </View>
                    <View style={[styles.kpiTile, { width: '100%' }]}>
                      <Text style={styles.tileLab}>Days to proposal</Text>
                      <Text style={styles.tileVal}>{`${snap.cur.avgTtp} d`}</Text>
                      <Text style={styles.tileSub}>average, created → proposal sent</Text>
                    </View>
                  </>
                );
              })()}
            </View>

            <V101Card>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>{`Leads created and won, by ${snap.unit}`}</Text>
                <ChartTableToggle mode={overviewMode} onChange={setOverviewMode} />
              </View>
              <Text style={styles.cardSub}>Won leads are the accent; leads created is the context line</Text>

              {overviewMode === 'chart' ? (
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
                  {snap.series.map((s, idx) => (
                    <KvRow
                      key={s.label + idx}
                      label={s.label}
                      value={`${s.created} created · ${s.won} won`}
                      mono
                      last={idx === snap.series.length - 1}
                    />
                  ))}
                </View>
              )}
            </V101Card>

            <V101Card highlight>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Screen Totals Parity</Text>
                <TagPill label={snap.reconciliation.dashboardMatched ? 'Synced 1:1' : 'Filtered'} tone="grn" />
              </View>
              <Text style={styles.cardSub}>
                {`Leads screen: ${snap.reconciliation.leadsTotal} total · ${snap.reconciliation.leadsOpen} open · ${snap.reconciliation.wonTotal} won · ${snap.reconciliation.visitsInRange} visits in range`}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <PrimaryButton
                  small
                  variant="outline"
                  label="Open Report 01 (Leads)"
                  onPress={() => {
                    const carry: Record<string, string> = {};
                    if (stateFilter !== 'all') carry.state = stateFilter;
                    if (ownerFilter !== 'all') carry.owner = ownerFilter;
                    openLibraryReport(1, carry, 'all');
                  }}
                  style={{ flex: 1 }}
                />
                <PrimaryButton small variant="outline" label="Price history" onPress={() => router.push('/(app)/priority')} style={{ flex: 1 }} />
              </View>
            </V101Card>
              </>
            ) : null}

            {/* ── ALL 17 REPORTS LIBRARY (BOTTOM OF OVERVIEW) ──────────────── */}
            <SectionLabel>
              {`Report library · ${catalogItems.length} live report${catalogItems.length === 1 ? '' : 's'}`}
            </SectionLabel>
            <Text style={styles.cardSub}>
              Live server reports across every module. Tap any report for period filters, price-basis history, KPIs, and Excel/CSV/PDF downloads.
            </Text>
            <SearchBar value={repSearch} onChangeText={setRepSearch} placeholder="Search report number or title…" />
            {catalogQuery.isPending ? (
              <V101Card>
                <ActivityIndicator color={Colors.primary} />
                <Text style={[styles.cardSub, { textAlign: 'center', marginTop: 8 }]}>Loading live report catalog…</Text>
              </V101Card>
            ) : catalogQuery.isError ? (
              <V101Card>
                <Text style={styles.cardTitle}>Unable to load report catalog</Text>
                <Text style={styles.cardSub}>
                  {catalogQuery.error instanceof Error ? catalogQuery.error.message : 'Check your connection.'}
                </Text>
                <PrimaryButton small label="Retry" onPress={() => void catalogQuery.refetch()} style={{ marginTop: 10 }} />
              </V101Card>
            ) : (
              <V101Card style={{ paddingVertical: 4 }}>
                {catalogItems.length === 0 ? (
                  <Text style={styles.emptyText}>No reports match that search.</Text>
                ) : (
                  catalogItems.map((rep, idx) => {
                    const locked =
                      (rep.no === 17 && !isAdmin) ||
                      (rep.no === 12 && !canApproveReports);
                    return (
                      <Pressable
                        key={rep.no}
                        style={[styles.repRow, idx === catalogItems.length - 1 && { borderBottomWidth: 0 }]}
                        onPress={() => openLibraryReport(rep.no)}
                      >
                        <View style={styles.repNumBox}>
                          <Text style={styles.repNum}>{String(rep.no).padStart(2, '0')}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={styles.barLab}>{rep.title}</Text>
                            {locked ? <TagPill label={rep.no === 17 ? 'Admin' : 'Restricted'} tone="ter" /> : null}
                            {PRICE_BASIS_REPORT_NOS.has(rep.no) ? <TagPill label="Price basis" tone="grn" /> : null}
                          </View>
                          <Text style={styles.cardSub} numberOfLines={2}>{rep.sub}</Text>
                        </View>
                        <Text style={styles.openLink}>{loadingReport === rep.no ? 'Loading…' : 'Open ›'}</Text>
                      </Pressable>
                    );
                  })
                )}
              </V101Card>
            )}
          </View>
        ) : null}

        {/* ── TAB 2: PIPELINE ───────────────────────────────────────────────── */}
        {tab === 'pipeline' && snap ? (
          <View>
            <V101Card>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Pipeline funnel</Text>
                <ChartTableToggle mode={pipelineMode} onChange={setPipelineMode} />
              </View>
              <Text style={styles.cardSub}>Leads that reached each stage, and the drop from the stage before</Text>
              {pipelineMode === 'chart'
                ? renderBarList(snap.funnelStages.map(f => ({ label: f.label, value: f.count, em: f.dropPct })))
                : snap.funnelStages.map((f, idx) => (
                    <KvRow key={f.label} label={f.label} value={`${f.count} (${f.snapshotCount} live)`} mono last={idx === snap.funnelStages.length - 1} />
                  ))}
            </V101Card>

            <V101Card>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Leads by current fuel</Text>
                <ChartTableToggle mode={pipelineMode} onChange={setPipelineMode} />
              </View>
              <Text style={styles.cardSub}>Which fuel switch is most common</Text>
              {pipelineMode === 'chart'
                ? renderBarList(snap.fuelBreakdown.map(([label, value]) => ({ label, value })))
                : snap.fuelBreakdown.map(([label, value], idx) => (
                    <KvRow key={label} label={label} value={value} mono last={idx === snap.fuelBreakdown.length - 1} />
                  ))}
            </V101Card>

            <V101Card>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Leads by plant type</Text>
                <ChartTableToggle mode={pipelineMode} onChange={setPipelineMode} />
              </View>
              <Text style={styles.cardSub}>From the plant-type master</Text>
              {pipelineMode === 'chart'
                ? renderBarList(snap.plantBreakdown.map(([label, value]) => ({ label, value })))
                : snap.plantBreakdown.map(([label, value], idx) => (
                    <KvRow key={label} label={label} value={value} mono last={idx === snap.plantBreakdown.length - 1} />
                  ))}
            </V101Card>

            <V101Card>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Leads by source</Text>
                <ChartTableToggle mode={pipelineMode} onChange={setPipelineMode} />
              </View>
              <Text style={styles.cardSub}>Share of all leads created in the range</Text>
              {(() => {
                const srcTotal = Math.max(1, snap.srcBreakdown.reduce((s, x) => s + x.value, 0));
                if (!snap.srcBreakdown.length) {
                  return <Text style={styles.emptyText}>Nothing recorded in this range.</Text>;
                }
                if (pipelineMode === 'table') {
                  return snap.srcBreakdown.map((s, idx) => (
                    <KvRow
                      key={s.label}
                      label={s.label}
                      value={`${s.value} · ${Math.round((s.value / srcTotal) * 100)} %`}
                      mono
                      last={idx === snap.srcBreakdown.length - 1}
                    />
                  ));
                }
                return (
                  <>
                    <View style={styles.stackedBar}>
                      {snap.srcBreakdown.map(s => (
                        <View key={s.label} style={{ flex: Math.max(s.value, 1), backgroundColor: s.color }} />
                      ))}
                    </View>
                    {snap.srcBreakdown.map((s, idx) => (
                      <KvRow
                        key={s.label}
                        label={`● ${s.label}`}
                        value={`${s.value} · ${Math.round((s.value / srcTotal) * 100)} %`}
                        mono
                        last={idx === snap.srcBreakdown.length - 1}
                      />
                    ))}
                  </>
                );
              })()}
            </V101Card>

            <V101Card>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Customer saving by stage (₹ Cr / yr)</Text>
                <ChartTableToggle mode={pipelineMode} onChange={setPipelineMode} />
              </View>
              <Text style={styles.cardSub}>
                {snap.activePriceBasis
                  ? `At price basis ${snap.activePriceBasis.priceMonth} · ₹${Number(snap.activePriceBasis.lpgPricePerKg || 0).toFixed(2)}/kg`
                  : 'Estimated annual saving on today’s fuel bill'}
              </Text>
              {pipelineMode === 'chart' ? (
                <Svg viewBox="0 0 260 122" width="100%" height={135} style={{ marginTop: 8 }}>
                  {(() => {
                    const stageColors = ['#86B59C', '#68A083', '#4A8A69', '#2F7051', '#1B5E3F', '#0F3D27'];
                    const list = snap.savingByStage;
                    const max = Math.max(...list.map(x => x.value), 0.5);
                    const L = 32;
                    const W = 252;
                    const ih = 86;
                    const T = 10;
                    const slot = (W - L) / Math.max(list.length, 1);
                    const bw = Math.min(22, slot * 0.62);
                    return (
                      <>
                        {[0, 0.5, 1].map(f => (
                          <React.Fragment key={f}>
                            <Line x1={L} x2={W} y1={T + ih - f * ih} y2={T + ih - f * ih} stroke="#E7EAE9" />
                            <SvgText x={L - 4} y={T + ih - f * ih + 3} fontSize="8" fill="#66756D" textAnchor="end">
                              {(max * f).toFixed(1)}
                            </SvgText>
                          </React.Fragment>
                        ))}
                        {list.map((s, i) => {
                          const h = Math.max(s.value > 0 ? 3 : 0, (s.value / max) * ih);
                          const x = L + i * slot + (slot - bw) / 2;
                          const y = T + ih - h;
                          return (
                            <React.Fragment key={s.fullLabel}>
                              <Rect x={x} y={y} width={bw} height={h} rx="4" fill={stageColors[i % stageColors.length]} />
                              <SvgText x={x + bw / 2} y={112} fontSize="7.8" fill="#66756D" textAnchor="middle">
                                {s.shortLabel}
                              </SvgText>
                            </React.Fragment>
                          );
                        })}
                      </>
                    );
                  })()}
                </Svg>
              ) : (
                snap.savingByStage.map((s, idx) => (
                  <KvRow key={s.fullLabel} label={s.fullLabel} value={`₹${s.value.toFixed(2)} Cr`} mono last={idx === snap.savingByStage.length - 1} />
                ))
              )}
            </V101Card>

            <V101Card>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>LPG volume committed by won leads</Text>
                <ChartTableToggle mode={pipelineMode} onChange={setPipelineMode} />
              </View>
              <Text style={styles.cardSub}>Cumulative tonnes per month</Text>
              {pipelineMode === 'chart' ? (
                <Svg viewBox="0 0 260 118" width="100%" height={130} style={{ marginTop: 8 }}>
                  {(() => {
                    const list = snap.wonLpgSeries.length
                      ? snap.wonLpgSeries
                      : [{ label: 'Now', tonnes: 0, cumulativeTonnes: 0 }];
                    const max = Math.max(...list.map(x => x.cumulativeTonnes), 10);
                    const L = 30;
                    const R = 12;
                    const T = 8;
                    const ih = 86;
                    const W = 260;
                    const xOf = (i: number) =>
                      L + (list.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (list.length - 1));
                    const yOf = (v: number) => T + ih - (v / max) * ih;
                    const linePts = list.map((s, i) => `${xOf(i)},${yOf(s.cumulativeTonnes)}`).join(' ');
                    const areaPath = `M${xOf(0)},${T + ih} ` + list.map((s, i) => `L${xOf(i)},${yOf(s.cumulativeTonnes)}`).join(' ') + ` L${xOf(list.length - 1)},${T + ih}Z`;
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
                        <Path d={areaPath} fill={Colors.primary} opacity={0.12} />
                        <Polyline points={linePts} fill="none" stroke={Colors.primary} strokeWidth="2.5" />
                        <Circle cx={xOf(list.length - 1)} cy={yOf(list[list.length - 1].cumulativeTonnes)} r="3.5" fill={Colors.primary} />
                        {list.map((s, i) =>
                          i === 0 || i === list.length - 1 ? (
                            <SvgText key={s.label + i} x={xOf(i)} y={112} fontSize="8" fill="#66756D" textAnchor="middle">
                              {s.label}
                            </SvgText>
                          ) : null,
                        )}
                      </>
                    );
                  })()}
                </Svg>
              ) : (
                <View style={{ marginTop: 8 }}>
                  {snap.wonLpgSeries.map((x, idx) => (
                    <KvRow
                      key={x.label + idx}
                      label={x.label}
                      value={`${x.cumulativeTonnes} T/mo (+${x.tonnes})`}
                      mono
                      last={idx === snap.wonLpgSeries.length - 1}
                    />
                  ))}
                </View>
              )}
            </V101Card>
          </View>
        ) : null}

        {/* ── TAB 3: FIELD ──────────────────────────────────────────────────── */}
        {tab === 'field' && snap ? (
          <View>
            <V101Card>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>{`Visits per ${snap.unit}`}</Text>
                <ChartTableToggle mode={fieldMode} onChange={setFieldMode} />
              </View>
              <Text style={styles.cardSub}>Site check-ins recorded in Field Activity</Text>
              {fieldMode === 'chart' ? (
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
              ) : (
                snap.series.map((s, idx) => (
                  <KvRow key={s.label + idx} label={s.label} value={s.visits} mono last={idx === snap.series.length - 1} />
                ))
              )}
            </V101Card>

            <V101Card>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Visit outcomes</Text>
                <ChartTableToggle mode={fieldMode} onChange={setFieldMode} />
              </View>
              <Text style={styles.cardSub}>What engineers recorded at check-out</Text>
              {fieldMode === 'chart'
                ? renderBarList(snap.visitOutcomes.map(([label, value]) => ({ label, value })))
                : snap.visitOutcomes.map(([label, value], idx) => (
                    <KvRow key={label} label={label} value={value} mono last={idx === snap.visitOutcomes.length - 1} />
                  ))}
            </V101Card>

            <V101Card>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Visits by engineer</Text>
                <ChartTableToggle mode={fieldMode} onChange={setFieldMode} />
              </View>
              <Text style={styles.cardSub}>Share verified within 200 m site radius</Text>
              {fieldMode === 'chart'
                ? renderBarList(
                    snap.visitsByEng.map(e => ({
                      label: e.label,
                      value: e.value,
                      em: e.inRadiusPct != null ? `${e.inRadiusPct}% in radius` : undefined,
                    })),
                  )
                : snap.visitsByEng.map((e, idx) => (
                    <KvRow
                      key={e.label}
                      label={e.label}
                      value={`${e.value} (${e.inRadiusPct ?? 0}%)`}
                      mono
                      last={idx === snap.visitsByEng.length - 1}
                    />
                  ))}
            </V101Card>

            <V101Card>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>When visits happen</Text>
                <ChartTableToggle mode={fieldMode} onChange={setFieldMode} />
              </View>
              <Text style={styles.cardSub}>Day of week vs 2-hour slot</Text>
                {fieldMode === 'chart' ? (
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
                          const shade =
                            val === 0
                              ? '#EBF1ED'
                              : val / mx > 0.65
                                ? Colors.primary
                                : val / mx > 0.35
                                  ? '#6BA587'
                                  : '#C3DCCF';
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
                ) : (
                  <View style={[styles.heatGrid, { marginTop: 10 }]}>
                    <View style={[styles.heatRow, { borderBottomWidth: 1, borderBottomColor: Colors.border, paddingBottom: 4 }]}>
                      <Text style={styles.heatCorner}>Day</Text>
                      {DAYS_HEADER.map(b => (
                        <Text key={b} style={styles.heatColHead}>{b}</Text>
                      ))}
                    </View>
                    {DAYS_ROWS.map((d, ri) => (
                      <View
                        key={d}
                        style={[
                          styles.heatRow,
                          {
                            backgroundColor: ri % 2 === 1 ? Colors.cream : '#FFFFFF',
                            paddingVertical: 5,
                            borderRadius: 4,
                          },
                        ]}
                      >
                        <Text style={styles.heatRowLab}>{d}</Text>
                        {snap.heatMatrix[ri].map((val, ci) => (
                          <Text
                            key={ci}
                            style={{
                              flex: 1,
                              textAlign: 'center',
                              fontFamily: FontFamily.monoMedium,
                              fontSize: 11.5,
                              color: val > 0 ? Colors.text : Colors.textLight,
                            }}
                          >
                            {val}
                          </Text>
                        ))}
                      </View>
                    ))}
                  </View>
                )}
            </V101Card>
          </View>
        ) : null}

        {/* ── TAB 4: VENDORS & PROCUREMENT ──────────────────────────────────── */}
        {tab === 'vendors' && snap ? (
          <View>
            <V101Card>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Vendors by item category</Text>
                <ChartTableToggle mode={vendorsMode} onChange={setVendorsMode} />
              </View>
              <Text style={styles.cardSub}>Active vendors that supply each category</Text>
              {vendorsMode === 'chart'
                ? renderBarList(snap.vendorsByCat.map(([label, value]) => ({ label, value })))
                : snap.vendorsByCat.map(([label, value], idx) => (
                    <KvRow key={label} label={label} value={value} mono last={idx === snap.vendorsByCat.length - 1} />
                  ))}
            </V101Card>

            <V101Card highlight>
              <Text style={styles.cardTitle}>BOQ coverage</Text>
              <Text style={styles.cardSub}>Categories with an active vendor</Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
                <Text style={styles.tileVal}>{`${snap.boqCoverage.covered} / ${snap.boqCoverage.total}`}</Text>
                <Text style={styles.cardSub}>heads covered</Text>
              </View>
              <View style={[styles.barTrack, { marginTop: 6, marginBottom: 6 }]}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${Math.max(4, Math.min(100, Math.round((snap.boqCoverage.covered / Math.max(snap.boqCoverage.total, 1)) * 100)))}%`,
                      backgroundColor: Colors.primary,
                    },
                  ]}
                />
              </View>
              <Text style={styles.cardSub}>
                {snap.boqCoverage.missingCategories.length
                  ? `Without an active vendor: ${snap.boqCoverage.missingCategories.join(' · ')}`
                  : 'All categories covered by active vendors.'}
              </Text>
            </V101Card>

            <V101Card>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Price spread between quotes</Text>
                <ChartTableToggle mode={vendorsMode} onChange={setVendorsMode} />
              </View>
              <Text style={styles.cardSub}>How far the highest quote sits above L1</Text>
              {vendorsMode === 'chart'
                ? renderBarList(
                    snap.quoteSpread.map(q => ({
                      label: q.item,
                      value: q.spreadPct,
                      em: q.label,
                      color: Colors.amber,
                    })),
                  )
                : snap.quoteSpread.map((q, idx) => (
                    <KvRow
                      key={q.item}
                      label={q.item}
                      value={`+${q.spreadPct}% (L1 ₹${q.l1Price})`}
                      mono
                      last={idx === snap.quoteSpread.length - 1}
                    />
                  ))}
            </V101Card>
          </View>
        ) : null}
      </ScrollView>

      {/* Main Export Sheet (XLSX / CSV / PDF) */}
      <Modal transparent visible={showExport} animationType="slide" onRequestClose={() => setShowExport(false)}>
        <Pressable style={{ flex: 1, backgroundColor: '#14201B55' }} onPress={() => setShowExport(false)} accessibilityLabel="Close export" />
        <View style={styles.exportSheet}>
          <Text style={styles.modalTitle}>Export Analytics</Text>
          {(['xlsx', 'csv', 'pdf'] as const).map(format => (
            <Pressable
              key={format}
              style={styles.repRow}
              onPress={() => {
                setShowExport(false);
                const data = buildAnalyticsExportTables();
                const fileName = buildFilterFileName(stateFilter, ownerFilter, range);
                setTimeout(() => void exportTables(data, format, fileName), 250);
              }}
            >
              <Feather
                name={format === 'pdf' ? 'file-text' : format === 'csv' ? 'file' : 'grid'}
                size={22}
                color={Colors.primary}
              />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.cardTitle}>
                  {format === 'pdf' ? 'PDF' : format === 'csv' ? 'CSV (.csv)' : 'Excel (.xlsx)'}
                </Text>
                <Text style={styles.cardSub}>
                  {format === 'pdf'
                    ? 'Formatted print summary'
                    : format === 'csv'
                      ? 'UTF-8 spreadsheet rows · Excel-ready'
                      : 'Multi-sheet workbook · same rows as Table view'}
                </Text>
              </View>
              <Feather name="share" size={18} color={Colors.primary} />
            </Pressable>
          ))}
          <PrimaryButton label="Cancel" variant="outline" onPress={() => setShowExport(false)} />
        </View>
      </Modal>

      {/* Filter Pickers */}
      <PickerSheet
        visible={pickerKind === 'range'}
        title="Select date range"
        selected={range}
        options={ANALYTICS_RANGE_OPTIONS.map(([k, lab]) => ({ value: k, label: lab }))}
        onSelect={v => {
          const next = v as LiveAnalyticsRangeKey;
          setRange(next);
          if (next === 'custom') setShowCustomDates(true);
          else setShowCustomDates(false);
        }}
        onClose={() => setPickerKind(null)}
      />
      <PickerSheet
        visible={pickerKind === 'state'}
        title="Filter by state"
        selected={stateFilter}
        options={[
          { value: 'all', label: 'All states' },
          ...(snap?.statesList || []).map(s => ({ value: s.name, label: s.name })),
        ]}
        onSelect={handleSelectState}
        onClose={() => setPickerKind(null)}
      />
      <PickerSheet
        visible={pickerKind === 'owner'}
        title="Filter by sales engineer"
        selected={ownerFilter}
        options={ownerOptions}
        onSelect={handleSelectOwner}
        onClose={() => setPickerKind(null)}
      />
      <PickerSheet
        visible={pickerKind === 'priceBasis'}
        title="Select price basis history"
        selected={priceBasisId}
        options={[
          { value: 'latest', label: 'Latest / In force' },
          ...priceBases.map(pb => ({
            value: pb.id,
            label: `${pb.priceMonth} · ₹${Number(pb.lpgPricePerKg || 0).toFixed(2)}/kg (eff ${formatDMY(pb.effectiveFrom)})`,
          })),
        ]}
        onSelect={setPriceBasisId}
        onClose={() => setPickerKind(null)}
      />

      {/* Unified Reports Filters Sheet (matching V101 design screen 066) */}
      <Modal transparent visible={showFiltersSheet} animationType="slide" onRequestClose={() => setShowFiltersSheet(false)}>
        <Pressable style={{ flex: 1, backgroundColor: '#14201B55' }} onPress={() => setShowFiltersSheet(false)} />
        <ScrollView style={[styles.exportSheet, { maxHeight: '86%', borderTopLeftRadius: 18, borderTopRightRadius: 18 }]} keyboardShouldPersistTaps="handled">
          <Text style={styles.modalTitle}>Filters</Text>

          <Text style={[styles.barLab, { marginTop: 12, marginBottom: 6 }]}>Date range</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {ANALYTICS_RANGE_OPTIONS.map(([k, lab]) => (
              <FilterChip
                key={k}
                label={lab}
                active={draftRange === k}
                onPress={() => {
                  setDraftRange(k);
                  setCustomDateError('');
                }}
              />
            ))}
          </View>
          {draftRange === 'custom' ? (
            <View style={{ marginTop: 8 }}>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <TextInput
                  style={[styles.dateInput, !!customDateError && { borderColor: Colors.red }]}
                  value={draftFrom}
                  onChangeText={v => {
                    setDraftFrom(v);
                    setCustomDateError('');
                  }}
                  placeholder="From YYYY-MM-DD"
                />
                <Text style={styles.selectSmall}>to</Text>
                <TextInput
                  style={[styles.dateInput, !!customDateError && { borderColor: Colors.red }]}
                  value={draftTo}
                  onChangeText={v => {
                    setDraftTo(v);
                    setCustomDateError('');
                  }}
                  placeholder="To YYYY-MM-DD"
                />
              </View>
              {customDateError ? (
                <Text style={{ fontFamily: FontFamily.semibold, fontSize: 11, color: Colors.red, marginTop: 4 }}>
                  {customDateError}
                </Text>
              ) : null}
            </View>
          ) : null}

          <Text style={[styles.barLab, { marginTop: 14, marginBottom: 6 }]}>State</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <FilterChip
              label="All"
              active={draftState === 'all'}
              onPress={() => {
                setDraftState('all');
                setDraftOwner('all');
              }}
            />
            {(snap?.statesList || []).map(s => (
              <FilterChip
                key={s.id}
                label={s.name}
                active={draftState === s.name}
                onPress={() => {
                  setDraftState(s.name);
                  const curMatch = (snap?.ownersList || []).find(o => o.name === draftOwner);
                  if (curMatch?.stateName && curMatch.stateName !== s.name) {
                    setDraftOwner('all');
                  }
                }}
              />
            ))}
          </View>

          {isManager ? (
            <>
              <Text style={[styles.barLab, { marginTop: 14, marginBottom: 6 }]}>
                {draftState === 'all' ? 'Sales engineer' : `Sales engineer · narrowed to ${draftState}`}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <FilterChip
                  label={draftState === 'all' ? 'All engineers' : `All engineers in ${draftState}`}
                  active={draftOwner === 'all'}
                  onPress={() => setDraftOwner('all')}
                />
                {(snap?.ownersList || [])
                  .filter(o => draftState === 'all' || !o.stateName || o.stateName === draftState)
                  .map(o => (
                    <FilterChip
                      key={o.id}
                      label={o.stateName ? `${o.name} · ${o.stateName}` : o.name}
                      active={draftOwner === o.name}
                      onPress={() => {
                        setDraftOwner(o.name);
                        if (o.stateName) setDraftState(o.stateName);
                      }}
                    />
                  ))}
              </View>
            </>
          ) : null}

          <Text style={[styles.barLab, { marginTop: 14, marginBottom: 6 }]}>Price basis history</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <FilterChip label="Latest / In force" active={draftBasisId === 'latest'} onPress={() => setDraftBasisId('latest')} />
            {priceBases.slice(0, 6).map(pb => (
              <FilterChip
                key={pb.id}
                label={`${pb.priceMonth} (₹${Number(pb.lpgPricePerKg || 0).toFixed(0)}/kg)`}
                active={draftBasisId === pb.id}
                onPress={() => setDraftBasisId(pb.id)}
              />
            ))}
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 18, marginBottom: 24 }}>
            <PrimaryButton
              label="Reset"
              variant="outline"
              onPress={() => {
                setDraftRange('6');
                setDraftState('all');
                setDraftOwner('all');
                setDraftBasisId('latest');
                setCustomDateError('');
              }}
              style={{ flex: 1 }}
            />
            <PrimaryButton label="Apply" onPress={applyCombinedFilters} style={{ flex: 2 }} />
          </View>
        </ScrollView>
      </Modal>

      {/* Analytics KPI Drilldown Modal */}
      <Modal visible={!!drillTitle} animationType="slide" onRequestClose={() => setDrillTitle(null)}>
        <View style={styles.screen}>
          <V101Header title={drillTitle || 'Records'} showBack onBack={() => setDrillTitle(null)} />
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <Text style={styles.cardSub}>{`${drillItems.length} matching records`}</Text>
            {drillItems.map(l => (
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
                    <Text style={styles.barLab}>{l.companyName}</Text>
                    <TagPill label={l.stage} tone="grn" />
                  </View>
                  <Text style={styles.cardSub}>{`${l.code} · ${l.owner} · ${l.state || '—'}`}</Text>
                </V101Card>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>

      {/* Live Server Report Viewer Modal (Reports 01–17) */}
      <Modal visible={!!openReportDef && !!openReportRun} animationType="slide" onRequestClose={() => setOpenReportDef(null)}>
        {openReportDef && openReportRun ? (
          <View style={styles.screen}>
            <V101Header
              title={`Report ${String(openReportDef.no).padStart(2, '0')}`}
              showBack
              onBack={() => setOpenReportDef(null)}
              rightText={repTableView ? 'Charts' : 'Table'}
              onRightText={() => setRepTableView(v => !v)}
            />
            <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
              <Text style={styles.modalTitle}>{openReportDef.title}</Text>
              <Text style={styles.cardSub}>{openReportDef.sub}</Text>
              {openReportDef.source ? (
                <Text style={[styles.cardSub, { color: Colors.primary, marginTop: 4 }]}>
                  {`Source: ${openReportDef.source}`}
                </Text>
              ) : null}

              {/* Period chips */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginVertical: 10 }}>
                {REPORT_PERIODS.map(([k, lab]) => (
                  <FilterChip
                    key={k}
                    label={lab}
                    active={repPeriod === k}
                    onPress={() => {
                      setRepPeriod(k);
                      if (k !== 'custom') {
                        void executeReport(openReportDef.no, { period: k });
                      }
                    }}
                  />
                ))}
              </ScrollView>

              {repPeriod === 'custom' ? (
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10, alignItems: 'center' }}>
                  <TextInput
                    style={styles.dateInput}
                    value={repCustomFrom}
                    onChangeText={setRepCustomFrom}
                    placeholder="From YYYY-MM-DD"
                  />
                  <Text style={styles.selectSmall}>to</Text>
                  <TextInput
                    style={styles.dateInput}
                    value={repCustomTo}
                    onChangeText={setRepCustomTo}
                    placeholder="To YYYY-MM-DD"
                  />
                  <PrimaryButton
                    small
                    label="Run"
                    onPress={() => void executeReport(openReportDef.no, { period: 'custom', fromDate: repCustomFrom, toDate: repCustomTo })}
                  />
                </View>
              ) : null}

              {/* Column Filters + Sort + Price-Basis Date Picker */}
              <ReportFilters
                report={openReportDef}
                values={repFilters}
                allChoices={repBaseChoices}
                onChange={next => {
                  setRepFilters(next);
                  void executeReport(openReportDef.no, { filters: next });
                }}
              />

              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                {PRICE_BASIS_REPORT_NOS.has(openReportDef.no) ? (
                  <FilterChip
                    label={repAsOfDate ? `As of ${repAsOfDate}` : `As of ${openReportRun.asOfDate}`}
                    active={!!repAsOfDate}
                    chevron
                    onPress={() => setRepPicker('asOf')}
                  />
                ) : null}
                <FilterChip
                  label={repSortBy ? `Sort: ${repSortBy} (${repSortOrder})` : 'Sort rows'}
                  active={!!repSortBy}
                  chevron
                  onPress={() => setRepPicker('sort')}
                />
                {repSortBy ? (
                  <FilterChip
                    label={repSortOrder === 'asc' ? '↑ Asc' : '↓ Desc'}
                    onPress={() => {
                      const nextOrder = repSortOrder === 'asc' ? 'desc' : 'asc';
                      setRepSortOrder(nextOrder);
                      void executeReport(openReportDef.no, { sortBy: repSortBy, sortOrder: nextOrder });
                    }}
                  />
                ) : null}
              </View>

              <Text style={styles.cardSub}>
                {`${openReportRun.total} matching rows · ${openReportRun.periodLabel || `as on ${formatDMY(openReportRun.asOfDate)}`}${openReportRun.filterLabel ? ` · ${openReportRun.filterLabel}` : ''}${loadingReport === openReportDef.no ? ' · refreshing…' : ''}`}
              </Text>

              {/* Excel / CSV / PDF Download Buttons */}
              <View style={{ flexDirection: 'row', gap: 8, marginVertical: 10 }}>
                <PrimaryButton
                  small
                  label={exportingReport === 'xlsx' ? 'Exporting…' : 'Excel (.xlsx)'}
                  disabled={exportingReport !== null}
                  onPress={() => void handleExportOpenReport('xlsx')}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  small
                  variant="outline"
                  label={exportingReport === 'csv' ? 'Exporting…' : 'CSV (.csv)'}
                  disabled={exportingReport !== null}
                  onPress={() => void handleExportOpenReport('csv')}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  small
                  variant="outline"
                  label={exportingReport === 'pdf' ? 'Exporting…' : 'PDF'}
                  disabled={exportingReport !== null}
                  onPress={() => void handleExportOpenReport('pdf')}
                  style={{ flex: 0.7 }}
                />
              </View>

              {/* Server-Computed KPIs (respecting unavailableColumns) */}
              <View style={styles.tileGrid}>
                {(openReportRun.kpis || []).map(k => {
                  const isUnavailable =
                    k.key &&
                    Array.isArray(openReportRun.unavailableColumns) &&
                    openReportRun.unavailableColumns.includes(k.key);
                  return (
                    <View key={k.label} style={styles.kpiTile}>
                      <Text style={styles.tileLab}>{k.label}</Text>
                      <Text style={[styles.tileVal, k.color ? { color: Colors.primary } : undefined]}>
                        {isUnavailable ? '—' : fmtReportValue(k.value, k.fmt)}
                      </Text>
                      {k.note ? <Text style={styles.tileSub}>{k.note}</Text> : null}
                    </View>
                  );
                })}
              </View>

              {/* Server Breakdowns (Charts or Table view, aggregating all stacked series) */}
              {(openReportRun.charts || []).map(c => {
                const seriesLabels =
                  Array.isArray(c.series) && c.series.some(s => s !== null && s !== '')
                    ? c.series.map(s => String(s || ''))
                    : null;
                const seriesColors = [Colors.primary, '#D6A63A', '#6B7280', '#2F5D8A', '#C4122F'];
                const cats = (c.categories || [])
                  .map(cat => {
                    const vals = Array.isArray(cat.values) ? cat.values.map(v => Number(v || 0)) : [0];
                    const total = vals.reduce((a, b) => a + b, 0);
                    return { category: String(cat.category ?? '—'), vals, total };
                  })
                  .filter(cat => cat.total > 0)
                  .slice(0, 8);
                if (!cats.length) return null;
                const maxTotal = Math.max(...cats.map(cat => cat.total), 1);
                const fmtKind = c.fmt || 'int';
                return (
                  <V101Card key={c.title}>
                    <Text style={styles.cardTitle}>{c.title}</Text>
                    {seriesLabels ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4, marginBottom: 4 }}>
                        {seriesLabels.map((sLab, sIdx) => (
                          <Text key={sLab + sIdx} style={[styles.tileSub, { color: seriesColors[sIdx % seriesColors.length], fontFamily: FontFamily.semibold }]}>
                            {`● ${sLab}`}
                          </Text>
                        ))}
                      </View>
                    ) : null}
                    {repTableView ? (
                      cats.map((cat, idx) => (
                        <KvRow
                          key={cat.category}
                          label={cat.category}
                          value={
                            seriesLabels && cat.vals.length > 1
                              ? `${fmtReportValue(cat.total, fmtKind)} (${cat.vals.map(v => Math.round(v)).join(' / ')})`
                              : fmtReportValue(cat.total, fmtKind)
                          }
                          mono
                          last={idx === cats.length - 1}
                        />
                      ))
                    ) : (
                      cats.map(cat => (
                        <View key={cat.category} style={styles.barItem}>
                          <View style={styles.barTop}>
                            <Text style={styles.barLab}>{cat.category}</Text>
                            <Text style={styles.barVal}>{fmtReportValue(cat.total, fmtKind)}</Text>
                          </View>
                          <View style={[styles.barTrack, { flexDirection: 'row' }]}>
                            {cat.vals.length > 1 && cat.total > 0 ? (
                              cat.vals.map((v, vIdx) =>
                                v > 0 ? (
                                  <View
                                    key={vIdx}
                                    style={{
                                      width: `${Math.max(2, Math.round((v / maxTotal) * 100))}%`,
                                      height: '100%',
                                      backgroundColor: seriesColors[vIdx % seriesColors.length],
                                    }}
                                  />
                                ) : null,
                              )
                            ) : (
                              <View
                                style={[
                                  styles.barFill,
                                  {
                                    width: `${Math.max(4, Math.min(100, Math.round((cat.total / maxTotal) * 100)))}%`,
                                    backgroundColor: Colors.primary,
                                  },
                                ]}
                              />
                            )}
                          </View>
                        </View>
                      ))
                    )}
                  </V101Card>
                );
              })}

              {/* Rows preview or full horizontal Table view */}
              {repTableView ? (
                <>
                  <SectionLabel right={`showing ${Math.min(200, openReportDef.rows.length)} of ${openReportRun.total} rows`}>Table view</SectionLabel>
                  <ScrollView horizontal showsHorizontalScrollIndicator style={{ marginBottom: 16 }}>
                    <View style={{ borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, overflow: 'hidden', backgroundColor: '#FFF' }}>
                      {(() => {
                        const visCols = openReportDef.cols.filter(c => c[3] > 0);
                        const isNumFmt = (t?: string) => ['int', 'num', 'inr', 'inr2', 'pct', 'dec', 'dec1', 'kg', 'km', 'min'].includes(t || '');
                        const shownRows = openReportDef.rows.slice(0, 200);
                        return (
                          <>
                            <View style={{ flexDirection: 'row', backgroundColor: Colors.cream, borderBottomWidth: 1, borderBottomColor: Colors.border }}>
                              {visCols.map(c => (
                                <Text
                                  key={c[0]}
                                  style={{
                                    width: Math.max(96, Math.min(180, (c[3] || 14) * 7)),
                                    paddingHorizontal: 8,
                                    paddingVertical: 7,
                                    fontFamily: FontFamily.bold,
                                    fontSize: 10.5,
                                    color: Colors.textMuted,
                                    textAlign: isNumFmt(c[2]) ? 'right' : 'left',
                                  }}
                                  numberOfLines={1}
                                >
                                  {c[1]}
                                </Text>
                              ))}
                            </View>
                            {!shownRows.length ? (
                              <Text style={[styles.emptyText, { paddingHorizontal: 10 }]}>No rows match the selected filters.</Text>
                            ) : (
                              shownRows.map((row, rIdx) => (
                                <View
                                  key={rIdx}
                                  style={{
                                    flexDirection: 'row',
                                    backgroundColor: rIdx % 2 === 1 ? Colors.cream : '#FFFFFF',
                                    borderBottomWidth: rIdx === shownRows.length - 1 ? 0 : 1,
                                    borderBottomColor: Colors.border,
                                  }}
                                >
                                  {visCols.map(c => {
                                    const raw = row[openReportDef.ix?.[c[0]] ?? 0];
                                    const numCol = isNumFmt(c[2]);
                                    return (
                                      <Text
                                        key={c[0]}
                                        style={{
                                          width: Math.max(96, Math.min(180, (c[3] || 14) * 7)),
                                          paddingHorizontal: 8,
                                          paddingVertical: 7,
                                          fontFamily: numCol ? FontFamily.monoMedium : FontFamily.regular,
                                          fontSize: 11.5,
                                          color: Colors.text,
                                          textAlign: numCol ? 'right' : 'left',
                                        }}
                                        numberOfLines={2}
                                      >
                                        {fmtReportValue(raw, c[2])}
                                      </Text>
                                    );
                                  })}
                                </View>
                              ))
                            )}
                          </>
                        );
                      })()}
                    </View>
                  </ScrollView>
                </>
              ) : (
                <>
                  <SectionLabel right={`showing ${Math.min(50, openReportDef.rows.length)} of ${openReportRun.total}`}>
                    Rows
                  </SectionLabel>
                  <V101Card style={{ paddingVertical: 4 }}>
                    {!openReportDef.rows.length ? (
                      <Text style={styles.emptyText}>No rows match the selected filters.</Text>
                    ) : (
                      openReportDef.rows.slice(0, 50).map((row, idx, arr) => {
                        const visCols = openReportDef.cols.filter(c => c[3] > 0);
                        const first = fmtReportValue(row[openReportDef.ix?.[visCols[0]?.[0] || ''] ?? 0], visCols[0]?.[2]);
                        const second = fmtReportValue(row[openReportDef.ix?.[visCols[1]?.[0] || ''] ?? 1], visCols[1]?.[2]);
                        const rest = visCols
                          .slice(2, 6)
                          .map(c => `${c[1]}: ${fmtReportValue(row[openReportDef.ix?.[c[0]] ?? 0], c[2])}`)
                          .join(' · ');
                        return (
                          <View key={idx} style={[styles.repRow, idx === arr.length - 1 && { borderBottomWidth: 0 }]}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.barLab}>{`${first} · ${second}`}</Text>
                              <Text style={styles.cardSub}>{rest}</Text>
                            </View>
                          </View>
                        );
                      })
                    )}
                  </V101Card>
                </>
              )}
            </ScrollView>
          </View>
        ) : null}

        <PickerSheet
          visible={repPicker === 'asOf'}
          title="Select price basis effective date"
          selected={repAsOfDate}
          options={[
            { value: '', label: `Today (${todayStr})` },
            ...priceBases.map(pb => ({
              value: pb.effectiveFrom,
              label: `${pb.priceMonth} · ₹${Number(pb.lpgPricePerKg || 0).toFixed(2)}/kg (${formatDMY(pb.effectiveFrom)})`,
            })),
          ]}
          onSelect={val => {
            setRepAsOfDate(val);
            if (openReportDef) void executeReport(openReportDef.no, { asOfDate: val });
          }}
          onClose={() => setRepPicker(null)}
        />
        <PickerSheet
          visible={repPicker === 'sort'}
          title="Sort report by column"
          selected={repSortBy}
          options={[
            { value: '', label: 'Default order' },
            ...(openReportDef?.cols || []).filter(c => c[3] > 0).map(c => ({ value: c[0], label: c[1] })),
          ]}
          onSelect={val => {
            setRepSortBy(val);
            if (openReportDef) void executeReport(openReportDef.no, { sortBy: val });
          }}
          onClose={() => setRepPicker(null)}
        />
      </Modal>
    </View>
  );
}

// ─── Preview Reports Screen (`__DEV__ && isPreview`) ──────────────────────────

function PreviewReportsScreen() {
  const user = useAuthStore(s => s.user);
  const isAdmin = user?.role.key === 'ADMIN';
  const { leads, vendorsDir, vendorItems } = useV101Store();

  const [tab, setTab] = useState<ReportsTab>('overview');
  const [range, setRange] = useState<AnalyticsRangeKey>('6');
  const [stateFilter, setStateFilter] = useState<string>('all');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [chartMode, setChartMode] = useState<'chart' | 'table'>('chart');

  const previewVendorsByCat = useMemo<Array<[string, number]>>(() => {
    const counts: Record<string, number> = {};
    vendorsDir.filter(v => v.st !== 'Blacklisted').forEach(v => {
      counts[v.cat] = (counts[v.cat] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [vendorsDir]);

  const previewQuoteSpread = useMemo<Array<[string, number, string]>>(() => {
    return vendorItems
      .filter(g => g.q.length >= 2)
      .map(g => {
        const prices = g.q.map(x => x.price).filter(p => p > 0);
        if (prices.length < 2) return null;
        const min = Math.min(...prices);
        const max = Math.max(...prices);
        const pct = min > 0 ? Math.round(((max - min) / min) * 100) : 0;
        return [g.item, pct, `+${pct}% above L1`] as [string, number, string];
      })
      .filter((x): x is [string, number, string] => Boolean(x))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
  }, [vendorItems]);

  const [pickerKind, setPickerKind] = useState<'range' | 'state' | 'owner' | null>(null);
  const [drillTitle, setDrillTitle] = useState<string | null>(null);
  const [drillLeadIds, setDrillLeadIds] = useState<string[]>([]);

  const [repSearch, setRepSearch] = useState('');
  const [openReport, setOpenReport] = useState<V101ReportDef | null>(null);
  const [repPeriod, setRepPeriod] = useState<ReportPeriodKey>('all');
  const [repFilters, setRepFilters] = useState<Record<string, string>>({});
  const [showExport, setShowExport] = useState(false);

  const snap = useMemo(
    () => buildAnalyticsSnapshot({ range, stateFilter, ownerFilter, leads }),
    [range, stateFilter, ownerFilter, leads],
  );

  const openDrill = (title: string, items: typeof snap.curCreated) => {
    setDrillTitle(title);
    setDrillLeadIds(items.map(l => l.id));
  };

  const drillLeads = useMemo(() => leads.filter(l => drillLeadIds.includes(l.id)), [leads, drillLeadIds]);

  const filteredReports = useMemo(() => {
    const q = repSearch.trim().toLowerCase();
    return ALL_REPORTS.filter(r => !q || `${r.no} ${r.title} ${r.sub}`.toLowerCase().includes(q));
  }, [repSearch]);

  const openRepRows = useMemo(
    () => (openReport ? filterReportRows(openReport, repPeriod, repFilters) : []),
    [openReport, repPeriod, repFilters],
  );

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

  function snapshotTables(): Table[] {
    const summary: Table = {
      title: [snap.desc.title, stateFilter, ownerFilter].join(' · '),
      columns: ['Metric', 'Current', 'Previous'],
      rows: [
        ['Leads created', snap.cur.created, snap.prev.created],
        ['Proposals', snap.cur.proposals, snap.prev.proposals],
        ['Won', snap.cur.won, snap.prev.won],
        ['Win rate (%)', snap.cur.winRate, snap.prev.winRate],
        ['Saving (Cr)', snap.cur.savingCr, snap.prev.savingCr],
        ['Visits', snap.cur.visits, snap.prev.visits],
        ['Days to proposal', snap.cur.avgTtp, null],
      ],
    };
    if (tab === 'vendors') {
      return [
        { title: 'Vendors by category', columns: ['Category', 'Vendors'], rows: previewVendorsByCat },
        { title: 'Quote spread', columns: ['Item', 'Spread (%)', 'Comparison'], rows: previewQuoteSpread },
      ];
    }
    if (tab === 'field') {
      return [
        summary,
        { title: 'Visits', columns: ['Engineer', 'Visits'], rows: snap.visitsByEng.map(([k, v]) => [k, v]) },
        { title: 'Visit times', columns: ['Day', ...DAYS_HEADER], rows: snap.heatMatrix.map((r, i) => [DAYS_ROWS[i], ...r]) },
      ];
    }
    if (tab === 'pipeline') {
      return [
        summary,
        { title: 'Fuel', columns: ['Fuel', 'Count'], rows: snap.fuelBreakdown.map(([k, v]) => [k, v]) },
        { title: 'Plant types', columns: ['Plant', 'Count'], rows: snap.plantBreakdown.map(([k, v]) => [k, v]) },
        { title: 'Sources', columns: ['Source', 'Count'], rows: snap.srcBreakdown.map(s => [s.label, s.value]) },
        { title: 'Savings by stage', columns: ['Stage', 'Savings (Cr)'], rows: snap.savingByStage.map(s => [s.fullLabel, s.value]) },
      ];
    }
    return [
      summary,
      { title: 'Trend', columns: ['Period', 'Created', 'Won', 'Visits'], rows: snap.series.map(s => [s.label, s.created, s.won, s.visits]) },
      { title: 'Report library', columns: ['Report', 'Details'], rows: filteredReports.map(r => [r.title, r.sub]) },
    ];
  }

  function exportReport(report: V101ReportDef, format: ExportFormat) {
    const cols = report.cols.filter(c => c[3] > 0);
    const indexes = cols.map(c => report.ix?.[c[0]] ?? report.cols.indexOf(c));
    void exportTables(
      [{ title: report.title, columns: cols.map(c => c[1]), rows: openRepRows.map(row => indexes.map(i => row[i] ?? null)) }],
      format,
    );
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
        <BreadcrumbBar parts={['More', 'Reports & analytics (Preview)']} />

        <SegmentedTabs<ReportsTab>
          small
          value={tab}
          onChange={setTab}
          options={[
            { key: 'overview', label: 'Overview' },
            { key: 'pipeline', label: 'Pipeline' },
            { key: 'field', label: 'Field' },
            { key: 'vendors', label: 'Vendors' },
          ]}
        />

        {tab !== 'vendors' ? (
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
                <ChartTableToggle mode={chartMode} onChange={setChartMode} />
              </View>
              {chartMode === 'chart' ? (
                <Svg viewBox="0 0 260 120" width="100%" height={140} style={{ marginTop: 8 }}>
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
                    return (
                      <>
                        <Polyline points={list.map((s, i) => `${xOf(i)},${yOf(s.created)}`).join(' ')} fill="none" stroke="#9AA7A0" strokeWidth="2" />
                        <Polyline points={list.map((s, i) => `${xOf(i)},${yOf(s.won)}`).join(' ')} fill="none" stroke={Colors.primary} strokeWidth="2.5" />
                      </>
                    );
                  })()}
                </Svg>
              ) : (
                snap.series.map(s => <KvRow key={s.label} label={s.label} value={`${s.created} created · ${s.won} won`} mono />)
              )}
            </V101Card>

            <SectionLabel>{`Report library · ${filteredReports.length} reports`}</SectionLabel>
            <SearchBar value={repSearch} onChangeText={setRepSearch} placeholder="Search report number or title…" />
            <V101Card style={{ paddingVertical: 4 }}>
              {filteredReports.map((rep, idx) => (
                <Pressable
                  key={rep.no}
                  style={[styles.repRow, idx === filteredReports.length - 1 && { borderBottomWidth: 0 }]}
                  onPress={() => {
                    if (rep.no === 17 && !isAdmin) {
                      Alert.alert('Admin Only', 'Report 17 (Retail margin - Admin only) is restricted to Admin users.');
                      return;
                    }
                    setRepPeriod('all');
                    setRepFilters({});
                    setOpenReport(rep);
                  }}
                >
                  <View style={styles.repNumBox}>
                    <Text style={styles.repNum}>{String(rep.no).padStart(2, '0')}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.barLab}>{rep.title}</Text>
                    <Text style={styles.cardSub} numberOfLines={1}>{`${rep.rows.length} rows · ${rep.sub}`}</Text>
                  </View>
                  <Text style={styles.openLink}>Open ›</Text>
                </Pressable>
              ))}
            </V101Card>
          </View>
        ) : null}

        {tab === 'pipeline' ? (
          <View>
            <V101Card>
              <Text style={styles.cardTitle}>Pipeline funnel</Text>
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
              {renderBarList(snap.fuelBreakdown.map(([label, value]) => ({ label, value })))}
            </V101Card>
            <V101Card>
              <Text style={styles.cardTitle}>Leads by plant type</Text>
              {renderBarList(snap.plantBreakdown.map(([label, value]) => ({ label, value })))}
            </V101Card>
            <V101Card>
              <Text style={styles.cardTitle}>Leads by source</Text>
              {snap.srcBreakdown.map(s => (
                <KvRow key={s.label} label={`● ${s.label}`} value={s.value} mono />
              ))}
            </V101Card>
          </View>
        ) : null}

        {tab === 'field' ? (
          <View>
            <V101Card>
              <Text style={styles.cardTitle}>Visits by engineer</Text>
              {renderBarList(snap.visitsByEng.map(([label, value]) => ({ label, value, em: '92% in radius' })))}
            </V101Card>
            <V101Card>
              <Text style={styles.cardTitle}>When visits happen</Text>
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
                    {snap.heatMatrix[ri].map((val, ci) => (
                      <View key={ci} style={[styles.heatCell, { backgroundColor: val > 0 ? Colors.primary : '#EBF1ED' }]}>
                        <Text style={[styles.heatCellTxt, { color: val > 0 ? '#FFF' : Colors.text }]}>{val}</Text>
                      </View>
                    ))}
                  </View>
                ))}
              </View>
            </V101Card>
          </View>
        ) : null}

        {tab === 'vendors' ? (
          <View>
            <V101Card>
              <Text style={styles.cardTitle}>Vendors by item category</Text>
              {renderBarList(previewVendorsByCat.map(([label, value]) => ({ label, value })))}
            </V101Card>
            <V101Card>
              <Text style={styles.cardTitle}>Price spread between quotes</Text>
              {renderBarList(previewQuoteSpread.map(([label, value, em]) => ({ label, value, em, color: Colors.amber })), 25)}
            </V101Card>
          </View>
        ) : null}
      </ScrollView>

      <Modal transparent visible={showExport} animationType="slide" onRequestClose={() => setShowExport(false)}>
        <Pressable style={{ flex: 1, backgroundColor: '#14201B55' }} onPress={() => setShowExport(false)} />
        <View style={styles.exportSheet}>
          <Text style={styles.modalTitle}>Export</Text>
          {(['xlsx', 'csv', 'pdf'] as const).map(format => (
            <Pressable
              key={format}
              style={styles.repRow}
              onPress={() => {
                setShowExport(false);
                const data = snapshotTables();
                const fileName = buildFilterFileName(stateFilter, ownerFilter, range);
                setTimeout(() => void exportTables(data, format, fileName), 250);
              }}
            >
              <Feather name={format === 'pdf' ? 'file-text' : format === 'csv' ? 'file' : 'grid'} size={22} color={Colors.primary} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.cardTitle}>
                  {format === 'pdf' ? 'PDF' : format === 'csv' ? 'CSV (.csv)' : 'Excel (.xlsx)'}
                </Text>
                <Text style={styles.cardSub}>Preview dataset export</Text>
              </View>
              <Feather name="share" size={18} color={Colors.primary} />
            </Pressable>
          ))}
          <PrimaryButton label="Cancel" variant="outline" onPress={() => setShowExport(false)} />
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

      <Modal visible={!!drillTitle} animationType="slide" onRequestClose={() => setDrillTitle(null)}>
        <View style={styles.screen}>
          <V101Header title={drillTitle || 'Leads'} showBack onBack={() => setDrillTitle(null)} />
          <ScrollView contentContainerStyle={styles.scrollContent}>
            {drillLeads.map(l => (
              <V101Card key={l.id}>
                <Text style={styles.barLab}>{l.n}</Text>
                <Text style={styles.cardSub}>{`${l.id} · ${l.owner} · ${l.state}`}</Text>
              </V101Card>
            ))}
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={!!openReport} animationType="slide" onRequestClose={() => setOpenReport(null)}>
        {openReport ? (
          <View style={styles.screen}>
            <V101Header title={`Report ${String(openReport.no).padStart(2, '0')}`} showBack onBack={() => setOpenReport(null)} />
            <ScrollView contentContainerStyle={styles.scrollContent}>
              <Text style={styles.modalTitle}>{openReport.title}</Text>
              <Text style={styles.cardSub}>{openReport.sub}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginVertical: 10 }}>
                {REPORT_PERIODS.filter(([k]) => k !== 'custom').map(([k, lab]) => (
                  <FilterChip key={k} label={lab} active={repPeriod === k} onPress={() => setRepPeriod(k)} />
                ))}
              </ScrollView>
              <ReportFilters report={openReport} values={repFilters} onChange={setRepFilters} />
              <Text style={styles.cardSub}>{`${openRepRows.length} of ${openReport.rows.length} rows`}</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginVertical: 10 }}>
                <PrimaryButton small label="Excel (.xlsx)" onPress={() => exportReport(openReport, 'xlsx')} style={{ flex: 1 }} />
                <PrimaryButton small variant="outline" label="CSV (.csv)" onPress={() => exportReport(openReport, 'csv')} style={{ flex: 1 }} />
                <PrimaryButton small variant="outline" label="PDF" onPress={() => exportReport(openReport, 'pdf')} style={{ flex: 0.7 }} />
              </View>
              <View style={styles.tileGrid}>
                {openReport.kpis.map(k => (
                  <View key={k.label} style={styles.kpiTile}>
                    <Text style={styles.tileLab}>{k.label}</Text>
                    <Text style={styles.tileVal}>{fmtReportValue(evalReportKpi(openReport, openRepRows, k), k.fmt)}</Text>
                  </View>
                ))}
              </View>
              {openReport.breakdowns.map(b => {
                const bd = computeBreakdown(openReport, openRepRows, b);
                if (!bd.cats.length) return null;
                return (
                  <V101Card key={b.title}>
                    <Text style={styles.cardTitle}>{b.title}</Text>
                    {renderBarList(bd.cats.slice(0, 8).map(c => ({ label: c.cat, value: Math.round(c.tot * 10) / 10 })))}
                  </V101Card>
                );
              })}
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
    borderRadius: 16,
    padding: 10,
    borderWidth: 0,
    marginTop: 10,
    marginBottom: 6,
  },
  scopeBanner: {
    backgroundColor: Colors.primarySoft,
    borderRadius: Radius.md,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 10,
  },
  scopeTxt: {
    fontFamily: FontFamily.semibold,
    fontSize: 11,
    color: Colors.primary,
  },
  dateInput: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontFamily: FontFamily.monoMedium,
    fontSize: 11.5,
    color: Colors.text,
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
    borderRadius: 14,
    borderWidth: 0,
    padding: 9,
  },
  tileLab: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    letterSpacing: 0.45,
    textTransform: 'uppercase',
    color: Colors.textMuted,
  },
  tileVal: { fontFamily: FontFamily.extraBold, fontSize: 18, color: Colors.text, marginTop: 2 },
  tileSub: { fontFamily: FontFamily.regular, fontSize: 9.5, color: Colors.textMuted, marginTop: 2 },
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
  exportSheet: { backgroundColor: 'white', padding: 20, paddingBottom: 36, gap: 12 },
});
