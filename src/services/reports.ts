import { hasModuleAccess, type ModulePermission } from '../auth/roles';
import { request } from '../lib/api';
import { downloadAuthenticatedFile, type ExportFormat } from '../lib/exportTables';
import { istTodayString } from '../checkins/utils';
import { ALL_REPORTS, periodRange, type ReportBreakdownDef, type ReportCol, type ReportKpiDef, type ReportPeriodKey, type V101ReportDef } from '../v101/reportsEngine';
import type { Table } from '../v101/documents';
import { getDashboard, type DashboardPayload, type DashboardRangeKey, type ServerEmployee } from './dashboard';
import { getLeadOptions, isClosedStage, listAllSegmentLeads, toNumber, type LeadOption, type LeadOptions, type ServerLead } from './leads';
import {
  extractFuelBenchmarks,
  listPriceBases,
  listProposals,
  selectEffectivePriceBasis,
  type ServerPriceBasis,
  type ServerProposalRecord,
} from './priceBases';
import { type ServerVendor, type ServerVendorQuote } from './procurement';
import type { ServerFieldVisit } from './fieldActivity';

type AnalyticsServerLead = ServerLead & {
  wonAt?: string | null;
  proposalSentAt?: string | null;
  state?: string;
  ownerName?: string;
  monthlySavings?: number | string;
};

// ─── Backend Report Types ─────────────────────────────────────────────────────

export type ServerReportSummary = {
  id: string;
  name: string;
  description: string;
};

export type ServerReportDefinition = {
  no: number;
  title: string;
  sub: string;
  period?: string;
  source?: string;
  landscape?: boolean;
  cols: ReportCol[];
  filters: string[];
  kpis: ReportKpiDef[];
  breakdowns: ReportBreakdownDef[];
};

export type ServerReportKpiValue = ReportKpiDef & {
  value: number;
  note?: string;
};

export type ServerReportChart = ReportBreakdownDef & {
  categories: Array<{ category: string | number; values: number[] }>;
  series: Array<string | null>;
};

export type ServerReportRunResult = {
  reportId: string;
  title: string;
  subtitle?: string;
  periodLabel?: string;
  filterLabel?: string;
  asOfDate: string;
  columns: ReportCol[];
  data: Array<Record<string, unknown>>;
  kpis: ServerReportKpiValue[];
  charts: ServerReportChart[];
  total: number;
  unavailableColumns?: string[];
};

export type ServerReportExportJob = {
  id: string;
  type?: string;
  status?: string;
  resultFileId?: string;
  progress?: number;
};

export type ReportRunParams = {
  period: ReportPeriodKey;
  fromDate?: string;
  toDate?: string;
  asOfDate?: string;
  stateId?: string;
  ownerId?: string;
  officeId?: string;
  leadTypeId?: string;
  stageId?: string;
  filters?: Record<string, string>;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  referenceDate?: string;
  reportNo?: number;
};

export type LiveAnalyticsRangeKey = DashboardRangeKey | 'custom';

export const ANALYTICS_RANGE_OPTIONS: Array<[LiveAnalyticsRangeKey, string]> = [
  ['today', 'Today'],
  ['yesterday', 'Yesterday'],
  ['lastweek', 'Last week'],
  ['3', '3 mo'],
  ['6', '6 mo'],
  ['12', '12 mo'],
  ['custom', 'Custom range'],
];

export type LiveAnalyticsLeadRef = {
  id: string;
  code: string;
  companyName: string;
  seg: 'ind' | 'retail' | 'teaas';
  stage: string;
  owner: string;
  state: string;
};

export type LiveAnalyticsSnapshot = {
  desc: { title: string; vs: string; from: string; to: string };
  unit: 'month' | 'day' | '2-hour slot';
  scopeLabel: string;
  activePriceBasis: ServerPriceBasis | null;
  priceBases: ServerPriceBasis[];
  curCreated: LiveAnalyticsLeadRef[];
  curProp: LiveAnalyticsLeadRef[];
  curWon: LiveAnalyticsLeadRef[];
  cur: {
    created: number;
    proposals: number;
    won: number;
    winRate: number;
    savingCr: number;
    openSavingCr: number;
    openSavingInr: number;
    openSavingChangePct: number | null;
    visits: number;
    avgTtp: number;
    reached: number[];
    totalLeadsSnapshot: number;
    openLeadsSnapshot: number;
  };
  prev: {
    created: number;
    proposals: number;
    won: number;
    winRate: number;
    savingCr: number;
    visits: number;
  };
  series: Array<{ label: string; created: number; won: number; visits: number }>;
  wonLpgSeries: Array<{ label: string; tonnes: number; cumulativeTonnes: number }>;
  funnelStages: Array<{ label: string; count: number; dropPct?: string; snapshotCount: number }>;
  fuelBreakdown: Array<[string, number]>;
  plantBreakdown: Array<[string, number]>;
  srcBreakdown: Array<{ label: string; value: number; color: string }>;
  savingByStage: Array<{ shortLabel: string; fullLabel: string; value: number }>;
  visitOutcomes: Array<[string, number]>;
  visitsByEng: Array<{ label: string; value: number; inRadiusPct: number | null }>;
  heatMatrix: number[][];
  vendorsByCat: Array<[string, number]>;
  boqCoverage: { covered: number; total: number; missingCategories: string[] };
  quoteSpread: Array<{ item: string; spreadPct: number; label: string; l1Price: number; maxPrice: number }>;
  statesList: Array<{ id: string; name: string }>;
  ownersList: Array<{ id: string; name: string; stateName: string }>;
  reconciliation: {
    dashboardMatched: boolean;
    leadsTotal: number;
    leadsOpen: number;
    wonTotal: number;
    visitsInRange: number;
  };
};

// ─── Period Normalization Helpers ─────────────────────────────────────────────

