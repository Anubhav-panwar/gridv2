/**
 * Grid V101 Calculation Engines (1:1 TypeScript ports of V12, PE, PI, PBC, and Priority parameters).
 * Powers Industrial scoring/estimates, Retail Business scoring, SAAS/TEaaS heat load & savings,
 * and the 6-step Proposal Builder.
 */

import proposalSeed from './data/proposalSeed.json';
import type { RetailCylinderLine, TeaasEquipmentLine } from './types';

// ─── Shared Constants ─────────────────────────────────────────────────────────

export const RETAIL_CYLINDER_SIZES = ['17 kg', '19 kg', '21 kg', '33 kg', '35 kg', '47.5 kg'] as const;
export const RETAIL_BRANDS = ['HP', 'Indane', 'Bharat', 'Super Gas', 'Total', 'Go Gas', 'Pure', 'Others'] as const;
export const RETAIL_BIZ_TYPES = [
  'Hotel',
  'Restaurant',
  'Dhaba',
  'Tiffin centre',
  'Bakery',
  'Sweet shop',
  'Hostel',
  'Hospital',
  'Industrial canteen',
  'Caterer',
  'Other',
] as const;

export const RETAIL_PRICE_LIST: {
  asOf: string;
  rows: Record<string, [number, number]>;
} = {
  asOf: 'Dec-2026',
  rows: {
    '17 kg': [1480, 150],
    '19 kg': [1690, 165],
    '21 kg': [1860, 180],
    '33 kg': [2920, 260],
    '35 kg': [3090, 275],
    '47.5 kg': [4190, 370],
  },
};

export const RETAIL_SCORE_CFG = { lo: 10000, hi: 500000, high: 70, med: 45 };

export const TEAAS_EQ_TYPES = ['Boiler', 'Thermic fluid heater', 'Hot water generator', 'Hot air generator', 'Others'] as const;
export const TEAAS_BIO_TYPES = ['Rice husk', 'Wood chips', 'Briquettes', 'Pellets', 'Other biomass'] as const;
export const TEAAS_TENURES = [5, 7, 10, 15] as const;
export const KCAL_PER_KG_STEAM = 600;

export const STAGE_CADENCE: Record<string, number> = {
  New: 2,
  Contacted: 3,
  Qualified: 7,
  'Site Survey': 7,
  'Proposal Sent': 3,
  Negotiation: 2,
  'On Hold': 30,
};

export const STAGE_POINTS: Record<string, number> = {
  New: 2,
  Contacted: 5,
  Qualified: 8,
  'Site Survey': 12,
  'Proposal Sent': 15,
  Negotiation: 18,
  Won: 20,
  'On Hold': 3,
  Lost: 0,
};

export const TEAAS_PLANT_GROUPS: Array<{ eq: string[]; note?: string; p: string[] }> = [
  {
    eq: ['Boiler', 'Thermic fluid heater', 'Hot water generator'],
    p: [
      'Pharma & bulk drugs', 'Chemicals, dyes & paints', 'Agrochemicals & fertilisers',
      'Resins, adhesives & polymers', 'Soap, detergent & cosmetics', 'Lubricants & grease blending',
      'Rubber & tyre', 'Plastics & PVC', 'Paper & corrugated packaging', 'Plywood, timber & MDF',
      'Textiles, dyeing & processing', 'Spinning & weaving (sizing)', 'Garment laundry & finishing',
      'Leather tanning & finishing', 'Printing & lamination', 'Edible oil refinery / solvent extraction',
      'Bitumen emulsion / modified bitumen', 'Foam, mattress & coir', 'Snacks, namkeen & noodles',
    ],
  },
  {
    eq: ['Boiler', 'Hot water generator'],
    p: [
      'Food processing', 'Dairy', 'Beverages & bottling', 'Distillery & brewery',
      'Sugar & jaggery', 'Seafood, meat & poultry processing', 'Hotels, hospitals & laundries',
      'Feed mills (cattle / poultry / aqua)', 'Cold storage / ice plants (absorption)',
      'Laboratories & R&D', 'Captive steam / hot-water utility', 'Cooling via absorption chiller',
    ],
  },
  { eq: ['Hot air generator', 'Boiler', 'Thermic fluid heater'], p: ['Bakery & biscuits'] },
  {
    eq: ['Hot air generator', 'Boiler'],
    p: [
      'Agro processing (rice, spices, tea, seeds)', 'Cashew & nut processing', 'Tobacco curing',
      'Ceramics, tiles & sanitaryware', 'Ready-mix concrete / aggregate & sand drying',
      'Precast concrete / AAC blocks', 'Match, agarbatti & candles',
    ],
  },
  { eq: ['Hot air generator', 'Thermic fluid heater'], p: ['Powder coating & paint shops', 'FRP & composites'] },
  { eq: ['Hot water generator'], p: ['Hot-dip galvanizing', 'Electroplating / anodising', 'Auto components'] },
  {
    eq: [],
    note: 'Direct-fired — LPG conversion, not TEaaS',
    p: [
      'Asphalt / hot mix plants', 'Forging & heat treatment', 'Foundry', 'Steel re-rolling mills',
      'Aluminium & non-ferrous', 'Glass', 'Cement & lime (mini kilns)', 'Wire drawing & annealing',
      'Steel pipe & tube', 'Lead / zinc / battery recycling', 'Refractory & insulation',
      'Enamel, frit & glaze', 'Crematoria', 'Solvent recovery / incineration', 'DG-set / captive power',
    ],
  },
];

