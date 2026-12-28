import { request } from '../lib/api';
import type { ProposalPriceRow } from '../v101/calcs';

export type ServerFuelPriceEntry = {
  fuelId: string;
  fuelCode?: string;
  fuelName?: string;
  benchmarkPrice: number | string;
  adderPerUnit?: number | string | null;
  conversionFactorOverride?: number | string | null;
};

export type ServerCylinderPriceEntry = {
  cylinderTypeId: string;
  cylinderName?: string;
  sellingPrice: number | string;
  marginPerCylinder?: number | string | null;
};

export type ServerPriceBasis = {
  id: string;
  code?: string | null;
  effectiveFrom: string;
  effectiveUntil?: string | null;
  priceMonth: string;
  lpgPricePerKg: number | string;
  internalNetOffPerKg?: number | string | null;
  liquidTransportPerUnit?: number | string | null;
  maintenancePercent?: number | string | null;
  standardBoqFunded?: number | string | null;
  fuelPrices?: ServerFuelPriceEntry[];
  cylinderPrices?: ServerCylinderPriceEntry[];
  reason?: string | null;
  active?: boolean;
  createdBy?: string | null;
  createdAt?: string | null;
  version: number;
};

export type ServerPriorityRuleItem = {
  factorCode: string;
  maximumPoints: number;
  conditionType: string;
  bands?: Array<{ threshold: unknown; comparison: string; points: number }>;
  parameters?: Record<string, unknown>;
};

export type ServerPriorityRule = {
  id: string;
  leadTypeId: string;
  effectiveFrom: string;
  effectiveUntil?: string | null;
  highThreshold: number | string;
  mediumThreshold: number | string;
  rules: ServerPriorityRuleItem[];
  retailMarginZeroPoint?: number | string;
  retailMarginFullPoint?: number | string;
  notes?: string;
  version?: number;
};

export type ServerFollowUpRule = {
  id?: string;
  stageId: string;
  intervalDays: number | string;
  effectiveFrom?: string;
  version?: number;
};

export type ServerProposalRecord = {
  id: string;
  code?: string | null;
  leadId?: string | null;
  companyName: string;
  shortName?: string | null;
  address?: string | null;
  attention?: string | null;
  ownerId?: string | null;
  plantTypeId?: string | null;
  fuelId?: string | null;
  priceBasisId?: string | null;
  customerFuelPrice?: number | string | null;
  dailyConsumption?: number | string | null;
  monthlyConsumption?: number | string | null;
  operatingHoursPerDay?: number | string | null;
  workingDaysPerMonth?: number | string | null;
  tenureYears?: number | string | null;
  model?: string | null;
  status?: string | null;
  version?: number;
  sentAt?: string | null;
  validUntil?: string | null;
  pageCount?: number | null;
  calculation?: {
    lpgKgPerMonth?: number;
    monthlySavings?: number;
    annualSavings?: number;
    [key: string]: unknown;
  } | null;
  createdAt?: string | null;
  updatedAt?: string | null;
};

export type FuelLookup = {
  id: string;
  code?: string | null;
  name?: string;
};

function toNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/** Matches backend `effectivePrice(records, date)`: latest `effectiveFrom` covering `asOfDate`. */
export function selectEffectivePriceBasis(
  records: ServerPriceBasis[],
  asOfDate: string,
): ServerPriceBasis | undefined {
  const target = asOfDate.slice(0, 10);
  return [...records]
    .filter(
      p =>
        p.active !== false &&
        p.effectiveFrom.slice(0, 10) <= target &&
        (!p.effectiveUntil || p.effectiveUntil.slice(0, 10) >= target),
    )
    .sort(
      (a, b) =>
        b.effectiveFrom.localeCompare(a.effectiveFrom) ||
        String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
    )[0];
}

export function sortPriceBasesLatest(records: ServerPriceBasis[]): ServerPriceBasis[] {
  return [...records].sort(
    (a, b) =>
      b.effectiveFrom.localeCompare(a.effectiveFrom) ||
      String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
  );
}

export function extractFuelBenchmarks(
  basis: ServerPriceBasis,
  fuels: FuelLookup[],
): Record<string, number> {
  const codeById = new Map<string, string>();
  for (const f of fuels) {
    if (f.code) codeById.set(f.id, String(f.code).toUpperCase());
  }
  const out: Record<string, number> = {};
  for (const fp of basis.fuelPrices || []) {
    const code = String(fp.fuelCode || codeById.get(fp.fuelId) || '').toUpperCase();
    if (!code) continue;
    const price = toNum(fp.benchmarkPrice, NaN);
    if (Number.isFinite(price)) out[code] = price;
  }
  return out;
}

