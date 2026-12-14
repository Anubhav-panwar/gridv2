/**
 * V101 Field Activity Data Engine (mirrors `script_12.js`).
 * Generates Today, Past Days (27 Nov – 3 Dec), Check-ins, Visit Log, Flags,
 * and Daily / Weekly Performance metrics for the Field Activity hub.
 */

import { V101_FIELD_SEED, V101_TODAY } from './store';
import type { V101FieldRep } from '../components/v101/mapTypes';
import type { V101Lead, V101Task } from './types';

export const FIELD_DATES_7 = [
  '2026-11-27',
  '2026-11-28',
  '2026-11-29',
  '2026-11-30',
  '2026-12-01',
  '2026-12-02',
  '2026-12-03',
];

export const LOCATION_SETUP_SWITCHES = [
  {
    key: 'always',
    title: 'Allow location all the time',
    sub: 'Android calls this "Allow all the time"',
    defaultOn: false,
  },
  {
    key: 'precise',
    title: 'Precise location',
    sub: 'Needed for 200 m customer check-in circles',
    defaultOn: true,
  },
  {
    key: 'battery',
    title: 'Battery saver exemption',
    sub: 'Keeps tracking steady in the pocket',
    defaultOn: false,
  },
  {
    key: 'notif',
    title: 'On-duty notifications',
    sub: 'Persistent status bar badge while on duty',
    defaultOn: true,
  },
] as const;

export const FIELD_REPS: V101FieldRep[] = V101_FIELD_SEED.EMP as unknown as V101FieldRep[];
export const FIELD_NARESH = V101_FIELD_SEED.NARESH;
export const FIELD_OFFICE = V101_FIELD_SEED.OFFICE as Array<{
  name: string;
  role: string;
  st: string;
  time: string;
  note?: string;
}>;
export const FIELD_CUSTS = V101_FIELD_SEED.CUSTS as Record<string, string[]>;

const PEOPLE_ROSTER = FIELD_REPS.map(e => ({ id: e.id, name: e.name, role: e.role })).concat([
  { id: 'naresh', name: FIELD_NARESH.name, role: FIELD_NARESH.role },
]);

const RT: Record<string, [string, number, string]> = {
  ravi: ['09:00', 30, '18:30'],
  anil: ['09:00', 15, '18:30'],
  priya: ['09:00', 30, '18:30'],
  kiran: ['08:00', 30, '17:30'],
  suresh: ['09:00', 15, '18:30'],
  naresh: ['09:00', 30, '18:30'],
};

const OFF: Record<string, string> = {
  ravi: 'Mansoorabad',
  anil: 'Mansoorabad',
  priya: 'Mansoorabad',
  kiran: 'Pashamylaram site',
  suresh: 'Mansoorabad',
  naresh: 'Nashik',
};

const BOSS: Record<string, string> = {
  ravi: 'Priya',
  anil: 'Priya',
  priya: 'Dhiraj',
  kiran: 'Dhiraj',
  suresh: 'Rajender Reddy',
  naresh: 'Dhiraj',
};

const OW = {
  early: [
    ['Interested', 24],
    ['Decision maker away', 22],
    ['Follow-up fixed', 22],
    ['Not interested', 16],
    ['Asked for proposal', 10],
    ['Trial agreed', 6],
  ],
  mid: [
    ['Follow-up fixed', 30],
    ['Asked for proposal', 20],
    ['Interested', 14],
    ['Quote shared', 12],
    ['Decision maker away', 12],
    ['Trial agreed', 7],
    ['Not interested', 5],
  ],
  late: [
    ['Follow-up fixed', 32],
    ['Quote shared', 24],
    ['Price negotiated', 14],
    ['Decision maker away', 14],
    ['Trial agreed', 10],
    ['Not interested', 6],
  ],
  cust: [
    ['Refill / order booked', 42],
    ['Service check done', 28],
    ['Follow-up fixed', 18],
    ['Complaint noted', 12],
  ],
} as const;