export function teaasEquipForPlant(plant: string): string[] {
  const g = TEAAS_PLANT_GROUPS.find(x => x.p.includes(plant));
  const base = g && g.eq.length ? g.eq : ['Boiler', 'Thermic fluid heater', 'Hot water generator', 'Hot air generator'];
  return [...base, 'Others'];
}

export function safeNum(v: unknown): number {
  const x = parseFloat(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(x) ? x : 0;
}

export function scoreBand(sc: number): 'High' | 'Medium' | 'Low' {
  return sc >= 70 ? 'High' : sc >= 45 ? 'Medium' : 'Low';
}

export function cadenceDays(stage: string): number {
  return STAGE_CADENCE[stage] ?? 7;
}

export function fuelFitPoints(fuel: string): number {
  const f = String(fuel || '');
  if (/tyre/i.test(f)) return 15;
  if (/Furnace|FO\b|LSHS/i.test(f)) return 13;
  if (/LDO|Light diesel/i.test(f)) return 12;
  if (/HSD|diesel|SKO|kerosene/i.test(f)) return 10;
  if (/PNG|LPG|gas/i.test(f)) return 0;
  return f ? 5 : 3;
}

const DM_REGEX = /\b(MD|Managing|Director|Owner|Proprietor|Partner|CEO|Chairman|GM|General Manager|Plant Head|President|VP)\b/i;
const MG_REGEX = /Manager|Engineer|Head|Supervisor|Incharge|In-charge|Chef|Officer/i;

export function contactPoints(desig?: string, hasPhoneOrContact?: boolean, hasEmail?: boolean): number {
  const d = desig || '';
  const base = DM_REGEX.test(d) ? 8 : MG_REGEX.test(d) ? 5 : hasPhoneOrContact ? 2 : 0;
  return Math.min(15, base + (hasPhoneOrContact ? 4 : 0) + (hasEmail ? 3 : 0));
}

// ─── Retail Calculator (V12.rcalc) ────────────────────────────────────────────

export interface RetailCalcResult {
  cyl: number;
  dealMo: number;
  dealYr: number;
  mMo: number;
  mYr: number;
  score: number;
  band: 'High' | 'Medium' | 'Low';
  lines: Array<{ our: number; margin: number; mMo: number }>;
}

export function calcRetailLead(lines: RetailCylinderLine[]): RetailCalcResult {
  let cyl = 0;
  let dealMo = 0;
  let mMo = 0;
  const lineOut: Array<{ our: number; margin: number; mMo: number }> = [];

  for (const x of lines || []) {
    const p = RETAIL_PRICE_LIST.rows[x.type] || [0, 0];
    const q = safeNum(x.qty);
    const our = safeNum(x.our) || p[0];
    const margin = p[1] - safeNum(x.od);
    cyl += q;
    dealMo += q * our;
    mMo += q * margin;
    lineOut.push({ our, margin, mMo: q * margin });
  }

  const dealYr = dealMo * 12;
  const mYr = mMo * 12;
  const score =
    mMo <= RETAIL_SCORE_CFG.lo
      ? 0
      : mMo >= RETAIL_SCORE_CFG.hi
      ? 100
      : Math.round(((mMo - RETAIL_SCORE_CFG.lo) / (RETAIL_SCORE_CFG.hi - RETAIL_SCORE_CFG.lo)) * 100);

  return { cyl, dealMo, dealYr, mMo, mYr, score, band: scoreBand(score), lines: lineOut };
}

// ─── SAAS / TEaaS Calculator (V12.tcalc) ──────────────────────────────────────

export function calcEquipKcal(e: TeaasEquipmentLine): number {
  return e.t === 'Boiler' ? safeNum(e.steam) * KCAL_PER_KG_STEAM : safeNum(e.kcal);
}

export interface TeaasCalcResult {
  kcal: number;
  steam: number;
  gcalMo: number;
  steamTMo: number;
  kcalNonSteamMo: number;
  bill: number;
  cost: number;
  saving: number | null;
  parts: Array<[string, number, number]>;
  score: number;
  band: 'High' | 'Medium' | 'Low';
}

export function calcTeaasLead(input: {
  teq: TeaasEquipmentLine[];
  cur?: { fuel: string; qty: number; price: number };
  tariff?: { steam: number; kcal: number };
  desig?: string;
  contact?: string;
  email?: string;
  st?: string;
}): TeaasCalcResult {
  let kcal = 0;
  let steam = 0;
  let gcalMo = 0;
  let steamTMo = 0;
  let kcalNonSteamMo = 0;

  for (const e of input.teq || []) {
    const k = calcEquipKcal(e);
    const hrs = safeNum(e.hrs);
    const d = safeNum(e.dpm);
    kcal += k;
    gcalMo += (k * hrs * d) / 1e6;
    if (e.t === 'Boiler') {
      steam += safeNum(e.steam);
      steamTMo += (safeNum(e.steam) * hrs * d) / 1000;
    } else {
      kcalNonSteamMo += k * hrs * d;
    }
  }

  const tf = input.tariff || { steam: 0, kcal: 0 };
  const bill =
    (safeNum(tf.steam) ? steamTMo * safeNum(tf.steam) : 0) +
    (safeNum(tf.kcal) ? (kcalNonSteamMo / 1000) * safeNum(tf.kcal) : 0);
  const cu = input.cur || { fuel: '', qty: 0, price: 0 };
  const cost = safeNum(cu.qty) * safeNum(cu.price);
  const saving = cost && bill ? cost - bill : null;

  const vol = !kcal ? 0 : kcal >= 3e6 ? 30 : kcal >= 1.5e6 ? 25 : kcal >= 7.5e5 ? 18 : kcal >= 3e5 ? 10 : 4;
  const sav =
    saving == null
      ? 0
      : saving >= 5e5
      ? 20
      : saving >= 3e5
      ? 16
      : saving >= 1.5e5
      ? 12
      : saving >= 5e4
      ? 7
      : saving > 0
      ? 3
      : 0;

  const parts: Array<[string, number, number]> = [
    ['Heat load', vol, 30],
    ['Saving', sav, 20],
    ['Fuel fit', fuelFitPoints(cu.fuel), 15],
    ['Contact', contactPoints(input.desig, !!input.contact, !!input.email), 15],
    ['Stage', STAGE_POINTS[input.st || 'New'] ?? 2, 20],
  ];
  const score = parts.reduce((a, p) => a + p[1], 0);
  return {
    kcal,
    steam,
    gcalMo,
    steamTMo,
    kcalNonSteamMo,
    bill,
    cost,
    saving,
    parts,
    score,
    band: scoreBand(score),
  };
}

// ─── Industrial Quick Estimator & Priority Score Rubric ───────────────────────

const IND_FUEL_MAP: Array<{
  match: RegExp;
  factor: number;
  bench: number;
  adder: number;
  co2: number;
}> = [
  { match: /tyre/i, factor: 0.5, bench: 58, adder: 2, co2: 2.676 },
  { match: /lshs/i, factor: 0.642, bench: 70, adder: 2, co2: 3.0 },
  { match: /furnace|\bfo\b/i, factor: 0.6, bench: 73.3, adder: 2, co2: 3.1 },
  { match: /ldo|light diesel/i, factor: 0.68, bench: 107, adder: 2, co2: 2.676 },
  { match: /hsd|diesel/i, factor: 0.65, bench: 95.65, adder: 0, co2: 2.676 },
  { match: /sko|kerosene/i, factor: 0.65, bench: 80, adder: 0, co2: 2.52 },
  { match: /plastic pyrolysis/i, factor: 0.587, bench: 50, adder: 2, co2: 2.7 },
  { match: /waste lube/i, factor: 0.603, bench: 40, adder: 2, co2: 2.9 },
  { match: /biodiesel/i, factor: 0.62, bench: 90, adder: 0, co2: 0 },
  { match: /naphtha/i, factor: 0.582, bench: 75, adder: 0, co2: 2.3 },
  { match: /spent solvent/i, factor: 0.471, bench: 10, adder: 0, co2: 2.0 },
  { match: /imported coal/i, factor: 0.363, bench: 13, adder: 1, co2: 2.37 },
  { match: /indian coal|coal/i, factor: 0.242, bench: 9, adder: 1, co2: 1.61 },
  { match: /lignite/i, factor: 0.168, bench: 4, adder: 1, co2: 1.27 },
  { match: /pet coke/i, factor: 0.522, bench: 14, adder: 1, co2: 3.27 },
  { match: /met \/ foundry/i, factor: 0.363, bench: 35, adder: 0.5, co2: 2.91 },
  { match: /firewood/i, factor: 0.154, bench: 6, adder: 0.5, co2: 0 },
  { match: /briquette|pellet/i, factor: 0.23, bench: 8, adder: 0.5, co2: 0 },
  { match: /rice husk/i, factor: 0.179, bench: 4, adder: 0.5, co2: 0 },
  { match: /bagasse/i, factor: 0.123, bench: 2.5, adder: 0.5, co2: 0 },
];

export function calcIndustrialEstimate(input: {
  fuel: string;
  dailyUse: number;
  unit?: 'L/day' | 'L/hr' | 'L/month' | string;
  hours?: number;
  customerPrice?: number;
  desig?: string;
  contact?: string;
  email?: string;
  stage?: string;
  lpgRate?: number;
  netoff?: number;
  transport?: number;
  maintPct?: number;
}): {
  kgMo: number;
  savMo: number;
  savPct: number;
  co2YearT: number;
  score: number;
  band: 'High' | 'Medium' | 'Low';
  parts: Array<[string, number, number]>;
} {
  const row = IND_FUEL_MAP.find(r => r.match.test(input.fuel)) || IND_FUEL_MAP[2];
  const hrs = safeNum(input.hours) || 10;
  let dailyL = safeNum(input.dailyUse);
  if (/hr/i.test(input.unit || '')) dailyL = dailyL * hrs;
  else if (/month/i.test(input.unit || '')) dailyL = dailyL / 30;
  const monthlyL = dailyL * 30;
  const kgMo = monthlyL * row.factor;

  const baseRate = safeNum(input.customerPrice) || row.bench;
  const transport = input.transport ?? 2.36;
  const maint = (input.maintPct ?? 1) / 100;
  const delivered = baseRate + transport;
  const currentCost = monthlyL * (delivered * (1 + maint) + row.adder);

  const lpgRate = input.lpgRate ?? 133.63;
  const netoff = input.netoff ?? 12.0;
  const lpgCost = kgMo * (lpgRate - netoff);
  const savMo = Math.round(currentCost - lpgCost);
  const savPct = currentCost > 0 ? +(((currentCost - lpgCost) / currentCost) * 100).toFixed(1) : 0;
  const co2YearT = +((((monthlyL * row.co2 - kgMo * 2.9816453) * 12) / 1000).toFixed(0));

  const vol = !kgMo ? 0 : kgMo >= 75000 ? 30 : kgMo >= 50000 ? 25 : kgMo >= 25000 ? 18 : kgMo >= 10000 ? 10 : 4;
  const sav =
    savMo >= 500000
      ? 20
      : savMo >= 300000
      ? 16
      : savMo >= 150000
      ? 12
      : savMo >= 50000
      ? 7
      : savMo > 0
      ? 3
      : 0;
  const parts: Array<[string, number, number]> = [
    ['Volume', vol, 30],
    ['Customer saving', sav, 20],
    ['Fuel fit', fuelFitPoints(input.fuel), 15],
    ['Contact quality', contactPoints(input.desig, !!input.contact, !!input.email), 15],
    ['Stage', STAGE_POINTS[input.stage || 'New'] ?? 2, 20],
  ];
  const score = parts.reduce((s, p) => s + p[1], 0);
  return { kgMo: Math.round(kgMo), savMo, savPct, co2YearT, score, band: scoreBand(score), parts };
}

// ─── Proposal Builder Engine (PE + PBC) ───────────────────────────────────────

export interface ProposalPriceRow {
  month: string;
  date: string;
  FO: number | null;
  LDO: number | null;
  HSD: number | null;
  LPG: number | null;
}

export interface ProposalEquipmentItem {
  eq: string;
  other?: string;
  qty: number | string;
  cap: number | string;
  unit: string;
  make?: string;
  lpd?: number | string;
}

export interface ProposalBoqRow {
  item: string;
  qty: string;
  amount: number;
  gst: 5 | 18;
}

export interface ProposalInputs {
  customerLogo?: string | null;
  company: string;
  shortName: string;
  address: string;
  attention: string;
  industry: string;
  industryOther?: string;
  plantType?: string;
  mobile: boolean;
  fuel: 'FO' | 'LDO' | 'HSD' | 'TYRE' | '';
  hours: string | number;
  dailyL: string | number;
  monthlyL: string | number;
  customerPrice?: string | number;
  discount: string | number;
  installDays: string | number;
  model: 'teaas' | 'epc';
  payTerms?: string;
  warranty?: string;
  validity?: string;
  cylinders?: string | number;
  vaporisers?: string | number;
  area?: string;
  burnerText?: string;
  ref?: string;
  date: string;
  siteNote?: string;
  items: ProposalEquipmentItem[];
  boq?: ProposalBoqRow[] | null;
}

export const PROPOSAL_DEFAULT_PRICES: ProposalPriceRow[] = proposalSeed.PRICES as ProposalPriceRow[];
export const PROPOSAL_INDUSTRIES = proposalSeed.IND as Record<string, { label: string; eq: string[] }>;
export const PROPOSAL_EQUIPMENT = proposalSeed.EQ as Record<
  string,
  { g: string; label: string; noun: string; unit: string }
>;
export const PROPOSAL_DEFAULT_SETTINGS = proposalSeed.DEFAULT_SETTINGS as {
  months: number;
  customerPriceMonths: number;
  transport: number;
  maintPct: number;
  preheat: Record<'FO' | 'LDO' | 'HSD' | 'TYRE', number>;
  factor: Record<'FO' | 'LDO' | 'HSD' | 'TYRE', number>;
  discount: number;
  installDays: number;
  gwpCH4: number;
  gwpN2O: number;
};

const PROPOSAL_EF: Record<'FO' | 'LDO' | 'HSD' | 'TYRE', { co2: number; title: string; priceKey: 'FO' | 'LDO' | 'HSD'; sulphur: number }> = {
  FO: { co2: 3.12696, title: 'Furnace Oil', priceKey: 'FO', sulphur: 4.5 },
  LDO: { co2: 2.676492, title: 'LDO', priceKey: 'LDO', sulphur: 1.5 },
  HSD: { co2: 2.676492, title: 'HSD', priceKey: 'HSD', sulphur: 0.001 },
  TYRE: { co2: 2.676492, title: 'Tyre Oil', priceKey: 'FO', sulphur: 1.5 },
};

const LPG_EF_CO2 = 2.9816453;

export function suggestProposalKit(inp: ProposalInputs, kgph: number, dailyKg: number): {
  cylinders: number;
  vaporisers: number;
  kgph: number;
} {
  const isAsphalt = inp.industry === 'asphalt';
  if (isAsphalt) return { cylinders: 18, vaporisers: 3, kgph };
  const sc = Math.max(4, Math.ceil((dailyKg * 1.5) / 425 / 2) * 2 || 8);
  const sv = kgph <= 0 ? 1 : Math.ceil(kgph / 250) + 1;
  return { cylinders: sc, vaporisers: sv, kgph };
}

export function defaultProposalBoq(days = 45): ProposalBoqRow[] {
  return (proposalSeed.BOQ as Array<[string, string, number]>).map(([item, qty, amount]) => ({
    item,
    qty: String(qty).replace('{days}', String(days)),
    amount: Number(amount) || 0,
    gst: /sprinkler|quartzoid|brass/i.test(item) ? 5 : 18,
  }));
}

export interface ProposalMonthRow {
  month: string;
  label: string;
  price: number;
  lpg: number;
  saveHr: number;
  saveMonth: number;
}

export interface ProposalComputeResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  epc: boolean;
  cylinders: number;
  vaporisers: number;
  payback: number | null;
  base: { hours: number; days: number; Lph: number; kgph: number; factor: number };
  tableA: {
    rows: ProposalMonthRow[];
    avg: number;
    annual: number;
    n: number;
    start: string;
    end: string;
    negatives: ProposalMonthRow[];
  };
  tableB: { price: number; first: ProposalMonthRow } | null;
  emissions: { co2YearT: number };
  boq: { rows: ProposalBoqRow[]; sub: number; gst18: number; gst5: number; total: number };
  latest: ProposalMonthRow;
}