/** Convert backend price-basis history rows into monthly `ProposalPriceRow` records. */
export function priceBasesToProposalRows(
  records: ServerPriceBasis[],
  fuels: FuelLookup[],
): ProposalPriceRow[] {
  const byMonth = new Map<string, ProposalPriceRow>();
  for (const rec of sortPriceBasesLatest(records)) {
    const ym = rec.effectiveFrom.slice(0, 7);
    if (byMonth.has(ym)) continue;
    const map = extractFuelBenchmarks(rec, fuels);
    byMonth.set(ym, {
      month: ym,
      date: rec.effectiveFrom.slice(0, 10),
      FO: map.FO ?? 0,
      LDO: map.LDO ?? 0,
      HSD: map.HSD ?? 0,
      LPG: toNum(rec.lpgPricePerKg, 0),
    });
  }
  return [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));
}

export async function listPriceBases(
  params: { fromDate?: string; toDate?: string; pageSize?: number } = {},
  signal?: AbortSignal,
): Promise<ServerPriceBasis[]> {
  const qs = new URLSearchParams({ page: '1', pageSize: String(params.pageSize ?? 200) });
  if (params.fromDate) qs.set('fromDate', params.fromDate);
  if (params.toDate) qs.set('toDate', params.toDate);
  const res = await request<{ data: ServerPriceBasis[] }>(`/price-bases?${qs.toString()}`, { signal });
  return Array.isArray(res?.data) ? sortPriceBasesLatest(res.data) : [];
}

export async function getEffectivePriceBasis(
  asOfDate: string,
  signal?: AbortSignal,
): Promise<ServerPriceBasis | null> {
  const res = await request<{ data: ServerPriceBasis | null }>(
    `/price-bases/effective?asOfDate=${encodeURIComponent(asOfDate.slice(0, 10))}`,
    { signal },
  );
  return res?.data ?? null;
}

