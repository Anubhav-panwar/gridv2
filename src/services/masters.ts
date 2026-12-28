import { request } from '../lib/api';
import type { ServerPriceBasis } from './priceBases';

export type MasterRecord = {
  id: string;
  name?: string;
  code?: string | null;
  active?: boolean;
  sortOrder?: number;
  version?: number;
  industryId?: string | null;
  plantTypeId?: string;
  equipmentTypeId?: string;
  fuelGroupId?: string | null;
  unitId?: string | null;
  defaultCapacityUnitId?: string | null;
  categoryId?: string | null;
  warehouseId?: string | null;
  departmentId?: string | null;
  otherAllowed?: boolean;
  netCalorificValue?: number | string | null;
  efficiencyPercent?: number | string | null;
  lpgConversionFactor?: number | string | null;
  co2Factor?: number | string | null;
  capacityKg?: number | string | null;
  density?: number | string | null;
  dimension?: string | null;
  baseUnitCode?: string | null;
  conversionMultiplier?: number | string | null;
  followUpDays?: number | string | null;
  defaultFollowUpDays?: number | string | null;
  points?: number | string | null;
  scorePoints?: number | string | null;
  closesLead?: boolean;
  terminalOutcome?: string | null;
  days?: number | string | null;
  text?: string | null;
  symbol?: string | null;
  percent?: number | string | null;
  rank?: number | string | null;
  decimalPlaces?: number | string | null;
  tenureYears?: number | string | null;
  description?: string | null;
  notes?: string | null;
  specificationFields?: {
    group?: string;
    typicalFuel?: string;
    gasSideChange?: string;
    note?: string;
    basis?: string;
    [key: string]: unknown;
  } | null;
  [key: string]: unknown;
};

export type MasterPage = {
  data: MasterRecord[];
  meta: { page: number; pageSize: number; total: number };
};

export type MasterHistoryEntry = {
  id: string;
  actionCode?: string;
  moduleCode?: string;
  actorName?: string;
  createdAt?: string;
  changes?: Record<string, unknown>;
};

export const MASTER_TYPE_CATALOG: ReadonlyArray<{ type: string; label: string; group: string }> = [
  { type: 'lead-types', label: 'Lead types', group: 'Lead & Sales' },
  { type: 'lead-sources', label: 'Lead sources', group: 'Lead & Sales' },
  { type: 'lead-stages', label: 'Lead stages', group: 'Lead & Sales' },
  { type: 'states', label: 'States', group: 'Lead & Sales' },
  { type: 'industries', label: 'Industries', group: 'Lead & Sales' },
  { type: 'plant-types', label: 'Plant types', group: 'Lead & Sales' },
  { type: 'equipment-types', label: 'Equipment types', group: 'Lead & Sales' },
  { type: 'plant-equipment-mappings', label: 'Plant–equipment mappings', group: 'Lead & Sales' },
  { type: 'fuels', label: 'Fuels', group: 'Fuels & Pricing' },
  { type: 'fuel-groups', label: 'Fuel groups', group: 'Fuels & Pricing' },
  { type: 'units', label: 'Units', group: 'Fuels & Pricing' },
  { type: 'cylinder-types', label: 'Cylinder types', group: 'Fuels & Pricing' },
  { type: 'brands', label: 'Brands', group: 'Fuels & Pricing' },
  { type: 'retail-business-types', label: 'Retail business types', group: 'Fuels & Pricing' },
  { type: 'biomass-types', label: 'Biomass types', group: 'Fuels & Pricing' },
  { type: 'loss-reasons', label: 'Loss reasons', group: 'Lead & Sales' },
  { type: 'visit-outcomes', label: 'Visit outcomes', group: 'Lead & Sales' },
  { type: 'next-step-types', label: 'Next step types', group: 'Lead & Sales' },
  { type: 'vendor-types', label: 'Vendor types', group: 'Operations & Inventory' },
  { type: 'vendor-categories', label: 'Vendor categories', group: 'Operations & Inventory' },
  { type: 'payment-terms', label: 'Payment terms', group: 'Finance & Documents' },
  { type: 'document-types', label: 'Document types', group: 'Finance & Documents' },
  { type: 'item-categories', label: 'Item categories', group: 'Operations & Inventory' },
  { type: 'item-subcategories', label: 'Item subcategories', group: 'Operations & Inventory' },
  { type: 'tax-rates', label: 'Tax rates', group: 'Finance & Documents' },
  { type: 'task-types', label: 'Task types', group: 'Operations & Inventory' },
  { type: 'task-statuses', label: 'Task statuses', group: 'Operations & Inventory' },
  { type: 'task-priorities', label: 'Task priorities', group: 'Operations & Inventory' },
  { type: 'departments', label: 'Departments', group: 'HR & People' },
  { type: 'designations', label: 'Designations', group: 'HR & People' },
  { type: 'employment-types', label: 'Employment types', group: 'HR & People' },
  { type: 'leave-types', label: 'Leave types', group: 'HR & People' },
  { type: 'movement-reasons', label: 'Movement reasons', group: 'Operations & Inventory' },
  { type: 'warehouse-locations', label: 'Warehouse locations', group: 'Operations & Inventory' },
  { type: 'currencies', label: 'Currencies', group: 'Finance & Documents' },
  { type: 'warranty-terms', label: 'Warranty terms', group: 'Finance & Documents' },
  { type: 'contract-terms', label: 'Contract terms', group: 'Finance & Documents' },
];