export function buildServerReportBody(params: ReportRunParams): Record<string, unknown> {
  const refDate = (params.referenceDate || params.asOfDate || istTodayString()).slice(0, 10);
  let period: string = params.period || 'all';
  let fromDate = params.fromDate?.trim() || undefined;
  let toDate = params.toDate?.trim() || undefined;
  let asOfDate = params.asOfDate?.trim() ? params.asOfDate.trim().slice(0, 10) : undefined;

  // Backend Report 04 (Team performance) indexes date filtering on month label `m` ("Dec-2026"),
  // which fails lexicographical `val <= toBound` comparisons when `period !== 'all'`.
  // Pass `period: 'all'` with `fromDate` (for `new` leads count) and omit `toDate` so all rows load.
  if (params.reportNo === 4 && period !== 'all') {
    const computed =
      period === 'custom' && fromDate && toDate
        ? ([fromDate.slice(0, 10), toDate.slice(0, 10)] as [string, string])
        : periodRange(period as ReportPeriodKey, undefined, refDate);
    period = 'all';
    if (computed) {
      fromDate = computed[0];
      toDate = undefined;
      if (!asOfDate) asOfDate = computed[1];
    } else {
      toDate = undefined;
    }
  } else if (period === 'last6' || period === 'last12') {
    const computed = periodRange(period, undefined, refDate);
    if (computed) {
      period = 'custom';
      fromDate = computed[0];
      toDate = computed[1];
    }
  } else if (period === 'custom' && (!fromDate || !toDate)) {
    period = 'all';
    fromDate = undefined;
    toDate = undefined;
  }

  const body: Record<string, unknown> = { period };
  if (fromDate) body.fromDate = fromDate;
  if (toDate) body.toDate = toDate;
  if (asOfDate) body.asOfDate = asOfDate;
  if (params.stateId) body.stateId = params.stateId;
  if (params.ownerId) body.ownerId = params.ownerId;
  if (params.officeId) body.officeId = params.officeId;
  if (params.leadTypeId) body.leadTypeId = params.leadTypeId;
  if (params.stageId) body.stageId = params.stageId;
  if (params.filters && Object.values(params.filters).some(Boolean)) {
    const cleaned: Record<string, string> = {};
    for (const [k, v] of Object.entries(params.filters)) {
      if (v) cleaned[k] = v;
    }
    if (Object.keys(cleaned).length) body.filters = cleaned;
  }
  if (params.sortBy) body.sortBy = params.sortBy;
  if (params.sortOrder) body.sortOrder = params.sortOrder;
  return body;
}

// ─── API Endpoints ────────────────────────────────────────────────────────────

export async function listServerReports(search = '', signal?: AbortSignal): Promise<ServerReportSummary[]> {
  const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
  const res = await request<{ data: ServerReportSummary[] }>(`/reports${qs}`, { signal });
  return Array.isArray(res?.data) ? res.data : [];
}

export async function getServerReportDefinition(
  reportId: string | number,
  signal?: AbortSignal,
): Promise<ServerReportDefinition> {
  const res = await request<{ data: ServerReportDefinition }>(
    `/reports/${encodeURIComponent(String(reportId))}/definition`,
    { signal },
  );
  return res.data;
}

export async function runServerReport(
  reportId: string | number,
  params: ReportRunParams,
  signal?: AbortSignal,
): Promise<{
  run: ServerReportRunResult;
  definition: ServerReportDefinition;
  asV101: V101ReportDef;
}> {
  const idStr = String(reportId);
  const body = buildServerReportBody({ ...params, reportNo: Number(reportId) });
  const [defRes, runRes] = await Promise.all([
    getServerReportDefinition(idStr, signal).catch(() => null),
    request<{ data: ServerReportRunResult }>(`/reports/${encodeURIComponent(idStr)}/run`, {
      method: 'POST',
      body: JSON.stringify(body),
      signal,
    }),
  ]);
  const run = runRes.data;
  const fallbackMeta = ALL_REPORTS.find(r => r.no === Number(reportId));
  const cols = run.columns?.length ? run.columns : defRes?.cols || fallbackMeta?.cols || [];
  const ix: Record<string, number> = {};
  cols.forEach((c, idx) => { ix[c[0]] = idx; });

  const matrixRows: Array<Array<string | number | null>> = (run.data || []).map(obj =>
    cols.map(c => {
      const val = obj?.[c[0]];
      if (val === undefined || val === null) return null;
      if (typeof val === 'number' || typeof val === 'string') return val;
      if (Array.isArray(val)) return val.join(', ');
      return JSON.stringify(val);
    }),
  );

  const definition: ServerReportDefinition = defRes || {
    no: Number(reportId),
    title: run.title || fallbackMeta?.title || `Report ${idStr}`,
    sub: fallbackMeta?.sub || '',
    period: `As on ${run.asOfDate}`,
    source: fallbackMeta?.source,
    cols,
    filters: fallbackMeta?.filters || [],
    kpis: run.kpis || fallbackMeta?.kpis || [],
    breakdowns: run.charts || fallbackMeta?.breakdowns || [],
  };

  const asV101: V101ReportDef = {
    no: Number(reportId),
    title: definition.title,
    sub: definition.sub,
    period: definition.period || `As on ${run.asOfDate}`,
    source: definition.source,
    cols,
    filters: definition.filters || [],
    kpis: definition.kpis || [],
    breakdowns: definition.breakdowns || [],
    rows: matrixRows,
    ix,
  };

  return { run, definition, asV101 };
}

export async function exportServerReport(
  reportId: string | number,
  params: ReportRunParams,
  format: ExportFormat,
  title: string,
): Promise<string | null> {
  const idStr = String(reportId);
  const body = { ...buildServerReportBody({ ...params, reportNo: Number(reportId) }), format };
  const res = await request<{ data: ServerReportExportJob }>(`/reports/${encodeURIComponent(idStr)}/export`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  const fileId = res?.data?.resultFileId;
  if (!fileId) {
    throw new Error('Server export did not produce a downloadable file.');
  }
  const safeSlug = String(title || `Report_${idStr}`).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48);
  const fileName = `Grid_Report_${String(reportId).padStart(2, '0')}_${safeSlug}.${format}`;
  return await downloadAuthenticatedFile(fileId, fileName, format, title);
}

// ─── Analytics Aggregation (Overview / Pipeline / Field / Vendors) ─────────────

const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WDN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const STAGES_6 = ['New', 'Contacted', 'Qualified', 'Site survey', 'Proposal & negotiation', 'Won'] as const;
const STAGE_IDX: Record<string, number> = {
  new: 0,
  contacted: 1,
  'on hold': 1,
  on_hold: 1,
  qualified: 2,
  'site survey': 3,
  site_survey: 3,
  'proposal sent': 4,
  proposal_sent: 4,
  negotiation: 4,
  won: 5,
};
const DAYS_MON_SAT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TIME_BANDS = ['8–10', '10–12', '12–2', '2–4', '4–6'];
const SRC_COLORS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#8a847c'];

function parseUtcDate(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0));
}

function isoUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function shiftIso(isoStr: string, days: number): string {
  const d = parseUtcDate(isoStr);
  d.setUTCDate(d.getUTCDate() + days);
  return isoUtc(d);
}