export async function createPriceBasis(input: {
  effectiveFrom: string;
  effectiveUntil?: string;
  priceMonth: string;
  lpgPricePerKg: number;
  internalNetOffPerKg: number;
  liquidTransportPerUnit?: number;
  maintenancePercent?: number;
  standardBoqFunded?: number;
  fuelPrices?: Array<{ fuelId: string; benchmarkPrice: number; adderPerUnit?: number }>;
  cylinderPrices?: Array<{ cylinderTypeId: string; sellingPrice: number; marginPerCylinder?: number }>;
  reason: string;
}): Promise<ServerPriceBasis> {
  const payload: Record<string, unknown> = {
    effectiveFrom: input.effectiveFrom.slice(0, 10),
    priceMonth: input.priceMonth,
    lpgPricePerKg: String(input.lpgPricePerKg),
    internalNetOffPerKg: String(input.internalNetOffPerKg),
    reason: input.reason.trim(),
  };
  if (input.effectiveUntil) payload.effectiveUntil = input.effectiveUntil.slice(0, 10);
  if (input.liquidTransportPerUnit !== undefined) payload.liquidTransportPerUnit = String(input.liquidTransportPerUnit);
  if (input.maintenancePercent !== undefined) payload.maintenancePercent = String(input.maintenancePercent);
  if (input.standardBoqFunded !== undefined) payload.standardBoqFunded = String(input.standardBoqFunded);
  if (input.fuelPrices?.length) payload.fuelPrices = input.fuelPrices;
  if (input.cylinderPrices?.length) payload.cylinderPrices = input.cylinderPrices;
  const res = await request<{ data: ServerPriceBasis }>('/price-bases', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function updatePriceBasis(
  id: string,
  version: number,
  input: {
    effectiveFrom?: string;
    effectiveUntil?: string;
    priceMonth?: string;
    lpgPricePerKg?: number;
    internalNetOffPerKg?: number;
    liquidTransportPerUnit?: number;
    maintenancePercent?: number;
    standardBoqFunded?: number;
    fuelPrices?: Array<{ fuelId: string; benchmarkPrice: number; adderPerUnit?: number }>;
    cylinderPrices?: Array<{ cylinderTypeId: string; sellingPrice: number; marginPerCylinder?: number }>;
    reason?: string;
  },
): Promise<ServerPriceBasis> {
  const payload: Record<string, unknown> = { version };
  if (input.effectiveFrom) payload.effectiveFrom = input.effectiveFrom.slice(0, 10);
  if (input.effectiveUntil !== undefined) payload.effectiveUntil = input.effectiveUntil ? input.effectiveUntil.slice(0, 10) : null;
  if (input.priceMonth) payload.priceMonth = input.priceMonth;
  if (input.lpgPricePerKg !== undefined) payload.lpgPricePerKg = String(input.lpgPricePerKg);
  if (input.internalNetOffPerKg !== undefined) payload.internalNetOffPerKg = String(input.internalNetOffPerKg);
  if (input.liquidTransportPerUnit !== undefined) payload.liquidTransportPerUnit = String(input.liquidTransportPerUnit);
  if (input.maintenancePercent !== undefined) payload.maintenancePercent = String(input.maintenancePercent);
  if (input.standardBoqFunded !== undefined) payload.standardBoqFunded = String(input.standardBoqFunded);
  if (input.fuelPrices?.length) payload.fuelPrices = input.fuelPrices;
  if (input.cylinderPrices?.length) payload.cylinderPrices = input.cylinderPrices;
  if (input.reason !== undefined) payload.reason = input.reason.trim();
  const res = await request<{ data: ServerPriceBasis }>(
    `/price-bases/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function recalculatePriceBasis(priceBasisId: string, scope = 'open') {
  return request<{ data: Record<string, unknown> }>(
    `/price-bases/${encodeURIComponent(priceBasisId)}/recalculate`,
    {
      method: 'POST',
      body: JSON.stringify({ scope }),
    },
  );
}

export async function listPriorityRules(signal?: AbortSignal): Promise<ServerPriorityRule[]> {
  const res = await request<{ data: ServerPriorityRule[] }>('/priority-rules?page=1&pageSize=100', { signal });
  return Array.isArray(res?.data) ? res.data : [];
}

export async function createPriorityRule(body: {
  leadTypeId: string;
  effectiveFrom: string;
  highThreshold: number | string;
  mediumThreshold: number | string;
  rules?: ServerPriorityRuleItem[];
  retailMarginZeroPoint?: number;
  retailMarginFullPoint?: number;
  notes?: string;
}): Promise<ServerPriorityRule> {
  const payload = {
    ...body,
    highThreshold: String(body.highThreshold),
    mediumThreshold: String(body.mediumThreshold),
    rules: body.rules || [],
  };
  const res = await request<{ data: ServerPriorityRule }>('/priority-rules', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function updatePriorityRule(
  id: string,
  version: number,
  body: Record<string, unknown>,
): Promise<ServerPriorityRule> {
  const sanitized = { ...body };
  if (sanitized.highThreshold !== undefined) sanitized.highThreshold = String(sanitized.highThreshold);
  if (sanitized.mediumThreshold !== undefined) sanitized.mediumThreshold = String(sanitized.mediumThreshold);
  const res = await request<{ data: ServerPriorityRule }>(
    `/priority-rules/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ ...sanitized, version }),
    },
  );
  return res.data;
}

export async function recalculatePriorityRules(input: {
  leadTypeId?: string;
  leadIds?: string[];
  asOfDate?: string;
} = {}) {
  return request<{ data: { results?: Array<{ id: string; ok: boolean; error?: string }> } }>(
    '/priority-rules/recalculate',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

export async function listFollowUpRules(signal?: AbortSignal): Promise<ServerFollowUpRule[]> {
  const res = await request<{ data: ServerFollowUpRule[] }>('/follow-up-rules?page=1&pageSize=100', { signal });
  return Array.isArray(res?.data) ? res.data : [];
}

export async function updateFollowUpRule(
  stageId: string,
  body: { intervalDays: number; effectiveFrom?: string; version?: number },
): Promise<ServerFollowUpRule> {
  const res = await request<{ data: ServerFollowUpRule }>(
    `/follow-up-rules/${encodeURIComponent(stageId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(body),
    },
  );
  return res.data;
}

export async function listProposals(signal?: AbortSignal): Promise<ServerProposalRecord[]> {
  const first = await request<{ data: ServerProposalRecord[]; meta?: { page?: number; pageSize?: number; total?: number } }>(
    '/proposals?page=1&pageSize=200',
    { signal },
  );
  const rows = Array.isArray(first?.data) ? [...first.data] : [];
  const total = first?.meta?.total ?? rows.length;
  const pageSize = first?.meta?.pageSize || 200;
  let page = 2;
  while (rows.length < total && page <= 25) {
    const next = await request<{ data: ServerProposalRecord[] }>(
      `/proposals?page=${page}&pageSize=${pageSize}`,
      { signal },
    );
    if (!Array.isArray(next?.data) || !next.data.length) break;
    rows.push(...next.data);
    page++;
  }
  return rows;
}