const SHORT_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function monthShort(m: string): string {
  const [y, mm] = String(m).split('-');
  return `${SHORT_MON[Math.max(0, (Number(mm) || 1) - 1)]}-${String(y).slice(-2)}`;
}

export function computeProposal(
  inp: ProposalInputs,
  prices: ProposalPriceRow[] = PROPOSAL_DEFAULT_PRICES,
): ProposalComputeResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const S = PROPOSAL_DEFAULT_SETTINGS;

  if (!inp.company.trim()) errors.push('Add the company name.');
  if (!inp.fuel || !PROPOSAL_EF[inp.fuel]) errors.push('Choose the current liquid fuel.');
  const hours = safeNum(inp.hours);
  const dailyL = safeNum(inp.dailyL);
  const monthlyL = safeNum(inp.monthlyL);
  if (!(hours >= 1 && hours <= 24)) errors.push('Operating hours must be between 1 and 24.');
  if (!(dailyL > 0)) errors.push('Add daily consumption in litres.');
  if (!(monthlyL > 0)) errors.push('Add monthly consumption in litres.');

  const emptyTableA = { rows: [], avg: 0, annual: 0, n: 0, start: '', end: '', negatives: [] };
  const emptyBoq = { rows: defaultProposalBoq(), sub: 0, gst18: 0, gst5: 0, total: 0 };
  if (errors.length) {
    return {
      ok: false,
      errors,
      warnings,
      epc: inp.model === 'epc',
      cylinders: 18,
      vaporisers: 3,
      payback: null,
      base: { hours: 0, days: 0, Lph: 0, kgph: 0, factor: 0.6 },
      tableA: emptyTableA,
      tableB: null,
      emissions: { co2YearT: 0 },
      boq: emptyBoq,
      latest: { month: '2026-09', label: 'Sep-26', price: 0, lpg: 0, saveHr: 0, saveMonth: 0 },
    };
  }

  const fuelKey = inp.fuel as 'FO' | 'LDO' | 'HSD' | 'TYRE';
  const fMeta = PROPOSAL_EF[fuelKey];
  const factor = S.factor[fuelKey];
  const Lph = dailyL / hours;
  const days = monthlyL / dailyL;
  const kgph = Lph * factor;
  const monthlyKg = monthlyL * factor;
  const discount = safeNum(inp.discount) || S.discount;
  const preheat = S.preheat[fuelKey];
  const maint = S.maintPct / 100;

  const sorted = [...prices].filter(p => p && p.month).sort((a, b) => b.month.localeCompare(a.month));
  const win = sorted.slice(0, S.months);

  const calcRow = (month: string, price: number, lpg: number): ProposalMonthRow => {
    const delivered = price + S.transport;
    const fuelHr = Lph * delivered;
    const totalHr = fuelHr + maint * fuelHr + Lph * preheat;
    const lpgHr = kgph * (lpg - discount);
    const saveHr = totalHr - lpgHr;
    return {
      month,
      label: monthShort(month),
      price,
      lpg,
      saveHr,
      saveMonth: saveHr * hours * days,
    };
  };

  const rowsA: ProposalMonthRow[] = win
    .filter(p => p[fMeta.priceKey] != null && p.LPG != null)
    .map(p => calcRow(p.month, Number(p[fMeta.priceKey]), Number(p.LPG)));

  if (!rowsA.length) {
    return {
      ok: false,
      errors: ['No matching monthly prices available.'],
      warnings,
      epc: inp.model === 'epc',
      cylinders: 18,
      vaporisers: 3,
      payback: null,
      base: { hours, days, Lph, kgph, factor },
      tableA: emptyTableA,
      tableB: null,
      emissions: { co2YearT: 0 },
      boq: emptyBoq,
      latest: { month: '2026-09', label: 'Sep-26', price: 0, lpg: 0, saveHr: 0, saveMonth: 0 },
    };
  }

  const totalA = rowsA.reduce((s, r) => s + r.saveMonth, 0);
  const avg = totalA / rowsA.length;
  const negatives = rowsA.filter(r => r.saveHr < 0);
  const tableA = {
    rows: rowsA,
    avg,
    annual: avg * 12,
    n: rowsA.length,
    start: rowsA[rowsA.length - 1].month,
    end: rowsA[0].month,
    negatives,
  };

  const custPrice = safeNum(inp.customerPrice);
  const tableB =
    custPrice > 0 && win[0]?.LPG != null
      ? { price: custPrice, first: calcRow(win[0].month, custPrice, Number(win[0].LPG)) }
      : null;

  const co2YearT = ((monthlyL * fMeta.co2 - monthlyKg * LPG_EF_CO2) * 12) / 1000;
  const kit = suggestProposalKit(inp, kgph, dailyL * factor);
  const cylinders = safeNum(inp.cylinders) || kit.cylinders;
  const vaporisers = safeNum(inp.vaporisers) || kit.vaporisers;
  const installDays = safeNum(inp.installDays) || S.installDays;
  const boqRows = (inp.boq && inp.boq.length ? inp.boq : defaultProposalBoq(installDays)).map(r => ({
    ...r,
    amount: safeNum(r.amount),
    gst: (Number(r.gst) === 5 ? 5 : 18) as 5 | 18,
  }));
  const sub = boqRows.reduce((s, r) => s + r.amount, 0);
  const gst18 = boqRows.filter(r => r.gst === 18).reduce((s, r) => s + r.amount * 0.18, 0);
  const gst5 = boqRows.filter(r => r.gst === 5).reduce((s, r) => s + r.amount * 0.05, 0);
  const total = sub + gst18 + gst5;

  if (cylinders * 425 > 8000) {
    warnings.push(`${cylinders} cylinders exceeds 8,000 kg PESO licensed storage threshold.`);
  }
  if (vaporisers * 250 < kgph) {
    warnings.push(`LPG draw ${kgph.toFixed(1)} kg/hr exceeds ${vaporisers * 250} kg/hr vaporiser capacity.`);
  }
  if (totalA < 0) warnings.push('LPG is dearer than the selected fuel over the window.');

  const epc = inp.model === 'epc';
  const payback = epc && avg > 0 ? total / avg : null;

  return {
    ok: true,
    errors,
    warnings,
    epc,
    cylinders,
    vaporisers,
    payback,
    base: { hours, days, Lph, kgph, factor },
    tableA,
    tableB,
    emissions: { co2YearT },
    boq: { rows: boqRows, sub, gst18, gst5, total },
    latest: tableB ? tableB.first : rowsA[0],
  };
}