function monthStartIso(isoStr: string, offsetMonths = 0): string {
  const d = parseUtcDate(isoStr);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + offsetMonths);
  return isoUtc(d);
}

function monthEndIso(isoStr: string, offsetMonths = 0): string {
  const d = parseUtcDate(isoStr);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + offsetMonths + 1);
  d.setUTCDate(0);
  return isoUtc(d);
}

function fmtShort(isoStr: string, withYear = false): string {
  const d = parseUtcDate(isoStr);
  return `${String(d.getUTCDate()).padStart(2, '0')} ${MN[d.getUTCMonth()]}${withYear ? ` ${d.getUTCFullYear()}` : ''}`;
}

function fmtMonthLab(isoStr: string): string {
  const d = parseUtcDate(isoStr);
  return `${MN[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`;
}

/**
 * Matches backend `workflows/dashboard.ts` `period()` rules exactly so
 * Overview KPIs & Dashboard KPIs match 100% for the same range.
 */
export function resolveAnalyticsPeriod(
  range: LiveAnalyticsRangeKey,
  currentDate: string,
  customFrom?: string,
  customTo?: string,
): { from: string; to: string; previousFrom: string; previousTo: string; title: string; vs: string } {
  const current = currentDate.slice(0, 10);
  let from = current;
  let to = current;
  let title = '';
  let vs = 'vs previous';

  if (range === 'custom' && customFrom && customTo) {
    from = customFrom.slice(0, 10);
    to = customTo.slice(0, 10);
    if (to < from) [from, to] = [to, from];
    title = `${fmtShort(from, true)} – ${fmtShort(to, true)}`;
    vs = 'vs previous period';
  } else if (range === 'today') {
    from = to = current;
    title = `Today · ${WDN[parseUtcDate(current).getUTCDay()]} ${fmtShort(current, true)}`;
    vs = 'vs yesterday';
  } else if (range === 'yesterday') {
    from = to = shiftIso(current, -1);
    title = `Yesterday · ${WDN[parseUtcDate(from).getUTCDay()]} ${fmtShort(from, true)}`;
    vs = 'vs day before';
  } else if (range === 'lastweek') {
    const weekday = (parseUtcDate(current).getUTCDay() + 6) % 7;
    to = shiftIso(current, -weekday - 1);
    from = shiftIso(to, -6);
    title = `Last week · ${fmtShort(from)} – ${fmtShort(to, true)}`;
    vs = 'vs week before';
  } else {
    const months = range === '3' ? 3 : range === '12' ? 12 : 6;
    from = monthStartIso(current, -months);
    to = monthEndIso(current, -1);
    title = `${fmtMonthLab(from)} – ${fmtMonthLab(to)} (last ${months} months)`;
    vs = `vs previous ${months} months`;
  }

  const days = Math.max(1, Math.round((parseUtcDate(to).getTime() - parseUtcDate(from).getTime()) / 86400000) + 1);
  const previousTo = shiftIso(from, -1);
  const previousFrom = shiftIso(previousTo, -(days - 1));
  return { from, to, previousFrom, previousTo, title, vs };
}

function segmentKeyFromOption(opt?: LeadOption): 'ind' | 'retail' | 'teaas' {
  const code = String(opt?.code || opt?.name || '').toLowerCase();
  if (code.includes('retail')) return 'retail';
  if (code.includes('teaas') || code.includes('saas')) return 'teaas';
  return 'ind';
}

function stageBucketIndex(stage?: LeadOption): number {
  const key = String(stage?.terminalOutcome || stage?.code || stage?.name || 'new').toLowerCase();
  return STAGE_IDX[key] ?? 0;
}

function isStageWon(stage?: LeadOption): boolean {
  const key = String(stage?.terminalOutcome || stage?.code || stage?.name || '').toLowerCase();
  return key === 'won';
}

function inDateRange(isoVal: string | null | undefined, from: string, to: string): boolean {
  const d = String(isoVal || '').slice(0, 10);
  return !!d && d >= from && d <= to;
}

function istHourMinute(isoVal: string): { wd: number; mins: number } | null {
  const ms = Date.parse(isoVal);
  if (!Number.isFinite(ms)) return null;
  // Convert to IST (+05:30 = 330 min) cleanly without device TZ drift
  const istDate = new Date(ms + 330 * 60000);
  return {
    wd: istDate.getUTCDay(),
    mins: istDate.getUTCHours() * 60 + istDate.getUTCMinutes(),
  };
}

function countSorted(labels: string[]): Array<[string, number]> {
  const map: Record<string, number> = {};
  for (const label of labels) {
    const key = label || 'Other';
    map[key] = (map[key] || 0) + 1;
  }
  return Object.entries(map).sort((a, b) => b[1] - a[1]);
}

async function fetchPaged<T>(pathPrefix: string, signal?: AbortSignal): Promise<T[]> {
  const first = await request<{ data: T[]; meta?: { page: number; pageSize: number; total: number } }>(
    `${pathPrefix}${pathPrefix.includes('?') ? '&' : '?'}page=1&pageSize=200`,
    { signal },
  );
  const rows = Array.isArray(first?.data) ? [...first.data] : [];
  const total = first?.meta?.total ?? rows.length;
  const pageSize = first?.meta?.pageSize || 200;
  let page = 2;
  while (rows.length < total && page <= 50) {
    const next = await request<{ data: T[] }>(
      `${pathPrefix}${pathPrefix.includes('?') ? '&' : '?'}page=${page}&pageSize=${pageSize}`,
      { signal },
    );
    if (!Array.isArray(next?.data) || !next.data.length) break;
    rows.push(...next.data);
    page++;
  }
  return rows;
}