const BOOLEAN_FIELDS = new Set([
  'active', 'otherAllowed', 'closesLead', 'objectiveResultRequired',
  'requiresExpiry', 'mandatory', 'completesTask', 'paid', 'balanceTracked',
]);

const NUMBER_FIELDS = new Set([
  'sortOrder', 'density', 'netCalorificValue', 'efficiencyPercent',
  'lpgConversionFactor', 'co2Factor', 'conversionMultiplier', 'capacityKg',
  'defaultFollowUpDays', 'followUpDays', 'points', 'scorePoints', 'days',
  'percent', 'rank', 'decimalPlaces', 'tenureYears',
]);

const ARRAY_FIELDS = new Set(['allowedNextStageCodes', 'allowedMovementTypes']);
const DATE_FIELDS = new Set(['effectiveFrom', 'effectiveUntil']);

export type MasterFieldDef = {
  name: string;
  required: boolean;
  kind: 'boolean' | 'number' | 'date' | 'array' | 'json' | 'text';
};

export function parseMasterSchema(schemaString = ''): MasterFieldDef[] {
  return String(schemaString || '')
    .split(',')
    .map(part => part.trim())
    .filter(Boolean)
    .map(part => {
      const required = part.endsWith('*');
      const raw = part.replace(/\*$/, '');
      const isArray = raw.endsWith('[]');
      const name = raw.replace(/\[\]$/, '');
      const kind: MasterFieldDef['kind'] = BOOLEAN_FIELDS.has(name)
        ? 'boolean'
        : NUMBER_FIELDS.has(name)
          ? 'number'
          : DATE_FIELDS.has(name)
            ? 'date'
            : isArray || ARRAY_FIELDS.has(name)
              ? 'array'
              : name === 'specificationFields'
                ? 'json'
                : 'text';
      return { name, required, kind };
    });
}

export type FuelDisplayRow = {
  id: string;
  name: string;
  code: string;
  groupName: string;
  groupCode: string;
  note: string;
  unitCode: string;
  ncv: string;
  density: string;
  effPct: string;
  lpgPerUnit: string;
  benchmarkPrice: string;
  adderPerUnit: string;
  co2PerUnit: string;
  basisLabel: string;
  hasEstimate: boolean;
};

function fmtFixedOrDash(val: unknown, digits: number, prefix = ''): string {
  if (val === null || val === undefined || val === '') return '—';
  const n = Number(val);
  if (!Number.isFinite(n)) return String(val);
  return `${prefix}${n.toFixed(digits)}`;
}

export function resolveFuelDisplayRow(
  fuel: MasterRecord,
  fuelGroups: MasterRecord[],
  units: MasterRecord[],
  priceBasis?: ServerPriceBasis | null,
): FuelDisplayRow {
  const group = fuelGroups.find(g => g.id === fuel.fuelGroupId);
  const unit = units.find(u => u.id === fuel.unitId);
  const fp = (priceBasis?.fuelPrices || []).find(
    row => row.fuelId === fuel.id || (row.fuelCode && fuel.code && row.fuelCode.toUpperCase() === fuel.code.toUpperCase()),
  );
  const groupName = String(group?.name || 'Other');
  const groupCode = String(group?.code || groupName).toLowerCase();
  const unitCode = String(unit?.code || unit?.name || '—');
  const ncvNum = fuel.netCalorificValue != null && fuel.netCalorificValue !== '' ? Number(fuel.netCalorificValue) : NaN;
  const lpgNum = fuel.lpgConversionFactor != null && fuel.lpgConversionFactor !== '' ? Number(fuel.lpgConversionFactor) : NaN;
  const co2Val = fuel.co2Factor;
  const co2Str =
    co2Val === null || co2Val === undefined || co2Val === ''
      ? '—'
      : Number.isFinite(Number(co2Val))
        ? Number(co2Val).toFixed(3)
        : String(co2Val);

  const specNote = String(fuel.specificationFields?.note || fuel.description || fuel.notes || '');
  const basisLabel = fp
    ? String(fuel.specificationFields?.basis || priceBasis?.priceMonth || priceBasis?.effectiveFrom || 'price basis')
    : String(fuel.specificationFields?.basis || (priceBasis?.priceMonth ? `${priceBasis.priceMonth} (no fuel rate)` : '—'));

  return {
    id: fuel.id,
    name: String(fuel.name || fuel.code || fuel.id),
    code: String(fuel.code || ''),
    groupName,
    groupCode,
    note: specNote,
    unitCode,
    ncv: Number.isFinite(ncvNum) ? Math.round(ncvNum).toLocaleString('en-IN') : '—',
    density: fmtFixedOrDash(fuel.density, 2),
    effPct: fuel.efficiencyPercent != null && fuel.efficiencyPercent !== '' ? `${Number(fuel.efficiencyPercent)} %` : '—',
    lpgPerUnit: fmtFixedOrDash(fuel.lpgConversionFactor, 3),
    benchmarkPrice: fp ? fmtFixedOrDash(fp.benchmarkPrice, 2, '₹') : '—',
    adderPerUnit: fp ? fmtFixedOrDash(fp.adderPerUnit ?? 0, 2, '₹') : '—',
    co2PerUnit: co2Str,
    basisLabel,
    hasEstimate: Number.isFinite(ncvNum) || Number.isFinite(lpgNum),
  };
}

