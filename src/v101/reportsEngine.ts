/**
 * Grid V101 In-App Reports & Dashboard Analytics Engine.
 * Faithfully mirrors `window.RV` (script_26.js) + `window.V4RPT` for all 17 Reports.
 */

import reportsSeed from './data/reportsSeed.json';
import { inr, formatLakhCrore, formatDMY } from '../components/theme';

export interface ReportCol {
  0: string; // key
  1: string; // label
  2: string; // fmt type
  3: number; // visible flag
}

export interface ReportKpiDef {
  label: string;
  kind: 'count' | 'sum' | 'avg' | 'ratio' | 'sumratio';
  key?: string;
  crit?: Array<[string, unknown]>;
  num?: string | Array<[string, unknown]>;
  den?: string | Array<[string, unknown]>;
  fmt: string;
  color?: string;
}

export interface ReportBreakdownDef {
  title: string;
  dim: string;
  kind?: 'count' | 'sum' | 'avg';
  key?: string;
  fmt?: string;
  share?: boolean;
  chart?: string;
  order?: string[];
  top?: number;
  sort?: 'name' | 'val';
  series?: [string, string[]];
  crit?: Array<[string, unknown]>;
}

export interface V101ReportDef {
  no: number;
  title: string;
  sub: string;
  period: string;
  source?: string;
  cols: ReportCol[];
  filters: string[];
  kpis: ReportKpiDef[];
  breakdowns: ReportBreakdownDef[];
  rows: Array<Array<string | number | null>>;
  ix?: Record<string, number>;
}

export const ALL_REPORTS: V101ReportDef[] = (reportsSeed as unknown as V101ReportDef[]).map(r => {
  const ix: Record<string, number> = {};
  r.cols.forEach((c, i) => { ix[c[0]] = i; });
  return { ...r, ix };
});

export function getReportByNo(no: number): V101ReportDef | undefined {
  return ALL_REPORTS.find(r => r.no === no);
}

const DATE_COL: Record<number, string> = {
  1: 'c', 2: 'due', 3: 'c', 4: 'm', 5: 'd', 6: 'd', 7: 'd', 8: 'f',
  9: 'q', 10: 'd', 11: 'd', 12: 'd', 13: 'eff', 14: 'd',
  15: '', 16: '', 17: '',
};

const TODAY = '2026-12-03';
const MI: Record<string, number> = {
  Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11,
};

function pad(n: number) { return n < 10 ? `0${n}` : `${n}`; }
function parseDate(s: string) {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12);
}
function iso(d: Date) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function addD(s: string, n: number) { const d = parseDate(s); d.setDate(d.getDate() + n); return iso(d); }

export type ReportPeriodKey =
  | 'all'
  | 'today'
  | 'yesterday'
  | 'thisweek'
  | 'lastweek'
  | 'thismonth'
  | 'lastmonth'
  | 'last3'
  | 'last6'
  | 'last12'
  | 'custom';

export const REPORT_PERIODS: Array<[ReportPeriodKey, string]> = [
  ['all', 'Whole'], ['today', 'Today'], ['yesterday', 'Yesterday'],
  ['thisweek', 'This week'], ['lastweek', 'Last week'], ['thismonth', 'This month'],
  ['lastmonth', 'Last month'], ['last3', '3 mo'], ['last6', '6 mo'], ['last12', '12 mo'],
  ['custom', 'Custom'],
];

export function periodRange(
  pk: ReportPeriodKey,
  custom?: [string, string],
  referenceDate = TODAY,
): [string, string] | null {
  const ref = referenceDate.slice(0, 10) || TODAY;
  const d = parseDate(ref);
  const dow = (d.getDay() + 6) % 7;
  const y = d.getFullYear();
  const m = d.getMonth();
  const mStart = (yy: number, mm: number) => iso(new Date(yy, mm, 1, 12));
  const mEnd = (yy: number, mm: number) => iso(new Date(yy, mm + 1, 0, 12));
  switch (pk) {
    case 'today': return [ref, ref];
    case 'yesterday': return [addD(ref, -1), addD(ref, -1)];
    case 'thisweek': return [addD(ref, -dow), ref];
    case 'lastweek': return [addD(ref, -dow - 7), addD(ref, -dow - 1)];
    case 'thismonth': return [mStart(y, m), ref];
    case 'lastmonth': return [mStart(y, m - 1), mEnd(y, m - 1)];
    case 'last3': return [mStart(y, m - 3), mEnd(y, m - 1)];
    case 'last6': return [mStart(y, m - 6), mEnd(y, m - 1)];
    case 'last12': return [mStart(y, m - 12), mEnd(y, m - 1)];
    case 'custom': return custom?.[0] && custom?.[1] ? custom : null;
    default: return null;
  }
}

export function matchCriteria(rep: V101ReportDef, row: Array<string | number | null>, crit?: Array<[string, unknown]>): boolean {
  if (!crit) return true;
  const ix = rep.ix || {};
  for (const [k, v] of crit) {
    const x = row[ix[k]];
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const rule = v as { op: string; v: string | number };
      if (rule.op === '>' && !(typeof x === 'number' && x > Number(rule.v))) return false;
      if (rule.op === '<>' && (rule.v === '' ? (x == null || x === '') : String(x) === String(rule.v))) return false;
      if (rule.op === 'eq' && String(x) !== String(rule.v)) return false;
      if (rule.op === 'num' && !(typeof x === 'number' && x !== 0)) return false;
      if (rule.op === '>=' && !(Number(x) >= Number(rule.v))) return false;
      if (rule.op === '<=' && !(Number(x) <= Number(rule.v))) return false;
    } else if (Array.isArray(v)) {
      if (!v.includes(x)) return false;
    } else if (x !== v) {
      return false;
    }
  }
  return true;
}