export async function fetchLiveAnalyticsSnapshot(
  opts: {
    range: LiveAnalyticsRangeKey;
    customFrom?: string;
    customTo?: string;
    stateFilter: string;
    stateId?: string;
    ownerFilter: string;
    ownerId?: string;
    priceBasisId?: string | 'latest';
    permissions?: ModulePermission[];
    roleKey?: string;
  },
  signal?: AbortSignal,
): Promise<LiveAnalyticsSnapshot> {
  const perms = opts.permissions || [];
  const roleKey = opts.roleKey || 'MEMBER';
  const todayStr = istTodayString();
  const dashRange: DashboardRangeKey | 'custom' = opts.range === 'custom' ? 'custom' : opts.range;

  const canLeads = hasModuleAccess(perms, roleKey, 'leads');
  const canVisits = hasModuleAccess(perms, roleKey, 'field') || hasModuleAccess(perms, roleKey, 'visits');
  const canProposals = hasModuleAccess(perms, roleKey, 'proposals');
  const canVendors = hasModuleAccess(perms, roleKey, 'vendors');
  const canItems = hasModuleAccess(perms, roleKey, 'items');
  const canEmployees = hasModuleAccess(perms, roleKey, 'employees');

  const dashPromise =
    opts.range === 'custom' && opts.customFrom && opts.customTo
      ? getDashboard('custom', {
          fromDate: opts.customFrom,
          toDate: opts.customTo,
          stateId: opts.stateId,
          ownerId: opts.ownerId,
          signal,
        }).catch(() => null)
      : getDashboard(dashRange as DashboardRangeKey, {
          stateId: opts.stateId,
          ownerId: opts.ownerId,
          signal,
        }).catch(() => null);

  const [
    dashRes,
    leadOptsRes,
    statesRows,
    officesRows,
    vendorCatsRows,
    itemCatsRows,
    leadsRes,
    proposalsRes,
    visitsRes,
    employeesRes,
    priceBasesRes,
    vendorsRes,
    itemsRes,
  ] = await Promise.all([
    dashPromise,
    getLeadOptions(signal).catch(() => ({ data: {} as LeadOptions })),
    fetchPaged<LeadOption>('/masters/states', signal).catch(() => [] as LeadOption[]),
    fetchPaged<{ id: string; name?: string; stateId?: string }>('/offices', signal).catch(() => [] as Array<{ id: string; name?: string; stateId?: string }>),
    fetchPaged<LeadOption>('/masters/vendor-categories', signal).catch(() => [] as LeadOption[]),
    fetchPaged<LeadOption>('/masters/item-categories', signal).catch(() => [] as LeadOption[]),
    canLeads ? listAllSegmentLeads('', signal, 25).catch(() => ({ data: [] as ServerLead[], total: 0 })) : Promise.resolve({ data: [] as ServerLead[], total: 0 }),
    canProposals ? listProposals(signal).catch(() => [] as ServerProposalRecord[]) : Promise.resolve([] as ServerProposalRecord[]),
    canVisits ? fetchPaged<ServerFieldVisit>('/visits', signal).catch(() => [] as ServerFieldVisit[]) : Promise.resolve([] as ServerFieldVisit[]),
    canEmployees ? fetchPaged<ServerEmployee>('/employees', signal).catch(() => [] as ServerEmployee[]) : Promise.resolve([] as ServerEmployee[]),
    listPriceBases({}, signal).catch(() => [] as ServerPriceBasis[]),
    canVendors ? fetchPaged<ServerVendor>('/vendors', signal).catch(() => [] as ServerVendor[]) : Promise.resolve([] as ServerVendor[]),
    canItems ? fetchPaged<{ id: string; name?: string }>('/items', signal).catch(() => [] as Array<{ id: string; name?: string }>) : Promise.resolve([] as Array<{ id: string; name?: string }>),
  ]);

  // Backend exposes quotes per vendor (/vendors/:id/quotes) rather than a flat /quotes list endpoint.
  const quotesRes: ServerVendorQuote[] = [];
  if (canVendors && vendorsRes.length > 0) {
    const quoteBatches = await Promise.all(
      vendorsRes.slice(0, 60).map(async v => {
        const rows = await fetchPaged<ServerVendorQuote>(
          `/vendors/${encodeURIComponent(v.id)}/quotes`,
          signal,
        ).catch(() => [] as ServerVendorQuote[]);
        return rows.map(q => (q.vendorId ? q : { ...q, vendorId: v.id }));
      }),
    );
    const seenQuoteIds = new Set<string>();
    for (const batch of quoteBatches) {
      for (const q of batch) {
        if (!q || (q.id && seenQuoteIds.has(q.id))) continue;
        if (q.id) seenQuoteIds.add(q.id);
        quotesRes.push(q);
      }
    }
  }

  const dashboard = dashRes?.data ?? null;
  const referenceToday = dashboard?.date || todayStr;
  const period =
    opts.range !== 'custom' && dashboard?.period
      ? {
          ...dashboard.period,
          ...resolveAnalyticsPeriod(opts.range, referenceToday, opts.customFrom, opts.customTo),
        }
      : resolveAnalyticsPeriod(opts.range, referenceToday, opts.customFrom, opts.customTo);

  const leadOpts = (leadOptsRes?.data || {}) as Partial<LeadOptions>;
  const leadTypes: LeadOption[] = leadOpts['lead-types'] || [];
  const leadStages: LeadOption[] = leadOpts['lead-stages'] || [];
  const leadSources: LeadOption[] = leadOpts['lead-sources'] || [];
  const fuels: LeadOption[] = leadOpts.fuels || [];
  const plantTypes: LeadOption[] = leadOpts['plant-types'] || [];
  const states: LeadOption[] = statesRows;
  const vendorCategories: LeadOption[] = vendorCatsRows;
  const itemCategories: LeadOption[] = itemCatsRows;
  const officeStateMap = new Map<string, string>(
    officesRows.filter(o => o.stateId).map(o => [o.id, String(o.stateId)]),
  );

  const typeMap = new Map<string, LeadOption>(leadTypes.map(x => [x.id, x]));
  const stageMap = new Map<string, LeadOption>(leadStages.map(x => [x.id, x]));
  const srcMap = new Map<string, LeadOption>(leadSources.map(x => [x.id, x]));
  const fuelMap = new Map<string, LeadOption>(fuels.map(x => [x.id, x]));
  const plantMap = new Map<string, LeadOption>(plantTypes.map(x => [x.id, x]));
  const stateMap = new Map<string, string>(states.map(x => [x.id, String(x.name || x.id)]));
  const empMap = new Map<string, ServerEmployee>((employeesRes as ServerEmployee[]).map(e => [e.id, e]));

  const latestBasis = selectEffectivePriceBasis(priceBasesRes, referenceToday) || priceBasesRes[0] || null;
  const selectedBasis =
    opts.priceBasisId && opts.priceBasisId !== 'latest'
      ? priceBasesRes.find(p => p.id === opts.priceBasisId) || latestBasis
      : latestBasis;

  const latestLpg = latestBasis ? toNumber(latestBasis.lpgPricePerKg, 0) : 0;
  const selectedLpg = selectedBasis ? toNumber(selectedBasis.lpgPricePerKg, 0) : 0;
  const selectedBenchmarks = selectedBasis ? extractFuelBenchmarks(selectedBasis, fuels) : {};
  const latestBenchmarks = latestBasis ? extractFuelBenchmarks(latestBasis, fuels) : {};
  const usingHistoricalBasis = Boolean(
    opts.priceBasisId &&
      opts.priceBasisId !== 'latest' &&
      selectedBasis &&
      latestBasis &&
      selectedBasis.id !== latestBasis.id,
  );

  const leadMonthlySavingAtBasis = (l: AnalyticsServerLead): number => {
    const baseMonthly = toNumber(l.calculation?.monthlySavings ?? l.monthlySavings, 0);
    if (!usingHistoricalBasis || !selectedBasis || !latestBasis || !(latestLpg > 0) || !(selectedLpg > 0)) {
      return baseMonthly;
    }
    const kg = toNumber(l.calculation?.lpgKgPerMonth, 0);
    if (!(kg > 0)) return baseMonthly;
    const fuel = l.fuelId ? fuelMap.get(l.fuelId) : undefined;
    const fuelCode = String(fuel?.code || '').toUpperCase();
    const selBench = fuelCode ? selectedBenchmarks[fuelCode] : undefined;
    const curBench = fuelCode ? latestBenchmarks[fuelCode] : undefined;
    // Adjust monthly saving by exact LPG price delta + fuel benchmark delta when known
    const latestEffLpg =
      latestBasis.internalNetOffPerKg != null && selectedBasis.internalNetOffPerKg != null
        ? latestLpg - toNumber(latestBasis.internalNetOffPerKg, 0)
        : latestLpg;
    const selectedEffLpg =
      latestBasis.internalNetOffPerKg != null && selectedBasis.internalNetOffPerKg != null
        ? selectedLpg - toNumber(selectedBasis.internalNetOffPerKg, 0)
        : selectedLpg;
    const lpgCostDelta = (latestEffLpg - selectedEffLpg) * kg;
    const convFactor = toNumber(fuel?.lpgConversionFactor, 0);
    const units = convFactor > 0 ? kg / convFactor : 0;
    const benchDelta =
      selBench !== undefined && curBench !== undefined && units > 0 ? (selBench - curBench) * units : 0;
    return baseMonthly + lpgCostDelta + benchDelta;
  };

  const leadStateName = (l: ServerLead): string =>
    (l.stateId ? stateMap.get(l.stateId) : '') || (l as { state?: string }).state || '';

  const leadOwnerName = (l: ServerLead): string =>
    (l.ownerId ? empMap.get(l.ownerId)?.fullName : '') || (l as { ownerName?: string }).ownerName || 'Unassigned';

  const ownerStateName = (empId?: string | null): string => {
    const emp = empId
      ? (empMap.get(empId) as { stateId?: string; officeId?: string; state?: string; baseLocation?: string } | undefined)
      : undefined;
    if (!emp) return '';
    const resolvedStateId = emp.stateId || (emp.officeId ? officeStateMap.get(emp.officeId) : '');
    return (resolvedStateId ? stateMap.get(resolvedStateId) : '') || emp.state || emp.baseLocation || '';
  };

  const allLeads = (leadsRes.data || []) as AnalyticsServerLead[];
  const filteredLeads = allLeads.filter(l => {
    if (opts.stateFilter !== 'all' && leadStateName(l) !== opts.stateFilter) return false;
    if (opts.ownerFilter !== 'all' && leadOwnerName(l) !== opts.ownerFilter) return false;
    return true;
  });

  const leadRef = (l: AnalyticsServerLead): LiveAnalyticsLeadRef => ({
    id: l.id,
    code: l.code || l.id,
    companyName: l.companyName,
    seg: segmentKeyFromOption(l.leadTypeId ? typeMap.get(l.leadTypeId) : undefined),
    stage: String(stageMap.get(l.stageId || '')?.name || 'New'),
    owner: leadOwnerName(l),
    state: leadStateName(l),
  });

  const openLeads = filteredLeads.filter(l => !isClosedStage(leadOpts as LeadOptions, l.stageId).closed);
  const curCreatedRows = filteredLeads.filter(l => inDateRange(l.createdAt, period.from, period.to));
  const prvCreatedRows = filteredLeads.filter(l => inDateRange(l.createdAt, period.previousFrom, period.previousTo));
  const curWonRows = filteredLeads.filter(l => isStageWon(stageMap.get(l.stageId || '')) && inDateRange(l.wonAt || l.updatedAt, period.from, period.to));
  const prvWonRows = filteredLeads.filter(l => isStageWon(stageMap.get(l.stageId || '')) && inDateRange(l.wonAt || l.updatedAt, period.previousFrom, period.previousTo));

  const allLeadById = new Map(allLeads.map(l => [l.id, l]));
  const isProposalSent = (p: ServerProposalRecord) =>
    ['sent', 'accepted', 'approved', 'won'].includes(String(p.status || '').toLowerCase());
  const proposalDate = (p: ServerProposalRecord) => p.sentAt || p.updatedAt || p.createdAt;
  const proposalMatchesScope = (p: ServerProposalRecord) => {
    const linked = p.leadId ? allLeadById.get(p.leadId) : undefined;
    const pStateId = (p as { stateId?: string }).stateId;
    const pState = (linked ? leadStateName(linked) : '') || (pStateId ? stateMap.get(pStateId) || '' : '') || ownerStateName(p.ownerId);
    if (opts.stateFilter !== 'all' && pState !== opts.stateFilter) return false;
    if (opts.ownerFilter !== 'all') {
      const pOwner = p.ownerId ? empMap.get(p.ownerId)?.fullName : '';
      if (pOwner !== opts.ownerFilter) return false;
    }
    return true;
  };

  const curPropRows = proposalsRes.filter(p => isProposalSent(p) && proposalMatchesScope(p) && inDateRange(proposalDate(p), period.from, period.to));
  const prvPropRows = proposalsRes.filter(p => isProposalSent(p) && proposalMatchesScope(p) && inDateRange(proposalDate(p), period.previousFrom, period.previousTo));

  const propLeadMap = new Map(filteredLeads.map(l => [l.id, l]));
  const curPropLeadRefs: LiveAnalyticsLeadRef[] = curPropRows.map(p => {
    const matched = p.leadId ? propLeadMap.get(p.leadId) : undefined;
    if (matched) return leadRef(matched);
    const pStateId = (p as { stateId?: string }).stateId;
    return {
      id: p.leadId || p.id,
      code: p.code || p.id,
      companyName: p.companyName,
      seg: 'ind',
      stage: String(p.status || 'Sent'),
      owner: (p.ownerId ? empMap.get(p.ownerId)?.fullName : '') || '—',
      state: (pStateId ? stateMap.get(pStateId) : '') || ownerStateName(p.ownerId) || '—',
    };
  });

  const visitMatchesScope = (v: ServerFieldVisit) => {
    const empName = empMap.get(v.employeeId)?.fullName || '';
    const vLead = allLeads.find(l => l.id === v.leadId);
    const vState = (vLead ? leadStateName(vLead) : '') || ownerStateName(v.employeeId);
    if (opts.ownerFilter !== 'all' && empName !== opts.ownerFilter) return false;
    if (opts.stateFilter !== 'all' && vState !== opts.stateFilter) return false;
    return true;
  };

  const curVisits = visitsRes.filter(v => visitMatchesScope(v) && inDateRange(v.checkInAt, period.from, period.to));
  const prvVisits = visitsRes.filter(v => visitMatchesScope(v) && inDateRange(v.checkInAt, period.previousFrom, period.previousTo));

  const openAnnualSaving = openLeads.reduce((sum, l) => sum + leadMonthlySavingAtBasis(l) * 12, 0);
  const createdAnnualSaving = curCreatedRows
    .filter(l => !['On Hold', 'Lost'].includes(String(stageMap.get(l.stageId || '')?.code || '')))
    .reduce((sum, l) => sum + leadMonthlySavingAtBasis(l) * 12, 0);
  const prevCreatedAnnualSaving = prvCreatedRows
    .filter(l => !['On Hold', 'Lost'].includes(String(stageMap.get(l.stageId || '')?.code || '')))
    .reduce((sum, l) => sum + leadMonthlySavingAtBasis(l) * 12, 0);

  const curPropByLeadId = new Map<string, ServerProposalRecord>();
  for (const p of curPropRows) {
    if (p.leadId && !curPropByLeadId.has(p.leadId)) curPropByLeadId.set(p.leadId, p);
  }
  const daysToPropVals = filteredLeads
    .map(l => {
      const prop = curPropByLeadId.get(l.id);
      const sentInRange = l.proposalSentAt && inDateRange(l.proposalSentAt, period.from, period.to);
      if (!prop && !sentInRange) return null;
      const pDate = String(prop ? proposalDate(prop) : l.proposalSentAt || '').slice(0, 10);
      const cDate = String(l.createdAt || '').slice(0, 10);
      if (!pDate || !cDate) return null;
      return Math.max(0, Math.round((parseUtcDate(pDate).getTime() - parseUtcDate(cDate).getTime()) / 86400000));
    })
    .filter((v): v is number => v !== null);
  const avgTtp = daysToPropVals.length
    ? Number((daysToPropVals.reduce((s, x) => s + x, 0) / daysToPropVals.length).toFixed(1))
    : 0;

  const canUseFilteredDash =
    (opts.stateFilter === 'all' || Boolean(opts.stateId)) &&
    (opts.ownerFilter === 'all' || Boolean(opts.ownerId));
  const useDashDirect = Boolean(!usingHistoricalBasis && canUseFilteredDash && dashboard?.sales?.leadsCreated);

  const createdCount = useDashDirect ? dashboard!.sales.leadsCreated.value : curCreatedRows.length;
  const proposalsCount = useDashDirect ? dashboard!.sales.proposalsSent.value : curPropRows.length;
  const wonCount = useDashDirect ? dashboard!.sales.won.value : curWonRows.length;
  const winRate = proposalsCount ? Math.round((wonCount / proposalsCount) * 100) : 0;
  const prevProposalsCount = useDashDirect ? dashboard!.sales.proposalsSent.previous : prvPropRows.length;
  const prevWonCount = useDashDirect ? dashboard!.sales.won.previous : prvWonRows.length;
  const prevWinRate = prevProposalsCount ? Math.round((prevWonCount / prevProposalsCount) * 100) : 0;
  const effectiveOpenSavingInr = useDashDirect ? dashboard!.sales.annualSaving.value : openAnnualSaving;
  const effectiveOpenSavingCr = effectiveOpenSavingInr / 1e7;
  const openSavingChangePct = useDashDirect ? (dashboard!.sales.annualSaving.percent ?? null) : null;

  // Funnel stages (reached in range + total snapshot counts)
  const funnelBase = filteredLeads;
  const reached = STAGES_6.map((_, idx) =>
    curCreatedRows.filter(l => stageBucketIndex(stageMap.get(l.stageId || '')) >= idx).length,
  );
  const funnelStages = STAGES_6.map((label, idx) => {
    const count = reached[idx];
    const snapshotCount = funnelBase.filter(l => stageBucketIndex(stageMap.get(l.stageId || '')) === idx).length;
    const prevCount = idx > 0 ? Math.max(1, reached[idx - 1]) : count;
    return {
      label,
      count,
      snapshotCount,
      dropPct: idx > 0 ? `${Math.round((count / prevCount) * 100)} %` : undefined,
    };
  });

  // Series: align buckets with backend Dashboard leadSeries for monthly or day/slot
  const isMonthly = !['today', 'yesterday', 'lastweek'].includes(opts.range);
  const unit: LiveAnalyticsSnapshot['unit'] =
    opts.range === 'today' || opts.range === 'yesterday' ? '2-hour slot' : isMonthly ? 'month' : 'day';

  const series: LiveAnalyticsSnapshot['series'] = [];
  const wonLpgSeries: LiveAnalyticsSnapshot['wonLpgSeries'] = [];

  if (useDashDirect && dashboard?.leadSeries?.length && isMonthly) {
    let cumTonnes = 0;
    for (const m of dashboard.leadSeries) {
      const mVisits = curVisits.filter(v => String(v.checkInAt || '').slice(0, 7) === m.key).length;
      const monthTonnes =
        filteredLeads
          .filter(l => isStageWon(stageMap.get(l.stageId || '')) && String(l.wonAt || l.updatedAt || '').slice(0, 7) === m.key)
          .reduce((s, l) => s + toNumber(l.calculation?.lpgKgPerMonth, 0), 0) / 1000;
      cumTonnes += monthTonnes;
      series.push({ label: m.label, created: m.created, won: m.won, visits: mVisits });
      wonLpgSeries.push({
        label: m.label,
        tonnes: Number(monthTonnes.toFixed(1)),
        cumulativeTonnes: Number(cumTonnes.toFixed(1)),
      });
    }
  } else if (isMonthly) {
    let curM = new Date(Date.UTC(parseUtcDate(period.from).getUTCFullYear(), parseUtcDate(period.from).getUTCMonth(), 1, 12));
    const endD = parseUtcDate(period.to);
    let cumTonnes = 0;
    while (curM <= endD) {
      const ym = isoUtc(curM).slice(0, 7);
      const label = fmtMonthLab(isoUtc(curM));
      const cr = curCreatedRows.filter(l => String(l.createdAt || '').slice(0, 7) === ym).length;
      const wnRows = curWonRows.filter(l => String(l.wonAt || l.updatedAt || '').slice(0, 7) === ym);
      const vs = curVisits.filter(v => String(v.checkInAt || '').slice(0, 7) === ym).length;
      const monthTonnes = wnRows.reduce((s, l) => s + toNumber(l.calculation?.lpgKgPerMonth, 0), 0) / 1000;
      cumTonnes += monthTonnes;
      series.push({ label, created: cr, won: wnRows.length, visits: vs });
      wonLpgSeries.push({
        label,
        tonnes: Number(monthTonnes.toFixed(1)),
        cumulativeTonnes: Number(cumTonnes.toFixed(1)),
      });
      curM.setUTCMonth(curM.getUTCMonth() + 1);
    }
  } else if (period.from === period.to) {
    let cumTonnes = 0;
    TIME_BANDS.forEach((label, bandIdx) => {
      const bandVisits = curVisits.filter(v => {
        const hm = istHourMinute(v.checkInAt);
        if (!hm) return bandIdx === 0;
        const b = hm.mins < 600 ? 0 : hm.mins < 720 ? 1 : hm.mins < 840 ? 2 : hm.mins < 960 ? 3 : 4;
        return b === bandIdx;
      }).length;
      series.push({
        label,
        created: bandIdx === 0 ? createdCount : 0,
        won: bandIdx === 0 ? wonCount : 0,
        visits: bandVisits,
      });
      if (bandIdx === TIME_BANDS.length - 1) {
        cumTonnes = curWonRows.reduce((s, l) => s + toNumber(l.calculation?.lpgKgPerMonth, 0), 0) / 1000;
      }
      wonLpgSeries.push({
        label,
        tonnes: bandIdx === 0 ? Number(cumTonnes.toFixed(1)) : 0,
        cumulativeTonnes: Number(cumTonnes.toFixed(1)),
      });
    });
  } else {
    let cumTonnes = 0;
    for (let dIso = period.from; dIso <= period.to; dIso = shiftIso(dIso, 1)) {
      const d = parseUtcDate(dIso);
      const label = `${WDN[d.getUTCDay()].slice(0, 3)} ${d.getUTCDate()}`;
      const cr = curCreatedRows.filter(l => String(l.createdAt || '').slice(0, 10) === dIso).length;
      const wnRows = curWonRows.filter(l => String(l.wonAt || l.updatedAt || '').slice(0, 10) === dIso);
      const vs = curVisits.filter(v => String(v.checkInAt || '').slice(0, 10) === dIso).length;
      const dayTonnes = wnRows.reduce((s, l) => s + toNumber(l.calculation?.lpgKgPerMonth, 0), 0) / 1000;
      cumTonnes += dayTonnes;
      series.push({ label, created: cr, won: wnRows.length, visits: vs });
      wonLpgSeries.push({
        label,
        tonnes: Number(dayTonnes.toFixed(1)),
        cumulativeTonnes: Number(cumTonnes.toFixed(1)),
      });
    }
  }

  // Breakdowns
  const fuelBreakdown = countSorted(
    curCreatedRows.map(l => String((l.fuelId ? fuelMap.get(l.fuelId)?.name : '') || l.otherFuel || 'To confirm')),
  );
  const plantRaw = countSorted(
    curCreatedRows.map(l => String((l.plantTypeId ? plantMap.get(l.plantTypeId)?.name : '') || l.otherPlantType || 'To confirm')),
  );
  const plantBreakdown: Array<[string, number]> =
    plantRaw.length > 7
      ? [...plantRaw.slice(0, 6), ['Other plant types', plantRaw.slice(6).reduce((s, x) => s + x[1], 0)]]
      : plantRaw;

  const srcGroups = countSorted(
    curCreatedRows.map(l => String((l.sourceId ? srcMap.get(l.sourceId)?.name : '') || 'Other')),
  );
  const srcBreakdown = srcGroups.slice(0, 5).map(([label, value], i) => ({
    label,
    value,
    color: SRC_COLORS[i % SRC_COLORS.length],
  }));

  const savingByStage = STAGES_6.map((fullLabel, idx) => ({
    shortLabel: ['New', 'Cont.', 'Qual.', 'Survey', 'Prop.', 'Won'][idx],
    fullLabel,
    value: Number(
      (
        filteredLeads
          .filter(l => stageBucketIndex(stageMap.get(l.stageId || '')) === idx)
          .reduce((s, l) => s + leadMonthlySavingAtBasis(l) * 12, 0) / 1e7
      ).toFixed(2),
    ),
  }));

  // Field outcomes, per engineer & heatmap
  const visitOutcomesMap = leadOpts['visit-outcomes'] || [];
  const outcomeNameMap = new Map(visitOutcomesMap.map(o => [o.id, String(o.name || o.code || 'Completed')]));
  const visitOutcomes = countSorted(
    curVisits.map(v =>
      v.status === 'active'
        ? 'On site'
        : outcomeNameMap.get(v.outcomeId || '') || v.objectiveResult || 'Completed',
    ),
  );

  const engVisitGroups = new Map<string, { total: number; inside: number }>();
  for (const v of curVisits) {
    const name = empMap.get(v.employeeId)?.fullName || 'Engineer';
    const cur = engVisitGroups.get(name) || { total: 0, inside: 0 };
    cur.total += 1;
    if (v.insideRadius) cur.inside += 1;
    engVisitGroups.set(name, cur);
  }
  const visitsByEng = [...engVisitGroups.entries()]
    .map(([label, stat]) => ({
      label,
      value: stat.total,
      inRadiusPct: stat.total ? Math.round((stat.inside / stat.total) * 100) : null,
    }))
    .sort((a, b) => b.value - a.value);

  const heatMatrix = DAYS_MON_SAT.map(() => [0, 0, 0, 0, 0]);
  for (const v of curVisits) {
    const hm = istHourMinute(v.checkInAt);
    if (!hm || hm.wd === 0) continue;
    const band = hm.mins < 600 ? 0 : hm.mins < 720 ? 1 : hm.mins < 840 ? 2 : hm.mins < 960 ? 3 : 4;
    heatMatrix[hm.wd - 1][band] += 1;
  }

  // Vendors & procurement snapshots (live)
  const catNameById = new Map<string, string>([
    ...itemCategories.map(c => [c.id, String(c.name || c.code || 'Uncategorized')] as const),
    ...vendorCategories.map(c => [c.id, String(c.name || c.code || 'Uncategorized')] as const),
  ]);
  const activeVendors = vendorsRes.filter(v => String(v.status || 'Active').toLowerCase() !== 'blacklisted');
  const vendorCatCounts = new Map<string, number>();
  for (const v of activeVendors) {
    const seenForVendor = new Set<string>();
    for (const cid of v.categoryIds || []) {
      const catName = catNameById.get(cid);
      if (catName && !seenForVendor.has(catName)) {
        seenForVendor.add(catName);
        vendorCatCounts.set(catName, (vendorCatCounts.get(catName) || 0) + 1);
      }
    }
  }
  const vendorsByCat: Array<[string, number]> = [...vendorCatCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);

  const headSource = vendorCategories.filter(c => c.active !== false);
  const effectiveHeads = headSource.length ? headSource : itemCategories.filter(c => c.active !== false);
  const allCatNames = [...new Set(effectiveHeads.map(c => String(c.name || c.code || '')).filter(Boolean))];
  const uncoveredCats = allCatNames.filter(name => !vendorCatCounts.has(name));
  const boqCoverage = {
    covered: allCatNames.length ? allCatNames.length - uncoveredCats.length : vendorsByCat.length,
    total: allCatNames.length || Math.max(vendorsByCat.length, 1),
    missingCategories: uncoveredCats,
  };

  const itemById = new Map(itemsRes.map(i => [i.id, i]));
  const quotesByItem = new Map<string, ServerVendorQuote[]>();
  for (const q of quotesRes) {
    const list = quotesByItem.get(q.itemId) || [];
    list.push(q);
    quotesByItem.set(q.itemId, list);
  }
  const quoteSpread = [...quotesByItem.entries()]
    .filter(([, qs]) => qs.length >= 2)
    .map(([itemId, qs]) => {
      const prices = qs.map(x => toNumber(x.unitPrice, 0)).filter(p => p > 0);
      if (prices.length < 2) return null;
      const min = Math.min(...prices);
      const max = Math.max(...prices);
      const pct = min > 0 ? Math.round(((max - min) / min) * 100) : 0;
      const itemName = itemById.get(itemId)?.name || itemId;
      return {
        item: itemName,
        spreadPct: pct,
        label: `+${pct}% above L1`,
        l1Price: min,
        maxPrice: max,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => b.spreadPct - a.spreadPct)
    .slice(0, 8);

  // Filter lists (State <-> Engineer mutual narrowing)
  const statesList = states
    .filter(s => s.active !== false && (s.name || s.code))
    .map(s => ({ id: s.id, name: String(s.name || s.code) }));

  const ownersList = (employeesRes as ServerEmployee[])
    .filter(e => e.active !== false && e.fullName)
    .map(e => ({
      id: e.id,
      name: e.fullName,
      stateName: ownerStateName(e.id),
    }));

  const scopeParts: string[] = [];
  if (opts.stateFilter !== 'all') scopeParts.push(opts.stateFilter);
  if (opts.ownerFilter !== 'all') scopeParts.push(opts.ownerFilter);
  scopeParts.push(period.title);
  if (selectedBasis) {
    scopeParts.push(`Price basis ${selectedBasis.priceMonth} · ₹${toNumber(selectedBasis.lpgPricePerKg, 0).toFixed(2)}/kg`);
  }

  return {
    desc: period,
    unit,
    scopeLabel: scopeParts.join(' · '),
    activePriceBasis: selectedBasis,
    priceBases: priceBasesRes,
    curCreated: curCreatedRows.map(leadRef),
    curProp: curPropLeadRefs,
    curWon: curWonRows.map(leadRef),
    cur: {
      created: createdCount,
      proposals: proposalsCount,
      won: wonCount,
      winRate,
      savingCr: Number((useDashDirect ? dashboard!.sales.annualSaving.value / 1e7 : openAnnualSaving / 1e7).toFixed(1)),
      openSavingCr: Number(effectiveOpenSavingCr.toFixed(1)),
      openSavingInr: Math.round(effectiveOpenSavingInr),
      openSavingChangePct,
      visits: curVisits.length,
      avgTtp,
      reached,
      totalLeadsSnapshot: filteredLeads.length,
      openLeadsSnapshot: openLeads.length,
    },
    prev: {
      created: useDashDirect ? dashboard!.sales.leadsCreated.previous : prvCreatedRows.length,
      proposals: prevProposalsCount,
      won: prevWonCount,
      winRate: prevWinRate,
      savingCr: Number(((createdAnnualSaving ? prevCreatedAnnualSaving : 0) / 1e7).toFixed(1)),
      visits: prvVisits.length,
    },
    series,
    wonLpgSeries,
    funnelStages,
    fuelBreakdown,
    plantBreakdown,
    srcBreakdown,
    savingByStage,
    visitOutcomes,
    visitsByEng,
    heatMatrix,
    vendorsByCat,
    boqCoverage,
    quoteSpread,
    statesList,
    ownersList,
    reconciliation: {
      dashboardMatched: Boolean(useDashDirect),
      leadsTotal: filteredLeads.length,
      leadsOpen: openLeads.length,
      wonTotal: filteredLeads.filter(l => isStageWon(stageMap.get(l.stageId || ''))).length,
      visitsInRange: curVisits.length,
    },
  };
}

export function buildServerReportTables(run: ServerReportRunResult, fallbackDef?: V101ReportDef): Table[] {
  const cols = (run.columns?.length ? run.columns : fallbackDef?.cols || []).filter(c => c[3] > 0);
  const title = `Report ${String(run.reportId).padStart(2, '0')} · ${run.title}`;
  return [
    {
      title: `${title} Summary`,
      columns: ['Metric', 'Value'],
      rows: [
        ['As of Date', run.asOfDate || ''],
        ['Rows', run.total],
        ...(run.kpis || []).map(k => [
          k.label,
          typeof k.value === 'number' && Number.isFinite(k.value) ? Number(k.value.toFixed(2)) : null,
        ]) as Array<[string, number | string | null]>,
      ],
    },
    {
      title,
      columns: cols.map(c => c[1]),
      rows: (run.data || []).map(row =>
        cols.map(c => {
          const val = row?.[c[0]];
          if (val === undefined || val === null) return null;
          if (typeof val === 'number' || typeof val === 'string') return val;
          return JSON.stringify(val);
        }),
      ),
    },
  ];
}