export const getMasterTypes = (signal?: AbortSignal) =>
  request<{ data: Record<string, string> }>('/masters/types', { signal });

export const getMasterRecords = (
  type: string,
  query: string,
  page: number,
  signal?: AbortSignal,
  pageSize = 50,
) =>
  request<MasterPage>(
    `/masters/${encodeURIComponent(type)}?page=${page}&pageSize=${pageSize}&search=${encodeURIComponent(query)}`,
    { signal },
  );

export async function getMasterRecord(
  type: string,
  id: string,
  signal?: AbortSignal,
): Promise<MasterRecord> {
  const res = await request<{ data: MasterRecord }>(
    `/masters/${encodeURIComponent(type)}/${encodeURIComponent(id)}`,
    { signal },
  );
  return res.data;
}

export async function listAllMasterRecords(
  type: string,
  signal?: AbortSignal,
): Promise<MasterRecord[]> {
  const rows: MasterRecord[] = [];
  let page = 1;
  let total = 0;
  do {
    const res = await getMasterRecords(type, '', page, signal, 200);
    const batch = Array.isArray(res?.data) ? res.data : [];
    rows.push(...batch);
    total = Number(res?.meta?.total ?? rows.length);
    if (!batch.length || rows.length >= total) break;
    page += 1;
  } while (page <= 20);
  return rows.sort((a, b) => Number(a.sortOrder ?? 9999) - Number(b.sortOrder ?? 9999));
}

export async function createMasterRecord(
  type: string,
  body: Record<string, unknown>,
): Promise<MasterRecord> {
  const res = await request<{ data: MasterRecord }>(
    `/masters/${encodeURIComponent(type)}`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );
  return res.data;
}

export async function updateMasterRecord(
  type: string,
  id: string,
  version: number,
  body: Record<string, unknown>,
): Promise<MasterRecord> {
  const res = await request<{ data: MasterRecord }>(
    `/masters/${encodeURIComponent(type)}/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ ...body, version }),
    },
  );
  return res.data;
}

export async function setMasterRecordStatus(
  type: string,
  id: string,
  active: boolean,
  version: number,
): Promise<MasterRecord> {
  const res = await request<{ data: MasterRecord }>(
    `/masters/${encodeURIComponent(type)}/${encodeURIComponent(id)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ active, version }),
    },
  );
  return res.data;
}

export async function reorderMasterRecords(
  type: string,
  orderedIds: string[],
): Promise<MasterRecord[]> {
  const res = await request<{ data: MasterRecord[] }>(
    `/masters/${encodeURIComponent(type)}/order`,
    {
      method: 'PUT',
      body: JSON.stringify({ orderedIds }),
    },
  );
  return Array.isArray(res?.data) ? res.data : [];
}

export async function getMasterRecordUsage(
  type: string,
  id: string,
  signal?: AbortSignal,
): Promise<{ id: string; count: number; references: Array<{ id: string; kind: string; label: string }> }> {
  const res = await request<{
    data: { id: string; count: number; references: Array<{ id: string; kind: string; label: string }> };
  }>(`/masters/${encodeURIComponent(type)}/${encodeURIComponent(id)}/usage`, { signal });
  return res.data;
}

export async function getMasterRecordHistory(
  type: string,
  id: string,
  signal?: AbortSignal,
): Promise<MasterHistoryEntry[]> {
  const res = await request<{ data: { history?: MasterHistoryEntry[] } }>(
    `/masters/${encodeURIComponent(type)}/${encodeURIComponent(id)}/history`,
    { signal },
  );
  return Array.isArray(res?.data?.history) ? res.data.history : [];
}

export async function deleteMasterRecord(type: string, id: string, version: number) {
  return request<{ data: unknown }>(
    `/masters/${encodeURIComponent(type)}/${encodeURIComponent(id)}?version=${encodeURIComponent(String(version))}`,
    { method: 'DELETE' },
  );
}

export async function createPlantEquipmentMapping(input: {
  plantTypeId: string;
  equipmentTypeId: string;
  sortOrder?: number;
}): Promise<MasterRecord> {
  return createMasterRecord('plant-equipment-mappings', {
    plantTypeId: input.plantTypeId,
    equipmentTypeId: input.equipmentTypeId,
    active: true,
    ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
  });
}