export function filterReportRows(
  rep: V101ReportDef,
  periodKey: ReportPeriodKey,
  filters: Record<string, string>,
  drillCrit?: Array<[string, unknown]> | null,
  customRange?: [string, string],
): Array<Array<string | number | null>> {
  const ix = rep.ix || {};
  const dk = DATE_COL[rep.no];
  const r = dk ? periodRange(periodKey, customRange) : null;

  return rep.rows.filter(row => {
    if (dk && r) {
      const v = row[ix[dk]];
      if (!v) return false;
      const vs = String(v);
      if (/^[A-Z][a-z]{2}-\d{4}$/.test(vs)) {
        const [mn, yr] = vs.split('-');
        const s = iso(new Date(Number(yr), MI[mn] ?? 0, 1, 12));
        const e = iso(new Date(Number(yr), (MI[mn] ?? 0) + 1, 0, 12));
        if (e < r[0] || s > r[1]) return false;
      } else {
        const dStr = vs.slice(0, 10);
        if (dStr < r[0] || dStr > r[1]) return false;
      }
    }
    for (const k of Object.keys(filters)) {
      if (filters[k] && String(row[ix[k]] ?? '') !== filters[k]) return false;
    }
    if (drillCrit && !matchCriteria(rep, row, drillCrit)) return false;
    return true;
  });
}

export function aggReport(
  rep: V101ReportDef,
  rows: Array<Array<string | number | null>>,
  kind: 'count' | 'sum' | 'avg',
  key?: string,
  crit?: Array<[string, unknown]>,
): number {
  const ix = rep.ix || {};
  const rs = rows.filter(r => matchCriteria(rep, r, crit));
  if (kind === 'count') return rs.length;
  const colIdx = key ? ix[key] : -1;
  if (colIdx < 0) return 0;
  const vals = rs.map(r => r[colIdx]).filter((v): v is number => typeof v === 'number');
  const s = vals.reduce((a, b) => a + b, 0);
  return kind === 'sum' ? s : vals.length ? s / vals.length : 0;
}

export function evalReportKpi(rep: V101ReportDef, rows: Array<Array<string | number | null>>, k: ReportKpiDef): number {
  if (k.kind === 'ratio') {
    const d = aggReport(rep, rows, 'count', undefined, k.den as Array<[string, unknown]>);
    return d ? aggReport(rep, rows, 'count', undefined, k.num as Array<[string, unknown]>) / d : 0;
  }
  if (k.kind === 'sumratio') {
    const d = aggReport(rep, rows, 'sum', k.den as string, k.crit);
    return d ? aggReport(rep, rows, 'sum', k.num as string, k.crit) / d : 0;
  }
  return aggReport(rep, rows, k.kind, k.key, k.crit);
}

export function fmtReportValue(v: unknown, f?: string): string {
  if (v == null || v === '') return '—';
  const num = Number(v);
  switch (f) {
    case 'inr': return Number.isFinite(num) ? formatLakhCrore(num) : '—';
    case 'inr2': return Number.isFinite(num) ? `₹${inr(num, 2)}` : '—';
    case 'pct': return Number.isFinite(num) ? `${(num * 100).toFixed(1)}%` : '—';
    case 'int': return typeof v === 'number' ? (Number.isFinite(num) ? inr(num) : '—') : String(v);
    case 'kg': return Number.isFinite(num) ? `${inr(num)} kg` : '—';
    case 'km': return Number.isFinite(num) ? `${num.toFixed(1)} km` : '—';
    case 'min': return Number.isFinite(num) ? `${inr(num)} min` : '—';
    case 'dec1': return typeof v === 'number' ? (Number.isFinite(num) ? num.toFixed(1) : '—') : String(v);
    case 'date': return formatDMY(String(v));
    case 'dt': return `${formatDMY(String(v)).slice(0, 6)} ${String(v).slice(11, 16)}`;
    case 'time': return String(v).slice(0, 5);
    default: return String(v);
  }
}

export function computeBreakdown(
  rep: V101ReportDef,
  rows: Array<Array<string | number | null>>,
  b: ReportBreakdownDef,
) {
  const ix = rep.ix || {};
  const kind = b.kind || 'count';
  let cats: string[];
  if (b.order) {
    cats = [...b.order];
  } else {
    const counts: Record<string, number> = {};
    for (const r of rows) {
      if (!matchCriteria(rep, r, b.crit)) continue;
      const val = String(r[ix[b.dim]] ?? '—');
      counts[val] = (counts[val] || 0) + (kind === 'sum' ? Number(r[ix[b.key || '']] || 0) : 1);
    }
    cats = Object.keys(counts).sort(b.sort === 'name' ? undefined : (x, y) => counts[y] - counts[x]);
    if (b.top) cats = cats.slice(0, b.top);
  }

  const series = b.series ? b.series[1] : [null];
  const data = cats
    .map(cat => {
      const vs = series.map(sv =>
        aggReport(
          rep,
          rows,
          kind,
          b.key,
          [[b.dim, cat] as [string, unknown]]
            .concat(b.crit || [])
            .concat(sv === null ? [] : [[b.series![0], sv]]),
        ),
      );
      const tot =
        kind === 'avg'
          ? aggReport(rep, rows, 'avg', b.key, [[b.dim, cat] as [string, unknown]].concat(b.crit || []))
          : vs.reduce((a, x) => a + x, 0);
      return { cat, vals: vs, tot };
    })
    .filter(d => d.tot > 0);

  return { cats: data, series: b.series ? b.series[1] : null, fmt: b.fmt || 'int' };
}