export function toMin(hmStr: string): number {
  const [h, m] = hmStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function fmtMin(mins: number): string {
  const m = Math.round(mins);
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return `${h < 10 ? '0' : ''}${h}:${mm < 10 ? '0' : ''}${mm}`;
}

export function durText(mins: number | null | undefined): string {
  if (mins == null) return '—';
  const m = Math.round(mins);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return `${h} h ${mm < 10 ? '0' : ''}${mm} m`;
}

export function dayLabelShort(ds: string): string {
  const d = new Date(`${ds}T12:00:00`);
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const mons = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${days[d.getDay()]} ${d.getDate()} ${mons[d.getMonth()]}`;
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export interface DayVisitRow {
  id: string;
  name: string;
  cust: string;
  arrT: string;
  leftT: string;
  onsiteT: string;
  travelTxt: string;
  live: boolean;
}

export interface DayFlagRow {
  id: string;
  name: string;
  type: 'idle' | 'offline' | 'missed';
  from: string;
  dur: string;
  text: string;
}

export interface DayPersonRow {
  id: string;
  name: string;
  role: string;
  checkin: string;
  checkout: string;
  dist: string;
  travel: string;
  onsite: string;
  flags: string;
  flagWarn: boolean;
  visits: string;
  now: { label: string; st: string };
  km: number;
  tm: number;
  om: number;
  nv: number;
  np: number;
}

export interface FieldDayReportData {
  off?: boolean;
  rows: DayPersonRow[];
  visits: DayVisitRow[];
  flags: DayFlagRow[];
  total: {
    checkin: string;
    dist: string;
    travel: string;
    onsite: string;
    flags: string;
    visits: string;
  };
}

export function buildFieldDayReport(
  ds: string,
  nareshState: 'missed' | 'reminded' | 'absent',
): FieldDayReportData {
  if (ds === V101_TODAY) {
    const rows: DayPersonRow[] = FIELD_REPS.map(e => ({
      id: e.id,
      name: e.name,
      role: e.role,
      checkin: e.checkin,
      checkout: '—',
      dist: e.dist,
      travel: e.travel,
      onsite: e.onsite,
      flags: e.idle === 'none' ? '—' : e.idle,
      flagWarn: e.idle !== 'none',
      visits: e.visits,
      now: { label: V101_FIELD_SEED.ST[e.st] || e.st, st: e.st },
      km: parseFloat(e.km) || 0,
      tm: 0,
      om: 0,
      nv: 0,
      np: 0,
    }));
    rows.push({
      id: 'naresh',
      name: FIELD_NARESH.name,
      role: FIELD_NARESH.role,
      checkin: '—',
      checkout: '—',
      dist: '—',
      travel: '—',
      onsite: '—',
      flags: nareshState === 'absent' ? 'absent' : 'not checked in',
      flagWarn: true,
      visits: '—',
      now: nareshState === 'absent' ? { label: 'Absent', st: 'absent' } : { label: 'Not checked in', st: 'missed' },
      km: 0,
      tm: 0,
      om: 0,
      nv: 0,
      np: 0,
    });
    const visits: DayVisitRow[] = [];
    FIELD_REPS.forEach(e => {
      e.tl.forEach(r => {
        if (r[0] === 'visit' || r[0] === 'live') {
          visits.push({
            id: e.id,
            name: e.name,
            cust: String(r[2]),
            arrT: String(r[1]),
            leftT: r[0] === 'live' ? 'on site' : String(r[6] || ''),
            onsiteT: String(r[4] || '').replace(' on site', ''),
            travelTxt: String(r[7] || ''),
            live: r[0] === 'live',
          });
        }
      });
    });
    visits.sort((a, b) => toMin(a.arrT) - toMin(b.arrT));
    const flags: DayFlagRow[] = [];
    FIELD_REPS.forEach(e => {
      e.tl.forEach(r => {
        if (r[0] === 'idle' || r[0] === 'idleNow' || r[0] === 'offline') {
          flags.push({
            id: e.id,
            name: e.name,
            type: r[0] === 'offline' ? 'offline' : 'idle',
            from: String(r[1]),
            dur: String(r[4] || ''),
            text: String(r[3] || ''),
          });
        }
      });
    });
    if (nareshState !== 'absent') {
      flags.push({
        id: 'naresh',
        name: FIELD_NARESH.name,
        type: 'missed',
        from: '09:30',
        dur: nareshState === 'reminded' ? 'reminded 13:15' : '3 h 45 m',
        text: 'Not checked in · was due at 09:30',
      });
    }
    return {
      rows,
      visits,
      flags,
      total: {
        checkin: nareshState === 'absent' ? '5 on duty · 1 absent' : '5 of 6 on duty',
        dist: '94.6 km',
        travel: '6 h 28 m',
        onsite: '11 h 32 m',
        flags: `${flags.length} flags`,
        visits: '10 of 19',
      },
    };
  }

  const d = new Date(`${ds}T12:00:00`);
  if (d.getDay() === 0) {
    return {
      off: true,
      rows: [],
      visits: [],
      flags: [],
      total: { checkin: 'Weekly off', dist: '0 km', travel: '—', onsite: '—', flags: '0 flags', visits: '0' },
    };
  }

  const seed = Number(ds.replace(/-/g, ''));
  const dr = rng(seed * 7 + 13);
  const leaveIdx = dr() < 0.45 ? Math.floor(dr() * PEOPLE_ROSTER.length) : -1;
  const rows: DayPersonRow[] = [];
  const visits: Array<DayVisitRow & { arrMin: number }> = [];
  const flags: DayFlagRow[] = [];

  PEOPLE_ROSTER.forEach((p, pi) => {
    const r = rng(seed * 31 + pi * 977);
    if (pi === leaveIdx) {
      rows.push({
        id: p.id,
        name: p.name,
        role: p.role,
        checkin: '—',
        checkout: '—',
        dist: '—',
        travel: '—',
        onsite: '—',
        flags: 'on leave',
        flagWarn: false,
        visits: '—',
        now: { label: 'On leave', st: 'leave' },
        km: 0,
        tm: 0,
        om: 0,
        nv: 0,
        np: 0,
      });
      return;
    }
    let t = 540 + Math.round(r() * 30);
    const checkin = t;
    t += 20 + Math.round(r() * 30);
    const list = FIELD_CUSTS[p.id] || [];
    const n = Math.min(list.length, p.id === 'kiran' ? 2 : 4 + Math.floor(r() * 2));
    let km = 0;
    let tm = 0;
    let om = 0;
    const pf: string[] = [];

    for (let i = 0; i < n; i++) {
      const travel = 12 + Math.round(r() * 24);
      const dist = Number((travel * (0.22 + r() * 0.1)).toFixed(1));
      t += travel;
      const arr = t;
      const onsite = p.id === 'kiran' ? 100 + Math.round(r() * 110) : 25 + Math.round(r() * 45);
      t += onsite;
      km += dist;
      tm += travel;
      om += onsite;
      visits.push({
        id: p.id,
        name: p.name,
        cust: list[i],
        arrT: fmtMin(arr),
        leftT: fmtMin(t),
        onsiteT: durText(onsite),
        travelTxt: `${travel} min · ${dist.toFixed(1)} km`,
        live: false,
        arrMin: arr,
      });
      if (i === 1) t += 40;
      if (r() < 0.1) {
        const s = 11 + Math.round(r() * 14);
        const area = list[i].split('· ')[1] || '';
        flags.push({
          id: p.id,
          name: p.name,
          type: 'idle',
          from: fmtMin(t),
          dur: `${s} min`,
          text: `No customer within 200 m · near ${area}`,
        });
        pf.push(`${s} min stop`);
        t += s;
      }
    }
    const back = 18 + Math.round(r() * 24);
    t += back;
    tm += back;
    km += back * 0.27;
    if (r() < 0.07) {
      const g = 15 + Math.round(r() * 35);
      flags.push({
        id: p.id,
        name: p.name,
        type: 'offline',
        from: fmtMin(checkin + 150),
        dur: `${g} min`,
        text: `Phone stopped sending location for ${g} min`,
      });
      pf.push(`${g} min no signal`);
    }
    t += 25 + Math.round(r() * 30);
    const checkout = Math.max(t, 1035 + Math.round(r() * 55));
    const planned = n + (r() < 0.35 ? 1 : 0);
    rows.push({
      id: p.id,
      name: p.name,
      role: p.role,
      checkin: fmtMin(checkin),
      checkout: fmtMin(checkout),
      dist: `${km.toFixed(1)} km`,
      travel: durText(tm),
      onsite: durText(om),
      flags: pf.length ? pf.join(', ') : '—',
      flagWarn: pf.length > 0,
      visits: `${n} of ${planned}`,
      now: { label: `Checked out ${fmtMin(checkout)}`, st: 'done' },
      km,
      tm,
      om,
      nv: n,
      np: planned,
    });
  });

  visits.sort((a, b) => a.arrMin - b.arrMin);
  const sum = (k: 'km' | 'tm' | 'om' | 'nv' | 'np') => rows.reduce((s, r) => s + r[k], 0);
  const present = rows.filter(r => r.checkin !== '—').length;

  return {
    rows,
    visits,
    flags,
    total: {
      checkin: `${present} of ${rows.length} worked`,
      dist: `${sum('km').toFixed(1)} km`,
      travel: durText(sum('tm')),
      onsite: durText(sum('om')),
      flags: `${flags.length} ${flags.length === 1 ? 'flag' : 'flags'}`,
      visits: `${sum('nv')} of ${sum('np')}`,
    },
  };
}

export interface PerfPersonDay {
  id: string;
  name: string;
  role: string;
  office: string;
  mgr: string;
  ds: string;
  st: string;
  stLabel: string;
  due?: string;
  checkin?: string;
  checkout?: string | null;
  late?: number;
  noCo?: boolean;
  hours?: number;
  vDone: number;
  vPlan: number;
  inR: number;
  siteN: number;
  fuDone: number;
  fuDue: number;
  fuMiss: number;
  tDone: number;
  tOver: number;
  lNew: number;
  lMoved: number;
  lProp: number;
  km: number;
  gap: number;
  battery: number;
  flags: string[];
  visits: Array<{ cust: string; type: string; arr: string; onsite: string; out: string; inR: boolean | null }>;
}

function outcomeFor(cust: string, x: number, leads: V101Lead[]) {
  const nm = cust.split(' · ')[0].toLowerCase();
  const L = leads.find(l => l.n.toLowerCase() === nm || l.n.toLowerCase().startsWith(nm));
  const st = L?.st || 'New';
  const list =
    st === 'Won'
      ? OW.cust
      : /Proposal|Negotiation/.test(st)
      ? OW.late
      : /Qualified|Site Survey/.test(st)
      ? OW.mid
      : OW.early;
  let total = list.reduce((s, a) => s + a[1], 0) * x;
  for (const a of list) {
    if ((total -= a[1]) < 0) return a[0];
  }
  return list[0][0];
}

export function buildPerformanceDay(
  ds: string,
  leads: V101Lead[],
  tasks: V101Task[],
  nareshState: 'missed' | 'reminded' | 'absent',
): { off?: boolean; rows: PerfPersonDay[] } {
  const NOW = toMin('13:15');
  const d = new Date(`${ds}T12:00:00`);
  if (d.getDay() === 0) {
    return {
      off: true,
      rows: PEOPLE_ROSTER.map(p => ({
        id: p.id,
        name: p.name,
        role: p.role,
        office: OFF[p.id],
        mgr: BOSS[p.id],
        ds,
        st: 'week',
        stLabel: 'Week off',
        vDone: 0,
        vPlan: 0,
        inR: 0,
        siteN: 0,
        fuDone: 0,
        fuDue: 0,
        fuMiss: 0,
        tDone: 0,
        tOver: 0,
        lNew: 0,
        lMoved: 0,
        lProp: 0,
        km: 0,
        gap: 0,
        battery: 100,
        flags: [],
        visits: [],
      })),
    };
  }

  const today = ds === V101_TODAY;
  const D = buildFieldDayReport(ds, nareshState);
  const rows: PerfPersonDay[] = PEOPLE_ROSTER.map((p, pi) => {
    const row = D.rows.find(r => r.id === p.id);
    const r = rng(Number(ds.replace(/-/g, '')) * 17 + pi * 131);
    const rt = RT[p.id];
    const e = today ? FIELD_REPS.find(x => x.id === p.id) : null;
    const base = {
      id: p.id,
      name: p.name,
      role: p.role,
      office: OFF[p.id],
      mgr: BOSS[p.id],
      ds,
    };

    if (!row || /leave/.test(row.flags)) {
      return {
        ...base,
        st: 'leave',
        stLabel: 'On leave',
        vDone: 0,
        vPlan: 0,
        inR: 0,
        siteN: 0,
        fuDone: 0,
        fuDue: 0,
        fuMiss: 0,
        tDone: 0,
        tOver: 0,
        lNew: 0,
        lMoved: 0,
        lProp: 0,
        km: 0,
        gap: 0,
        battery: 90,
        flags: [],
        visits: [],
      };
    }

    if (row.checkin === '—') {
      const miss = today && nareshState !== 'absent';
      return {
        ...base,
        st: miss ? 'missed' : 'off',
        stLabel: today ? (nareshState === 'absent' ? 'Absent' : 'Not checked in') : 'Absent',
        due: fmtMin(toMin(rt[0]) + rt[1]),
        vDone: 0,
        vPlan: 0,
        inR: 0,
        siteN: 0,
        fuDone: 0,
        fuDue: 0,
        fuMiss: 0,
        tDone: 0,
        tOver: 0,
        lNew: 0,
        lMoved: 0,
        lProp: 0,
        km: 0,
        gap: 0,
        battery: 80,
        flags: [],
        visits: [],
      };
    }

    const ci = toMin(row.checkin);
    const late = ci - toMin(rt[0]) > rt[1] ? ci - toMin(rt[0]) : 0;
    let co = row.checkout === '—' ? null : toMin(row.checkout);
    if (!today && r() < 0.12) co = null;
    const noCo = !today && co == null;
    const hours = (co == null ? (today ? NOW : toMin(rt[2])) : co) - ci;

    const vs = D.visits.filter(v => v.id === p.id);
    const visits = vs.map(v => {
      const online = !today && r() < 0.08;
      return {
        cust: v.cust.split(' · ')[0],
        type: online ? 'Online meeting' : 'Site visit',
        arr: v.arrT,
        onsite: v.onsiteT,
        out: v.live ? 'On site now' : outcomeFor(v.cust, r(), leads),
        inR: online ? null : v.live ? true : r() > 0.12,
      };
    });
    const vt = row.visits.match(/(\d+)\s*of\s*(\d+)/);
    const vDone = vt ? Number(vt[1]) : vs.length;
    const vPlan = vt ? Number(vt[2]) : vs.length;
    const site = visits.filter(v => v.inR !== null);
    const inR = site.filter(v => v.inR).length;
    const siteN = site.length;

    const ldMine = leads.filter(l => l.owner === p.name);
    let fuDone = 0;
    let fuDue = 0;
    let fuMiss = 0;
    let tDone = 0;
    let tOver = 0;
    if (today) {
      const isOpen = (l: V101Lead) => l.st !== 'Won' && l.st !== 'Lost';
      fuDue = ldMine.filter(l => l.fu === V101_TODAY && isOpen(l)).length;
      fuMiss = ldMine.filter(l => l.fu && l.fu < V101_TODAY && isOpen(l)).length;
      fuDone = Math.min(vDone, 1 + Math.floor(r() * 3));
      const tk = tasks.filter(t => (t.a || '').includes(p.name));
      tDone = tk.filter(t => t.col === 'done' && t.mod === V101_TODAY).length + Math.floor(r() * 2);
      tOver = tk.filter(t => t.col !== 'done' && t.due && t.due < V101_TODAY).length;
    } else {
      fuDone = Math.floor(r() * 4);
      fuDue = Math.floor(r() * 2);
      fuMiss = r() < 0.3 ? 1 + Math.floor(r() * 2) : 0;
      tDone = Math.floor(r() * 4);
      tOver = r() < 0.35 ? 1 + Math.floor(r() * 2) : 0;
    }

    const lNew = r() < 0.4 ? 1 : 0;
    const lMoved = Math.floor(r() * 3);
    const lProp = r() < 0.2 ? 1 : 0;
    const km = today && e ? parseFloat(e.dist) || 0 : row.km;
    const zeroKm = km < 1 && siteN > 0;
    const gap =
      today && e?.st === 'off'
        ? NOW - toMin('11:48')
        : D.flags.filter(f => f.id === p.id && f.type === 'offline').reduce((s, f) => s + (parseInt(f.dur, 10) || 0), 0);
    const stops = D.flags
      .filter(f => f.id === p.id && f.type === 'idle')
      .reduce((s, f) => s + (parseInt(f.dur, 10) || 0), 0);
    const battery = today && e?.st === 'off' ? 6 : 24 + Math.floor(r() * 70);

    let st = noCo ? 'late' : 'done';
    let stLabel = noCo ? 'Not checked out' : `Checked out ${fmtMin(co || toMin(rt[2]))}`;
    if (today && e) {
      st = e.st;
      stLabel =
        e.st === 'visit'
          ? 'At a site'
          : e.st === 'travel'
          ? 'On the move'
          : e.st === 'off'
          ? `Offline · ${durText(gap)}`
          : e.short;
    }

    const flags = [
      late ? `late ${durText(late)}` : '',
      noCo ? 'no check-out' : '',
      zeroKm ? '0 km with a site visit' : '',
      siteN && inR < siteN ? `${siteN - inR} check-in outside 200 m` : '',
      gap >= 15 ? `GPS gap ${durText(gap)}` : '',
      stops >= 10 ? `unplanned stop ${durText(stops)}` : '',
      fuMiss ? `${fuMiss} follow-up${fuMiss > 1 ? 's' : ''} missed` : '',
    ].filter(Boolean);

    return {
      ...base,
      st,
      stLabel,
      checkin: row.checkin,
      checkout: co == null ? null : fmtMin(co),
      late,
      noCo,
      hours,
      vDone,
      vPlan,
      inR,
      siteN,
      fuDone,
      fuDue,
      fuMiss,
      tDone,
      tOver,
      lNew,
      lMoved,
      lProp,
      km,
      gap,
      battery,
      flags,
      visits,
    };
  });

  return { rows };
}

export function buildPerformanceRange(
  from: string,
  to: string,
  leads: V101Lead[],
  tasks: V101Task[],
  nareshState: 'missed' | 'reminded' | 'absent',
) {
  const days = FIELD_DATES_7.filter(d => d >= from && d <= to);
  const per = days.map(ds => buildPerformanceDay(ds, leads, tasks, nareshState));
  return PEOPLE_ROSTER.map((p, i) => {
    const ds = per.map(x => x.rows[i]);
    const work = ds.filter(x => !!x.checkin);
    const wd = ds.filter(x => x.st !== 'week');
    const sumNum = (k: 'hours' | 'vDone' | 'vPlan' | 'inR' | 'siteN' | 'lNew' | 'lMoved' | 'lProp' | 'fuDone' | 'fuMiss' | 'tDone' | 'km') =>
      work.reduce((t, x) => t + (Number(x[k]) || 0), 0);

    return {
      id: p.id,
      name: p.name,
      role: p.role,
      office: OFF[p.id],
      mgr: BOSS[p.id],
      days: ds,
      wd: wd.length,
      worked: work.length,
      leave: ds.filter(x => x.st === 'leave').length,
      absent: ds.filter(x => x.st === 'off' || x.st === 'missed').length,
      lateDays: work.filter(x => (x.late || 0) > 0).length,
      avgIn: work.length
        ? fmtMin(work.reduce((t, x) => t + toMin(x.checkin || '09:00'), 0) / work.length)
        : '—',
      noCo: work.filter(x => x.noCo).length,
      hours: sumNum('hours'),
      vDone: sumNum('vDone'),
      vPlan: sumNum('vPlan'),
      inR: sumNum('inR'),
      siteN: sumNum('siteN'),
      lNew: sumNum('lNew'),
      lMoved: sumNum('lMoved'),
      lProp: sumNum('lProp'),
      fuDone: sumNum('fuDone'),
      fuMiss: sumNum('fuMiss'),
      tDone: sumNum('tDone'),
      km: sumNum('km'),
      gapDays: work.filter(x => x.gap >= 15).length,
    };
  });
}
