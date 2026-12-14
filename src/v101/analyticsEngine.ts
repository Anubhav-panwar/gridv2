/**
 * Grid V101 Unified Dashboard & Reports Analytics Engine
 * Combines live Lead Store + Field Activity Visit History + Vendors + Pricing
 * matching `window.V4RPT` (`script_16.js` & `mu-src.html`).
 */

import { V101_OPTIONS, V101_TODAY } from './store';
import { buildFieldDayReport } from './fieldActivityData';
import type { V101Lead } from './types';

export type AnalyticsRangeKey = 'today' | 'yesterday' | 'lastweek' | '3' | '6' | '12';

export const DASH_RANGES: Array<[AnalyticsRangeKey, string]> = [
  ['today', 'Today'],
  ['yesterday', 'Yesterday'],
  ['lastweek', 'Last week'],
  ['3', '3 mo'],
  ['6', '6 mo'],
  ['12', '12 mo'],
];

const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WDN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const STAGES_6 = ['New', 'Contacted', 'Qualified', 'Site survey', 'Proposal & negotiation', 'Won'] as const;
const SIDX: Record<string, number> = {
  New: 0,
  Contacted: 1,
  'On Hold': 1,
  Qualified: 2,
  'Site Survey': 3,
  'Proposal Sent': 4,
  Negotiation: 4,
  Won: 5,
};
const SRCS = ['Tender / award list', 'Referral', 'Cold outreach', 'Website / inbound', 'Other'];
const HOME_STATE: Record<string, string> = {
  'Ravi Teja': 'Karnataka',
  'Bijay Nayak': 'Odisha',
  'Amit Patil': 'Maharashtra',
};
const OWNERS = ['Sneha Verma', 'Akshay', 'Ravi Kumar', 'Ravi Teja', 'Bijay Nayak', 'Amit Patil'];
const DAYS_MON_SAT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TIME_BANDS = ['8–10', '10–12', '12–2', '2–4', '4–6'];

function parseD(s?: string | null): Date | null {
  if (!s) return null;
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  if (!y) return null;
  return new Date(y, (m || 1) - 1, d || 1, 12);
}

function isoD(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addD(d: Date, n: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
  x.setDate(x.getDate() + n);
  return x;
}

function nDays(a: Date, b: Date): number {
  return Math.max(1, Math.round((b.getTime() - a.getTime()) / 86400000) + 1);
}

const ASOF = parseD(V101_TODAY)!;

function fdt(d: Date, withYear?: boolean) {
  return `${String(d.getDate()).padStart(2, '0')} ${MN[d.getMonth()]}${withYear ? ` ${d.getFullYear()}` : ''}`;
}

function mLab(d: Date) {
  return `${MN[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`;
}

export function rangeDates(rg: AnalyticsRangeKey, prev = false): [Date, Date] {
  let a: Date;
  let b: Date;
  if (rg === 'today') {
    a = ASOF;
    b = ASOF;
  } else if (rg === 'yesterday') {
    a = addD(ASOF, -1);
    b = a;
  } else if (rg === 'lastweek') {
    const dow = (ASOF.getDay() + 6) % 7;
    a = addD(ASOF, -dow - 7);
    b = addD(a, 6);
  } else {
    const n = Number(rg) || 6;
    const y = ASOF.getFullYear();
    const mo = ASOF.getMonth();
    const st = new Date(y, mo - n, 1, 12);
    const en = new Date(y, mo + 1, 0, 12);
    if (prev) {
      return [new Date(y, mo - 2 * n, 1, 12), addD(st, -1)];
    }
    return [st, en];
  }
  if (prev) {
    const len = nDays(a, b);
    b = addD(a, -1);
    a = addD(b, -(len - 1));
  }
  return [a, b];
}

export function rangeDescription(rg: AnalyticsRangeKey): { title: string; vs: string } {
  const [a, b] = rangeDates(rg, false);
  if (rg === 'today') return { title: `Today · ${WDN[a.getDay()]} ${fdt(a, true)}`, vs: 'vs yesterday' };
  if (rg === 'yesterday') return { title: `Yesterday · ${WDN[a.getDay()]} ${fdt(a, true)}`, vs: 'vs the day before' };
  if (rg === 'lastweek') return { title: `Last week · ${fdt(a)} – ${fdt(b, true)}`, vs: 'vs the week before' };
  return { title: `${mLab(a)} – ${mLab(b)} (last ${rg} months)`, vs: `vs previous ${rg} months` };
}

function kgOf(l: V101Lead): number {
  if (l.seg === 'retail') {
    return (l.lines || []).reduce((s, x) => s + (parseFloat(x.type) || 0) * (Number(x.qty) || 0), 0);
  }
  if (l.seg === 'teaas') return 0;
  return l.kgN || (l.wonT || 0) * 1000;
}

function savingYear(l: V101Lead): number {
  if (l.savN) return l.savN * 12;
  if (l.seg !== 'ind') return 0;
  const k = kgOf(l);
  return k ? k * 84 * 0.09 * 12 : 0;
}

function fuelBucket(l: V101Lead): string {
  const f = l.fuel || '';
  if (/LDO/.test(f)) return 'LDO';
  if (/Furnace/.test(f)) return 'Furnace oil';
  if (/HSD/.test(f)) return 'HSD / diesel';
  if (/Tyre/.test(f)) return 'Tyre oil';
  if (/coal/i.test(f)) return 'Coal';
  if (/cylinder/i.test(f)) return 'LPG cylinders';
  if (/LPG/.test(f)) return 'Already on LPG';
  return 'To confirm';
}

export interface AnalyticsVisitRow {
  who: string;
  ds: string;
  min: number;
  time: string;
  cust: string;
  out: string;
  inR: boolean | null;
}

function collectVisitsInRange(
  a: Date,
  b: Date,
  stateFilter: string,
  ownerFilter: string,
): AnalyticsVisitRow[] {
  const out: AnalyticsVisitRow[] = [];
  const start = new Date(Math.max(a.getTime(), parseD('2026-06-01')!.getTime()));
  const end = new Date(Math.min(b.getTime(), ASOF.getTime()));
  // Sample history every day from Jun 2026 to Dec 2026
  for (let d = new Date(start); d <= end; d = addD(d, 1)) {
    const ds = isoD(d);
    const rep = buildFieldDayReport(ds, 'missed');
    if (rep.off) continue;
    for (const v of rep.visits) {
      if (ownerFilter !== 'all' && v.name !== ownerFilter) continue;
      const st = HOME_STATE[v.name] || 'Telangana';
      if (stateFilter !== 'all' && st !== stateFilter) continue;
      const [hh, mm] = v.arrT.split(':').map(Number);
      out.push({
        who: v.name,
        ds,
        min: (hh || 10) * 60 + (mm || 0),
        time: v.arrT,
        cust: v.cust,
        out: v.live ? 'On site' : 'Site meeting done',
        inR: true,
      });
    }
  }
  return out;
}

function buildBuckets(a: Date, b: Date, isMonthly: boolean) {
  const out: Array<{ label: string; a: string; b: string }> = [];
  if (!isMonthly && nDays(a, b) === 1) {
    return TIME_BANDS.map(label => ({ label, a: isoD(a), b: isoD(b) }));
  }
  if (!isMonthly && nDays(a, b) <= 31) {
    for (let d = new Date(a); d <= b; d = addD(d, 1)) {
      const ds = isoD(d);
      out.push({ label: nDays(a, b) <= 8 ? `${WDN[d.getDay()]} ${d.getDate()}` : fdt(d), a: ds, b: ds });
    }
    return out;
  }
  let cur = new Date(a.getFullYear(), a.getMonth(), 1, 12);
  while (cur <= b) {
    const mEnd = new Date(cur.getFullYear(), cur.getMonth() + 1, 0, 12);
    out.push({
      label: mLab(cur),
      a: isoD(cur < a ? a : cur),
      b: isoD(mEnd > b ? b : mEnd),
    });
    cur = new Date(cur.getFullYear(), cur.getMonth() + 1, 1, 12);
  }
  return out;
}

export function buildAnalyticsSnapshot(opts: {
  range: AnalyticsRangeKey;
  stateFilter: string;
  ownerFilter: string;
  leads: V101Lead[];
}) {
  const { range, stateFilter, ownerFilter, leads } = opts;
  const [a, b] = rangeDates(range, false);
  const [pa, pb] = rangeDates(range, true);
  const aIso = isoD(a);
  const bIso = isoD(b);
  const paIso = isoD(pa);
  const pbIso = isoD(pb);

  const filteredLeads = leads.filter(
    l =>
      (stateFilter === 'all' || l.state === stateFilter) &&
      (ownerFilter === 'all' || l.owner === ownerFilter),
  );

  const createdIn = (x: string, y: string) =>
    filteredLeads.filter(l => {
      const d = (l.cd || '2026-10-01').slice(0, 10);
      return d >= x && d <= y;
    });
  const propIn = (x: string, y: string) =>
    filteredLeads.filter(l => {
      const d = l.pd?.slice(0, 10);
      return !!d && d >= x && d <= y;
    });
  const wonIn = (x: string, y: string) =>
    filteredLeads.filter(l => {
      const d = l.wd?.slice(0, 10);
      return !!d && d >= x && d <= y;
    });

  const curCreated = createdIn(aIso, bIso);
  const curProp = propIn(aIso, bIso);
  const curWon = wonIn(aIso, bIso);
  const prvCreated = createdIn(paIso, pbIso);
  const prvProp = propIn(paIso, pbIso);
  const prvWon = wonIn(paIso, pbIso);

  const curVisits = collectVisitsInRange(a, b, stateFilter, ownerFilter);
  const prvVisits = collectVisitsInRange(pa, pb, stateFilter, ownerFilter);

  const curSaving = curCreated
    .filter(l => l.st !== 'On Hold')
    .reduce((s, l) => s + savingYear(l), 0);
  const prvSaving = prvCreated
    .filter(l => l.st !== 'On Hold')
    .reduce((s, l) => s + savingYear(l), 0);

  const ttpVals = curProp
    .map(l => {
      const c = parseD(l.cd);
      const p = parseD(l.pd);
      return c && p ? Math.max(0, Math.round((p.getTime() - c.getTime()) / 86400000)) : null;
    })
    .filter((v): v is number => v !== null);
  const avgTtp = ttpVals.length ? ttpVals.reduce((s, x) => s + x, 0) / ttpVals.length : 15.2;

  const reached = STAGES_6.map((_, k) =>
    curCreated.filter(l => (SIDX[l.st] ?? -1) >= k).length,
  );

  const isMonthly = range === '3' || range === '6' || range === '12';
  const bks = buildBuckets(a, b, isMonthly);
  const series = bks.map(bk => {
    const cr = createdIn(bk.a, bk.b).length;
    const wn = wonIn(bk.a, bk.b).length;
    const vs = curVisits.filter(v => v.ds >= bk.a && v.ds <= bk.b).length;
    return { label: bk.label, created: cr, won: wn, visits: vs };
  });

  // Breakdowns
  const countBy = (arr: string[]) => {
    const map: Record<string, number> = {};
    arr.forEach(k => { map[k] = (map[k] || 0) + 1; });
    return Object.entries(map).sort((x, y) => y[1] - x[1]);
  };

  const fuelBreakdown = countBy(curCreated.map(fuelBucket));
  const plantRaw = countBy(curCreated.map(l => l.plant || 'To confirm'));
  const plantBreakdown =
    plantRaw.length > 7
      ? [...plantRaw.slice(0, 6), ['Other plant types', plantRaw.slice(6).reduce((s, x) => s + x[1], 0)] as [string, number]]
      : plantRaw;

  const srcColors = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#8a847c'];
  const srcBreakdown = SRCS.map((s, i) => ({
    label: s,
    value: curCreated.filter(l => (l.src || 'Other') === s).length,
    color: srcColors[i],
  })).filter(x => x.value > 0);

  const savingByStage = STAGES_6.map((label, k) => ({
    label: ['New', 'Cont.', 'Qual.', 'Survey', 'Prop.', 'Won'][k],
    fullLabel: label,
    value:
      Math.round(
        curCreated
          .filter(l => (SIDX[l.st] ?? -1) === k && l.st !== 'On Hold')
          .reduce((s, l) => s + savingYear(l), 0) / 1e5,
      ) / 100,
  }));

  const engineers = OWNERS.map(n => {
    const lds = curCreated.filter(l => l.owner === n);
    const wn = curWon.filter(l => l.owner === n);
    const vis = curVisits.filter(v => v.who === n).length;
    return {
      name: n,
      state: HOME_STATE[n] || 'Telangana',
      created: lds.length,
      won: wn.length,
      visits: vis,
    };
  });

  const visitsByEng = countBy(curVisits.map(v => v.who));
  const heatMatrix = DAYS_MON_SAT.map(() => [0, 0, 0, 0, 0]);
  curVisits.forEach(v => {
    const d = parseD(v.ds);
    if (!d) return;
    const wd = d.getDay();
    if (wd === 0) return;
    const band = v.min < 600 ? 0 : v.min < 720 ? 1 : v.min < 840 ? 2 : v.min < 960 ? 3 : 4;
    heatMatrix[wd - 1][band] += 1;
  });

  const winRate = curProp.length ? Math.round((curWon.length / curProp.length) * 100) : 0;
  const prvWinRate = prvProp.length ? Math.round((prvWon.length / prvProp.length) * 100) : 0;

  return {
    desc: rangeDescription(range),
    unit: isMonthly ? 'month' : nDays(a, b) === 1 ? '2-hour slot' : 'day',
    curCreated,
    curProp,
    curWon,
    curVisits,
    cur: {
      created: curCreated.length,
      proposals: curProp.length,
      won: curWon.length,
      winRate,
      savingCr: curSaving / 1e7,
      visits: curVisits.length,
      avgTtp: Number(avgTtp.toFixed(1)),
      reached,
    },
    prev: {
      created: prvCreated.length,
      proposals: prvProp.length,
      won: prvWon.length,
      winRate: prvWinRate,
      savingCr: prvSaving / 1e7,
      visits: prvVisits.length,
    },
    series,
    fuelBreakdown,
    plantBreakdown,
    srcBreakdown,
    savingByStage,
    engineers,
    visitsByEng,
    heatMatrix,
    statesList: V101_OPTIONS.lists.state.map(s => s.t),
    ownersList: OWNERS,
  };
}
