import { ApiError, request } from '../lib/api';
import { formatLakhCrore, formatRupees, inr } from '../lib/format';
import type { Table } from '../v101/documents';
import type { LeadSegment } from '../v101/types';
import { listEmployees } from './tasks';
import { getToday } from './dashboard';
import { getMasterRecord, getMasterRecords } from './masters';
import {
  readCachedLeadOptions,
  readCachedMastersSnapshot,
  writeCachedLeadOptions,
} from './masterSync';
import { hasModuleAccess, type ModulePermission } from '../auth/roles';

export type LeadOption = {
  id: string;
  code?: string | null;
  name?: string;
  active?: boolean;
  sortOrder?: number;
  closesLead?: boolean;
  points?: number;
  followUpDays?: number;
  industryId?: string;
  plantTypeId?: string;
  equipmentTypeId?: string;
  fuelGroupId?: string;
  unitId?: string;
  dimension?: string;
  baseUnitCode?: string;
  conversionMultiplier?: number;
  density?: number;
  lpgConversionFactor?: number;
  co2Factor?: number;
  scorePoints?: number;
  capacityKg?: number;
  [key: string]: unknown;
};

export type LeadOptions = {
  'lead-types': LeadOption[];
  'lead-sources': LeadOption[];
  'lead-stages': LeadOption[];
  'plant-types'?: LeadOption[];
  'equipment-types'?: LeadOption[];
  'plant-equipment-mappings'?: LeadOption[];
  fuels?: LeadOption[];
  units?: LeadOption[];
  brands?: LeadOption[];
  'cylinder-types'?: LeadOption[];
  'retail-business-types'?: LeadOption[];
  'biomass-types'?: LeadOption[];
  [key: string]: LeadOption[] | undefined;
};

export type EquipmentLineInput = {
  equipmentTypeId?: string | null;
  otherName?: string | null;
  capacity?: number | string | null;
  capacityUnitId?: string | null;
  make?: string | null;
  specifications?: Record<string, unknown> | null;
};

export type CylinderLineInput = {
  brandId: string;
  otherBrandName?: string | null;
  cylinderTypeId: string;
  quantityPerMonth: number | string;
  customerPrice?: number | string | null;
  customerDiscount?: number | string | null;
  ourPrice?: number | string | null;
  ourDiscount?: number | string | null;
};

export type ThermalEquipmentLineInput = {
  equipmentTypeId: string;
  otherName?: string | null;
  steamKgPerHour?: number | string | null;
  heatKcalPerHour?: number | string | null;
  hoursPerDay: number | string;
  workingDaysPerMonth: number | string;
  specifications?: Record<string, unknown> | null;
};

export type LeadCalculation = {
  score?: number;
  priorityBand?: string;
  priceBasisId?: string;
  // Industrial
  dailyConsumptionBase?: number;
  monthlyConsumptionBase?: number;
  lpgKgPerMonth?: number;
  monthlySavings?: number | string | null;
  annualSavings?: number | string | null;
  hourlySavings?: number | string | null;
  co2AvoidedKg?: number;
  fuelName?: string;
  fuelUnitCode?: string;
  customerFuelPrice?: number;
  fuelAllInCostPerUnit?: number;
  lpgEquivalentCostPerUnit?: number;
  savingPerUnit?: number;
  savingPercent?: number;
  liquidFuelPerDay?: number;
  liquidFuelPerHour?: number | null;
  lpgKgPerDay?: number;
  lpgKgPerHour?: number | null;
  cylindersPerDay?: number;
  lpgConversionFactor?: number;
  // Retail (margin fields stripped by backend for non-Admin)
  monthlyRevenue?: number | string;
  annualRevenue?: number | string;
  cylinderQuantity?: number | string;
  monthlyMargin?: number | string;
  annualMargin?: number | string;
  // TEaaS
  heatKcalPerHour?: number;
  monthlyBill?: number | string;
  parts?: Record<string, number>;
};

export type ServerLead = {
  id: string;
  code?: string | null;
  companyName: string;
  leadTypeId: string;
  sourceId: string;
  stageId?: string;
  ownerId?: string | null;
  stateId?: string | null;
  city?: string | null;
  address?: string | null;
  industryId?: string | null;
  plantTypeId?: string | null;
  otherPlantType?: string | null;
  contactName?: string | null;
  designation?: string | null;
  phone?: string | null;
  email?: string | null;
  gstin?: string | null;
  pan?: string | null;
  cin?: string | null;
  udyam?: string | null;
  siteLatitude?: number | string | null;
  siteLongitude?: number | string | null;
  siteAddress?: string | null;
  equipment?: EquipmentLineInput[];
  fuelId?: string | null;
  otherFuel?: string | null;
  dailyConsumption?: number | string | null;
  dailyConsumptionMax?: number | string | null;
  dailyUnitId?: string | null;
  monthlyConsumption?: number | string | null;
  monthlyUnitId?: string | null;
  customerFuelPrice?: number | string | null;
  operatingHoursPerDay?: number | string | null;
  workingDaysPerMonth?: number | string | null;
  plantMobilityId?: string | null;
  consumptionNotes?: string | null;
  notes?: string | null;
  retailBusinessTypeId?: string | null;
  cylinderLines?: CylinderLineInput[];
  thermalEquipment?: ThermalEquipmentLineInput[];
  currentFuelQuantity?: number | string | null;
  currentFuelUnitId?: string | null;
  currentFuelPrice?: number | string | null;
  steamTariff?: number | string | null;
  heatTariff?: number | string | null;
  proposedFuelIds?: string[];
  biomassTypeId?: string | null;
  tenureYears?: number | string | null;
  score?: number;
  priorityBand?: string;
  followUpDate?: string | null;
  calculation?: LeadCalculation | null;
  calculationStatus?: string | null;
  calculationError?: string | null;
  version: number;
  createdAt?: string;
  updatedAt?: string;
};

export type LeadPage = {
  data: ServerLead[];
  meta: { page: number; pageSize: number; total: number };
};

export type LeadSummary = {
  total: number;
  open: number;
  highPriority: number;
  followUpsDue: number;
};

export type LeadListQuery = {
  pageSize?: number;
  ownerId?: string;
  stateId?: string;
  stageId?: string;
  sourceId?: string;
  priorityBand?: string;
  dueFrom?: string;
  dueTo?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
};

export type LeadFollowUpRecord = {
  id: string;
  leadId?: string;
  outcomeId?: string;
  nextStepTypeId?: string;
  notes?: string;
  followUpDate?: string;
  createdAt?: string;
  ownerId?: string;
  createdBy?: string;
};

export type LeadContactLogRecord = {
  id: string;
  leadId?: string;
  channel: string;
  outcome?: string;
  notes?: string;
  contactedAt?: string;
  durationSeconds?: number;
  createdAt?: string;
  ownerId?: string;
  createdBy?: string;
};

export type LeadTimelineEvent = {
  id: string;
  eventType?: string;
  action?: string;
  summary?: string;
  message?: string;
  actorName?: string;
  createdBy?: string;
  createdAt?: string;
  metadata?: Record<string, unknown>;
};

export type ServerComment = {
  id: string;
  entityType: string;
  entityId: string;
  text?: string;
  parentCommentId?: string | null;
  mentionedUserIds?: string[];
  attachmentIds?: string[];
  voiceFileId?: string | null;
  internal?: boolean;
  pinned?: boolean;
  ownerId?: string;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
  version: number;
  reactions?: Array<{ id?: string; code: string; createdBy?: string }>;
};

export type ServerReminder = {
  id: string;
  entityType: string;
  entityId: string;
  recipientIds: string[];
  channels: Array<'App' | 'Email' | 'WhatsApp'>;
  message: string;
  scheduleType: 'now' | 'once' | 'daily';
  scheduledAt?: string;
  repeatTime?: string;
  repeatUntil?: string;
  status?: string;
  ownerId?: string;
  createdBy?: string;
  createdAt?: string;
};

export type ServerLeadVisit = {
  id: string;
  leadId: string;
  employeeId?: string;
  ownerId?: string;
  checkInAt?: string;
  checkOutAt?: string | null;
  insideRadius?: boolean;
  distanceMetres?: number;
  outsideRadiusReason?: string;
  outcome?: string;
  outcomeId?: string;
  nextStep?: string;
  nextStepText?: string;
  notes?: string;
  status?: string;
};

export type ServerLeadTask = {
  id: string;
  code?: string;
  title: string;
  status: string;
  priorityId?: string;
  priorityBand?: string;
  dueDate?: string;
  leadId?: string;
  assigneeIds?: string[];
  version: number;
};

export type LeadReferenceLookups = {
  options: LeadOptions;
  states: LeadOption[];
  employees: Array<{ id: string; fullName: string; roleCode?: string }>;
  visitOutcomes: LeadOption[];
  nextStepTypes: LeadOption[];
  taskPriorities: LeadOption[];
  todayDate: string;
};

const LEAD_ALLOWED_KEYS = new Set([
  'companyName',
  'leadTypeId',
  'sourceId',
  'gstin',
  'pan',
  'cin',
  'udyam',
  'industryId',
  'plantTypeId',
  'otherPlantType',
  'city',
  'stateId',
  'address',
  'contactName',
  'designation',
  'phone',
  'email',
  'ownerId',
  'siteLatitude',
  'siteLongitude',
  'siteAddress',
  'equipment',
  'fuelId',
  'otherFuel',
  'dailyConsumption',
  'dailyConsumptionMax',
  'dailyUnitId',
  'monthlyConsumption',
  'monthlyUnitId',
  'customerFuelPrice',
  'operatingHoursPerDay',
  'workingDaysPerMonth',
  'plantMobilityId',
  'consumptionNotes',
  'notes',
  'retailBusinessTypeId',
  'cylinderLines',
  'thermalEquipment',
  'currentFuelQuantity',
  'currentFuelUnitId',
  'currentFuelPrice',
  'steamTariff',
  'heatTariff',
  'proposedFuelIds',
  'biomassTypeId',
  'tenureYears',
]);

const EQUIPMENT_ALLOWED_KEYS = new Set([
  'equipmentTypeId',
  'otherName',
  'capacity',
  'capacityUnitId',
  'make',
  'specifications',
]);

const CYLINDER_ALLOWED_KEYS = new Set([
  'brandId',
  'otherBrandName',
  'cylinderTypeId',
  'quantityPerMonth',
  'customerPrice',
  'customerDiscount',
  'ourPrice',
  'ourDiscount',
]);

const THERMAL_ALLOWED_KEYS = new Set([
  'equipmentTypeId',
  'otherName',
  'steamKgPerHour',
  'heatKcalPerHour',
  'hoursPerDay',
  'workingDaysPerMonth',
  'specifications',
]);

function pickAllowed(
  source: Record<string, unknown>,
  allowed: Set<string>,
  preserveNulls: boolean,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, raw] of Object.entries(source)) {
    if (!allowed.has(k)) continue;
    if (raw === undefined) continue;
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed) {
        if (preserveNulls) out[k] = null;
        continue;
      }
      out[k] = k === 'gstin' || k === 'pan' ? trimmed.toUpperCase() : trimmed;
      continue;
    }
    if (raw === null) {
      if (preserveNulls) out[k] = null;
      continue;
    }
    out[k] = raw;
  }
  return out;
}

export function sanitizeLeadPayload(
  input: Record<string, unknown>,
  options: { isPatch?: boolean; allowAsOfDate?: boolean } = {},
): Record<string, unknown> {
  const { isPatch = false, allowAsOfDate = false } = options;
  const out = pickAllowed(input, LEAD_ALLOWED_KEYS, isPatch);

  if (isPatch && input.version !== undefined) {
    out.version = input.version;
  }
  if (allowAsOfDate && typeof input.asOfDate === 'string' && input.asOfDate.trim()) {
    out.asOfDate = input.asOfDate.trim();
  }

  if (Array.isArray(input.equipment)) {
    const cleaned = input.equipment
      .map(item => pickAllowed((item || {}) as Record<string, unknown>, EQUIPMENT_ALLOWED_KEYS, false))
      .filter(item => Boolean(item.equipmentTypeId || item.otherName));
    if (cleaned.length || isPatch) out.equipment = cleaned;
    else delete out.equipment;
  }

  if (Array.isArray(input.cylinderLines)) {
    const cleaned = input.cylinderLines
      .map(item => pickAllowed((item || {}) as Record<string, unknown>, CYLINDER_ALLOWED_KEYS, false))
      .filter(item => Boolean(item.brandId && item.cylinderTypeId && item.quantityPerMonth !== undefined));
    if (cleaned.length || isPatch) out.cylinderLines = cleaned;
    else delete out.cylinderLines;
  }

  if (Array.isArray(input.thermalEquipment)) {
    const cleaned = input.thermalEquipment
      .map(item => pickAllowed((item || {}) as Record<string, unknown>, THERMAL_ALLOWED_KEYS, false))
      .filter(item => Boolean(item.equipmentTypeId));
    if (cleaned.length || isPatch) out.thermalEquipment = cleaned;
    else delete out.thermalEquipment;
  }

  if (Array.isArray(input.proposedFuelIds)) {
    const ids = input.proposedFuelIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
    if (ids.length || isPatch) out.proposedFuelIds = ids;
    else delete out.proposedFuelIds;
  }

  return out;
}

export function buildLeadsQueryString(
  leadTypeId: string,
  search: string,
  page: number,
  filters: LeadListQuery = {},
): string {
  const params = new URLSearchParams();
  if (leadTypeId) params.set('leadTypeId', leadTypeId);
  if (search) params.set('search', search);
  params.set('page', String(page));
  params.set('pageSize', String(filters.pageSize ?? 25));
  params.set('sortBy', filters.sortBy || 'companyName');
  params.set('sortOrder', filters.sortOrder || 'asc');
  if (filters.ownerId) params.set('ownerId', filters.ownerId);
  if (filters.stateId) params.set('stateId', filters.stateId);
  if (filters.stageId) params.set('stageId', filters.stageId);
  if (filters.sourceId) params.set('sourceId', filters.sourceId);
  if (filters.priorityBand) params.set('priorityBand', filters.priorityBand);
  if (filters.dueFrom) params.set('dueFrom', filters.dueFrom);
  if (filters.dueTo) params.set('dueTo', filters.dueTo);
  return params.toString();
}

export async function getLeadOptions(signal?: AbortSignal): Promise<{ data: LeadOptions }> {
  try {
    const res = await request<{ data: LeadOptions }>('/leads/form-options', { signal });
    if (res?.data) {
      void writeCachedLeadOptions(res.data);
    }
    return res;
  } catch (err) {
    const isNetwork =
      !(err instanceof ApiError) ||
      err.status === 0 ||
      /network|offline|timed out|failed to fetch/i.test(err.message);
    if (isNetwork) {
      const cached = await readCachedLeadOptions<LeadOptions>();
      if (cached) return { data: cached };
    }
    throw err;
  }
}

export const listLeads = (
  leadTypeId: string,
  search: string,
  page: number,
  signal?: AbortSignal,
  filters: LeadListQuery = {},
) =>
  request<LeadPage>(
    `/leads?${buildLeadsQueryString(leadTypeId, search, page, filters)}`,
    { signal },
  );

export async function listAllSegmentLeads(
  leadTypeId: string,
  signal?: AbortSignal,
  maxPages = 5,
): Promise<{ data: ServerLead[]; total: number }> {
  const first = await listLeads(leadTypeId, '', 1, signal, {
    pageSize: 200,
    sortBy: 'companyName',
    sortOrder: 'asc',
  });
  const rows = [...first.data];
  const total = first.meta?.total ?? rows.length;
  const pageSize = first.meta?.pageSize || 200;
  let page = 2;
  while (rows.length < total && page <= maxPages) {
    const next = await listLeads(leadTypeId, '', page, signal, {
      pageSize,
      sortBy: 'companyName',
      sortOrder: 'asc',
    });
    if (!next.data.length) break;
    rows.push(...next.data);
    page++;
  }
  return { data: rows, total };
}

export const getLeadSummary = (
  leadTypeId: string,
  search: string,
  signal?: AbortSignal,
  filters: Omit<LeadListQuery, 'pageSize' | 'sortBy' | 'sortOrder'> & { openOnly?: boolean } = {},
) => {
  const params = new URLSearchParams();
  if (leadTypeId) params.set('leadTypeId', leadTypeId);
  if (search) params.set('search', search);
  if (filters.ownerId) params.set('ownerId', filters.ownerId);
  if (filters.stateId) params.set('stateId', filters.stateId);
  if (filters.stageId) params.set('stageId', filters.stageId);
  if (filters.sourceId) params.set('sourceId', filters.sourceId);
  if (filters.priorityBand) params.set('priorityBand', filters.priorityBand);
  if (filters.openOnly !== undefined) params.set('openOnly', String(filters.openOnly));
  return request<{ data: LeadSummary }>(`/leads/summary?${params.toString()}`, { signal });
};

export const getLead = (id: string, signal?: AbortSignal) =>
  request<{ data: ServerLead }>(`/leads/${encodeURIComponent(id)}`, { signal });

export const checkDuplicateLead = (companyName: string, excludeLeadId?: string, signal?: AbortSignal) => {
  const params = new URLSearchParams({ companyName: companyName.trim() });
  if (excludeLeadId) params.set('excludeLeadId', excludeLeadId);
  return request<{ data: { duplicate: boolean; lead: { id: string; companyName: string; code?: string } | null } }>(
    `/leads/check-duplicate?${params.toString()}`,
    { signal },
  );
};

export const createLead = (payload: Record<string, unknown>) =>
  request<{ data: ServerLead }>('/leads', {
    method: 'POST',
    body: JSON.stringify(sanitizeLeadPayload(payload, { isPatch: false })),
  });

export const updateLead = (id: string, payload: Record<string, unknown>) =>
  request<{ data: ServerLead }>(`/leads/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(sanitizeLeadPayload(payload, { isPatch: true })),
  });

export const deleteLead = (id: string, version: number) =>
  request<{ data: { id: string } }>(
    `/leads/${encodeURIComponent(id)}?version=${encodeURIComponent(String(version))}`,
    { method: 'DELETE' },
  );

export const updateLeadStage = (id: string, stageId: string, version: number, reason?: string) =>
  request<{ data: ServerLead }>(`/leads/${encodeURIComponent(id)}/stage`, {
    method: 'PATCH',
    body: JSON.stringify(reason ? { stageId, reason, version } : { stageId, version }),
  });

export const updateLeadOwner = (id: string, ownerId: string | null, version: number) =>
  request<{ data: ServerLead }>(`/leads/${encodeURIComponent(id)}/owner`, {
    method: 'PATCH',
    body: JSON.stringify({ ownerId, version }),
  });

export const updateLeadFollowUp = (
  id: string,
  body: { followUpDate: string; version: number; nextStepTypeId?: string; notes?: string },
) =>
  request<{ data: ServerLead }>(`/leads/${encodeURIComponent(id)}/follow-up`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });

export const previewLeadEstimate = (
  payload: Record<string, unknown>,
  asOfDate?: string,
  signal?: AbortSignal,
) =>
  request<{ data: LeadCalculation }>('/leads/estimate-preview', {
    method: 'POST',
    signal,
    body: JSON.stringify(
      sanitizeLeadPayload(asOfDate ? { ...payload, asOfDate } : payload, {
        isPatch: false,
        allowAsOfDate: true,
      }),
    ),
  });

export const getLeadEstimate = (id: string, asOfDate?: string, signal?: AbortSignal) => {
  const qs = asOfDate ? `?asOfDate=${encodeURIComponent(asOfDate)}` : '';
  return request<{ data: LeadCalculation }>(`/leads/${encodeURIComponent(id)}/estimate${qs}`, {
    signal,
  });
};

export const getLeadScore = (id: string, asOfDate?: string, signal?: AbortSignal) => {
  const qs = asOfDate ? `?asOfDate=${encodeURIComponent(asOfDate)}` : '';
  return request<{ data: LeadCalculation }>(`/leads/${encodeURIComponent(id)}/score${qs}`, {
    signal,
  });
};

export const listLeadFollowUps = (id: string, page = 1, signal?: AbortSignal) =>
  request<{ data: LeadFollowUpRecord[]; meta?: { total: number } }>(
    `/leads/${encodeURIComponent(id)}/follow-ups?page=${page}&pageSize=50`,
    { signal },
  );

export const createLeadFollowUp = (
  id: string,
  body: { outcomeId: string; nextStepTypeId?: string; notes?: string; followUpDate?: string },
) =>
  request<{ data: LeadFollowUpRecord }>(`/leads/${encodeURIComponent(id)}/follow-ups`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

export const listLeadContactLogs = (id: string, page = 1, signal?: AbortSignal) =>
  request<{ data: LeadContactLogRecord[]; meta?: { total: number } }>(
    `/leads/${encodeURIComponent(id)}/contact-logs?page=${page}&pageSize=50`,
    { signal },
  );

export const createLeadContactLog = (
  id: string,
  body: { channel: string; outcome?: string; notes?: string; contactedAt?: string; durationSeconds?: number },
) =>
  request<{ data: LeadContactLogRecord }>(`/leads/${encodeURIComponent(id)}/contact-logs`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

export const listLeadTasks = (id: string, page = 1, signal?: AbortSignal) =>
  request<{ data: ServerLeadTask[]; meta?: { total: number } }>(
    `/leads/${encodeURIComponent(id)}/tasks?page=${page}&pageSize=50`,
    { signal },
  );

export const getLeadTimeline = (id: string, page = 1, signal?: AbortSignal) =>
  request<{ data: LeadTimelineEvent[]; meta?: { total: number } }>(
    `/leads/${encodeURIComponent(id)}/timeline?page=${page}&pageSize=50`,
    { signal },
  );

export const updateLeadSiteLocation = (
  id: string,
  body: { latitude: number; longitude: number; address?: string; accuracyMetres?: number; version: number },
) =>
  request<{ data: ServerLead }>(`/leads/${encodeURIComponent(id)}/site-location`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });

export const listLeadComments = (id: string, signal?: AbortSignal) =>
  request<{ data: ServerComment[]; meta?: { total: number } }>(
    `/comments?entityType=leads&entityId=${encodeURIComponent(id)}&page=1&pageSize=100`,
    { signal },
  );

export const createLeadComment = (
  id: string,
  body: { text: string; parentCommentId?: string; internal?: boolean; mentionedUserIds?: string[] },
) =>
  request<{ data: ServerComment }>('/comments', {
    method: 'POST',
    body: JSON.stringify({ entityType: 'leads', entityId: id, ...body }),
  });

export const addCommentReaction = (commentId: string, reactionCode: string) =>
  request<{ data: unknown }>(`/comments/${encodeURIComponent(commentId)}/reactions`, {
    method: 'POST',
    body: JSON.stringify({ reactionCode }),
  });

export const removeCommentReaction = (commentId: string, reactionCode: string) =>
  request<{ data: unknown }>(
    `/comments/${encodeURIComponent(commentId)}/reactions/${encodeURIComponent(reactionCode)}`,
    { method: 'DELETE' },
  );

export const listLeadReminders = (id: string, signal?: AbortSignal) =>
  request<{ data: ServerReminder[]; meta?: { total: number } }>(
    `/reminders?entityType=leads&entityId=${encodeURIComponent(id)}&page=1&pageSize=50`,
    { signal },
  );

export const createLeadReminder = (
  id: string,
  body: {
    recipientIds: string[];
    channels: Array<'App' | 'Email' | 'WhatsApp'>;
    message: string;
    scheduleType: 'now' | 'once' | 'daily';
    scheduledAt?: string;
    repeatTime?: string;
    repeatUntil?: string;
  },
) =>
  request<{ data: ServerReminder }>('/reminders', {
    method: 'POST',
    body: JSON.stringify({ entityType: 'leads', entityId: id, ...body }),
  });

export const listLeadVisits = (id: string, signal?: AbortSignal) =>
  request<{ data: ServerLeadVisit[]; meta?: { total: number } }>(
    `/visits?leadId=${encodeURIComponent(id)}&page=1&pageSize=50`,
    { signal },
  );

async function safeMasterList(type: string, allowed: boolean, signal?: AbortSignal): Promise<LeadOption[]> {
  if (!allowed) return [];
  try {
    const res = await request<{ data: LeadOption[] }>(
      `/masters/${encodeURIComponent(type)}?page=1&pageSize=200`,
      { signal },
    );
    return (res.data || []).filter(item => item.active !== false);
  } catch (err) {
    if (err instanceof ApiError && err.status === 403) return [];
    // Fall back gracefully using getMasterRecords helper if query expects page=1
    try {
      const alt = await getMasterRecords(type, '', 1, signal);
      return (alt.data || []) as LeadOption[];
    } catch {
      return [];
    }
  }
}

export async function getLeadReferenceLookups(
  permissions: ModulePermission[],
  roleKey: string,
  signal?: AbortSignal,
): Promise<LeadReferenceLookups> {
  const canReadMasters = hasModuleAccess(permissions, roleKey, 'masters');
  const canReadEmployees = hasModuleAccess(permissions, roleKey, 'employees');
  const canReadToday = hasModuleAccess(permissions, roleKey, 'today');

  const [optionsRes, states, visitOutcomes, nextStepTypes, taskPriorities, empRes, todayRes] = await Promise.all([
    getLeadOptions(signal),
    safeMasterList('states', canReadMasters, signal),
    safeMasterList('visit-outcomes', canReadMasters, signal),
    safeMasterList('next-step-types', canReadMasters, signal),
    safeMasterList('task-priorities', canReadMasters, signal),
    canReadEmployees
      ? listEmployees(signal).catch(() => ({ data: [] as Array<{ id: string; fullName: string }>, meta: { total: 0 } }))
      : Promise.resolve({ data: [] as Array<{ id: string; fullName: string }>, meta: { total: 0 } }),
    canReadToday
      ? getToday(signal).catch(() => null)
      : Promise.resolve(null),
  ]);

  const employees =
    empRes.data && empRes.data.length > 0
      ? empRes.data
      : todayRes?.data?.employees || [];

  const mergedPriorities =
    taskPriorities.length > 0
      ? taskPriorities
      : ((todayRes?.data?.priorities || []) as LeadOption[]);

  const cachedSnap = await readCachedMastersSnapshot();
  const effectiveStates = states.length > 0 ? states : ((cachedSnap?.states || []) as LeadOption[]);

  return {
    options: optionsRes.data,
    states: effectiveStates,
    employees,
    visitOutcomes,
    nextStepTypes,
    taskPriorities: mergedPriorities,
    todayDate: todayRes?.data?.date || new Date().toISOString().slice(0, 10),
  };
}

/** Resolves any deactivated plant types, fuels, or equipment already saved on an existing lead so it keeps its recorded values. */
export async function resolveArchivedLeadMasterOptions(
  lead: ServerLead | undefined,
  options: LeadOptions | undefined,
  signal?: AbortSignal,
): Promise<{
  extraPlants: LeadOption[];
  extraEquipment: LeadOption[];
  extraFuels: LeadOption[];
}> {
  if (!lead || !options) return { extraPlants: [], extraEquipment: [], extraFuels: [] };
  const cached = await readCachedMastersSnapshot();
  const extraPlants: LeadOption[] = [];
  const extraEquipment: LeadOption[] = [];
  const extraFuels: LeadOption[] = [];

  if (lead.plantTypeId && !(options['plant-types'] || []).some(p => p.id === lead.plantTypeId)) {
    const fromCache = cached?.plantTypes.find(p => p.id === lead.plantTypeId);
    const fetched = fromCache || (await getMasterRecord('plant-types', lead.plantTypeId, signal).catch(() => null));
    if (fetched) extraPlants.push(fetched as LeadOption);
  }

  if (lead.fuelId && !(options.fuels || []).some(f => f.id === lead.fuelId)) {
    const fromCache = cached?.fuels.find(f => f.id === lead.fuelId);
    const fetched = fromCache || (await getMasterRecord('fuels', lead.fuelId, signal).catch(() => null));
    if (fetched) extraFuels.push(fetched as LeadOption);
  }

  const savedEqIds = [
    ...(lead.equipment || []).map(e => e.equipmentTypeId),
    ...(lead.thermalEquipment || []).map(e => e.equipmentTypeId),
  ].filter((id): id is string => !!id);
  const activeEqSet = new Set((options['equipment-types'] || []).map(e => e.id));
  const missingEqIds = [...new Set(savedEqIds)].filter(id => !activeEqSet.has(id));
  if (missingEqIds.length) {
    const resolved = await Promise.all(
      missingEqIds.map(async id => {
        const fromCache = cached?.equipmentTypes.find(e => e.id === id);
        return fromCache || (await getMasterRecord('equipment-types', id, signal).catch(() => null));
      }),
    );
    for (const r of resolved) {
      if (r) extraEquipment.push(r as LeadOption);
    }
  }

  return { extraPlants, extraEquipment, extraFuels };
}

// ─── Option Resolution & Segment Classification ───────────────────────────────

export function optionMatchesSegment(opt: LeadOption, seg: LeadSegment): boolean {
  const code = String(opt.code || '').toLowerCase().trim();
  const name = String(opt.name || '').toLowerCase().trim();
  if (seg === 'ind') return code === 'ind' || code === 'industrial' || /\bindustrial\b/.test(name);
  if (seg === 'retail') return code === 'retail' || code.includes('retail') || /\bretail\b/.test(name);
  return code === 'teaas' || code === 'saas' || /teaas|saas/.test(name);
}

export function resolveLeadTypeId(options: LeadOptions | undefined, seg: LeadSegment): string | undefined {
  return options?.['lead-types']?.find(opt => optionMatchesSegment(opt, seg))?.id;
}

export function segmentForLeadTypeId(options: LeadOptions | undefined, leadTypeId?: string): LeadSegment {
  if (!options || !leadTypeId) return 'ind';
  const found = options['lead-types']?.find(opt => opt.id === leadTypeId);
  if (!found) return 'ind';
  if (optionMatchesSegment(found, 'retail')) return 'retail';
  if (optionMatchesSegment(found, 'teaas')) return 'teaas';
  return 'ind';
}

export function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.replace(/,/g, '').trim());
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function formatShortDay(iso?: string | null): string {
  if (!iso) return '—';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${m[3]}-${months[Number(m[2]) - 1] || m[2]}`;
}

export function cadenceDaysForStage(options: LeadOptions | undefined, stageId?: string): number {
  const stage = options?.['lead-stages']?.find(s => s.id === stageId);
  if (stage?.followUpDays != null && Number.isFinite(Number(stage.followUpDays))) {
    return Number(stage.followUpDays);
  }
  const name = String(stage?.name || stage?.code || 'New');
  const defaults: Record<string, number> = {
    New: 2,
    Contacted: 3,
    Qualified: 7,
    'Site Survey': 7,
    'Proposal Sent': 3,
    Negotiation: 2,
    'On Hold': 30,
  };
  return defaults[name] ?? 7;
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

// ─── KPI & Summary Computations (Strictly Admin-Gated for Margins) ──────────

export type SegmentKpiTile = {
  val: string;
  label: string;
  sub: string;
  accent?: 'green' | 'red';
};

export function isClosedStage(options: LeadOptions | undefined, stageId?: string): { closed: boolean; won: boolean } {
  const st = options?.['lead-stages']?.find(s => s.id === stageId);
  const name = String(st?.name || st?.code || '').toLowerCase();
  const won = name === 'won' || String(st?.code || '').toLowerCase() === 'won';
  const closed = Boolean(st?.closesLead) || won || name === 'lost';
  return { closed, won };
}

export function computeSegmentKpis(
  leads: ServerLead[],
  options: LeadOptions | undefined,
  seg: LeadSegment,
  todayDate: string,
  isAdmin: boolean,
): SegmentKpiTile[] {
  const openList = leads.filter(l => !isClosedStage(options, l.stageId).closed);
  const wonList = leads.filter(l => isClosedStage(options, l.stageId).won);

  const highCount = openList.filter(l => (l.priorityBand || l.calculation?.priorityBand) === 'High').length;
  const medCount = openList.filter(l => (l.priorityBand || l.calculation?.priorityBand) === 'Medium').length;
  const lowCount = openList.filter(l => (l.priorityBand || l.calculation?.priorityBand) === 'Low').length;

  const fuOver = openList.filter(l => !!l.followUpDate && l.followUpDate < todayDate).length;
  const fuToday = openList.filter(l => l.followUpDate === todayDate).length;
  const fuDue = fuOver + fuToday;

  const baseTiles: SegmentKpiTile[] = [
    {
      val: String(openList.length),
      label: 'Open leads',
      sub: `${leads.length} total · ${wonList.length} won`,
    },
    {
      val: String(highCount),
      label: 'High priority',
      sub: `score ≥ 70 · ${medCount} medium · ${lowCount} low`,
      accent: 'green',
    },
    {
      val: String(fuDue),
      label: 'Follow-ups due',
      sub: `${fuOver} overdue · ${fuToday} today`,
      accent: 'red',
    },
  ];

  if (seg === 'ind') {
    const openKg = openList.reduce((sum, l) => sum + toNumber(l.calculation?.lpgKgPerMonth, 0), 0);
    const openSav = openList.reduce((sum, l) => sum + toNumber(l.calculation?.monthlySavings, 0), 0);
    const wonKg = wonList.reduce((sum, l) => sum + toNumber(l.calculation?.lpgKgPerMonth, 0), 0);
    const openTon = Math.round(openKg / 1000);
    const wonTon = Math.round(wonKg / 1000);
    const cylDay = Math.round(openKg / (30 * 425));
    return [
      ...baseTiles,
      {
        val: `${inr(openTon)} t`,
        label: 'Pipeline · LPG / month',
        sub: `≈ ${inr(cylDay)} × 425 kg cylinders a day`,
      },
      {
        val: formatLakhCrore(openSav),
        label: 'Customer savings / month',
        sub: `${openList.length} open leads`,
        accent: 'green',
      },
      {
        val: `${inr(wonTon)} t`,
        label: 'Won · LPG / month',
        sub: `${wonList.length} plants supplied`,
      },
    ];
  }

  if (seg === 'retail') {
    const openRevYr = openList.reduce((sum, l) => sum + toNumber(l.calculation?.annualRevenue, 0), 0);
    const openRevMo = openList.reduce((sum, l) => sum + toNumber(l.calculation?.monthlyRevenue, 0), 0);
    const wonCyl = wonList.reduce((sum, l) => sum + toNumber(l.calculation?.cylinderQuantity, 0), 0);
    const openCyl = openList.reduce((sum, l) => sum + toNumber(l.calculation?.cylinderQuantity, 0), 0);
    const openMarginMo = isAdmin
      ? openList.reduce((sum, l) => sum + toNumber(l.calculation?.monthlyMargin, 0), 0)
      : 0;
    const wonMarginMo = isAdmin
      ? wonList.reduce((sum, l) => sum + toNumber(l.calculation?.monthlyMargin, 0), 0)
      : 0;
    const wonRevYr = wonList.reduce((sum, l) => sum + toNumber(l.calculation?.annualRevenue, 0), 0);

    return [
      ...baseTiles,
      {
        val: formatLakhCrore(openRevYr),
        label: 'Annual deal value',
        sub: `${inr(openCyl)} cylinders/mo`,
      },
      isAdmin
        ? {
            val: formatLakhCrore(openMarginMo),
            label: 'Pipeline margin (Admin)',
            sub: `Supplying ${formatLakhCrore(wonMarginMo)}/mo`,
            accent: 'green',
          }
        : {
            val: formatLakhCrore(openRevMo),
            label: 'Monthly supply',
            sub: `${inr(openCyl)} cyl/mo`,
            accent: 'green',
          },
      {
        val: String(wonList.length),
        label: 'Supplying outlets',
        sub: `${inr(wonCyl)} cyl/mo · ${formatLakhCrore(wonRevYr)}/yr`,
      },
    ];
  }

  // TEaaS
  const openKcal = openList.reduce((sum, l) => sum + toNumber(l.calculation?.heatKcalPerHour, 0), 0);
  const openSav = openList.reduce((sum, l) => sum + Math.max(0, toNumber(l.calculation?.monthlySavings, 0)), 0);
  return [
    ...baseTiles,
    {
      val: `${(openKcal / 1e6).toFixed(2)} Gcal/hr`,
      label: 'Heat demand',
      sub: `${openList.length} active plants`,
    },
    {
      val: formatLakhCrore(openSav),
      label: 'TEaaS savings / mo',
      sub: 'Across open proposals',
      accent: 'green',
    },
    {
      val: String(wonList.length),
      label: 'Contracted',
      sub: 'On BOO / SAAS model',
    },
  ];
}

// ─── Score Breakdown & Estimate Formatting ────────────────────────────────────

const PART_LABELS: Array<[string, string, number]> = [
  ['volume', 'LPG / month', 30],
  ['heatLoad', 'Heat load', 30],
  ['savings', 'Est. saving', 20],
  ['fuelFit', 'Fuel fit', 15],
  ['contact', 'Contact', 15],
  ['stage', 'Stage', 20],
];

export function scoreBreakdownRows(
  calc: LeadCalculation | undefined | null,
): Array<[string, number, number]> {
  const parts = calc?.parts;
  if (!parts) return [];
  const rows: Array<[string, number, number]> = [];
  for (const [key, label, max] of PART_LABELS) {
    if (key in parts) {
      rows.push([label, Math.round(toNumber(parts[key], 0)), max]);
    }
  }
  for (const [key, val] of Object.entries(parts)) {
    if (!PART_LABELS.some(([k]) => k === key)) {
      rows.push([key, Math.round(toNumber(val, 0)), 30]);
    }
  }
  return rows;
}

export function formatEquipSummary(lead: ServerLead, options?: LeadOptions): string {
  const eqTypes = options?.['equipment-types'] || [];
  if (lead.thermalEquipment?.length) {
    return lead.thermalEquipment
      .map(line => {
        const name = line.otherName || eqTypes.find(e => e.id === line.equipmentTypeId)?.name || 'Equipment';
        const cap = toNumber(line.steamKgPerHour, 0) > 0
          ? `${inr(toNumber(line.steamKgPerHour))} kg/hr`
          : toNumber(line.heatKcalPerHour, 0) > 0
          ? `${inr(toNumber(line.heatKcalPerHour))} kcal/hr`
          : '';
        return cap ? `${name} · ${cap}` : name;
      })
      .join(', ');
  }
  if (lead.cylinderLines?.length) {
    const brands = options?.brands || [];
    const cyls = options?.['cylinder-types'] || [];
    return lead.cylinderLines
      .map(line => {
        const b = line.otherBrandName || brands.find(x => x.id === line.brandId)?.name || 'Brand';
        const c = cyls.find(x => x.id === line.cylinderTypeId)?.name || 'Cylinder';
        return `${inr(toNumber(line.quantityPerMonth))} × ${c} (${b})`;
      })
      .join(' · ');
  }
  if (lead.equipment?.length) {
    return lead.equipment
      .map(line => {
        const name = line.otherName || eqTypes.find(e => e.id === line.equipmentTypeId)?.name || 'Equipment';
        return line.make ? `${name} (${line.make})` : name;
      })
      .join(', ');
  }
  return lead.otherFuel || lead.code || '—';
}

export function buildEstimateTableFromServer(
  lead: ServerLead,
  calc: LeadCalculation | undefined | null,
  seg: LeadSegment,
  options?: LeadOptions,
  stateName?: string,
): Table {
  const c = calc || lead.calculation || {};
  const rows: Table['rows'] = [];
  if (seg === 'retail') {
    const cyl = toNumber(c.cylinderQuantity, 0);
    const revMo = toNumber(c.monthlyRevenue, 0);
    const revYr = toNumber(c.annualRevenue, revMo * 12);
    rows.push(
      ['Cylinders / month', inr(cyl)],
      ['Monthly supply', formatRupees(revMo)],
      ['Annual supply', formatLakhCrore(revYr)],
    );
  } else if (seg === 'teaas') {
    const heat = toNumber(c.heatKcalPerHour, 0);
    const bill = toNumber(c.monthlyBill, 0);
    const savMo = toNumber(c.monthlySavings, 0);
    if (heat > 0) rows.push(['Heat load', `${inr(heat)} kcal/hr`]);
    if (bill > 0) rows.push(['TEaaS bill / month', formatRupees(bill)]);
    rows.push(['Saving / month', formatRupees(savMo)], ['Saving / year', formatLakhCrore(savMo * 12)]);
  } else {
    const unitName = options?.units?.find(u => u.id === lead.dailyUnitId)?.code || c.fuelUnitCode || 'L';
    const daily = toNumber(lead.dailyConsumption, 0);
    const hours = toNumber(lead.operatingHoursPerDay, 10);
    const savPerUnit = toNumber(c.savingPerUnit, 0);
    const savHr = toNumber(c.hourlySavings, 0);
    const savMo = toNumber(c.monthlySavings, 0);
    const savYr = toNumber(c.annualSavings, savMo * 12);
    const co2YrT = Math.round((toNumber(c.co2AvoidedKg, 0) * 12) / 1000);
    const kgMo = Math.round(toNumber(c.lpgKgPerMonth, 0));
    if (daily > 0) {
      rows.push(['Consumption', `${inr(daily)} ${unitName}/day`]);
    } else if (toNumber(c.monthlyConsumptionBase, 0) > 0) {
      rows.push(['Monthly consumption', `${inr(Math.round(toNumber(c.monthlyConsumptionBase)))} ${unitName}`]);
    }
    if (savPerUnit > 0) rows.push(['Saving per unit', formatRupees(savPerUnit, 2)]);
    if (savHr > 0) rows.push(['Saving / hour', formatRupees(savHr)]);
    else if (hours > 0 && savMo > 0) rows.push(['Saving / hour', formatRupees(savMo / (30 * hours))]);
    if (co2YrT > 0) rows.push(['CO₂ avoided', `${inr(co2YrT)} t/yr`]);
    if (kgMo > 0) rows.push(['LPG / month', `${inr(kgMo)} kg`]);
    rows.push(['Saving / month', formatRupees(savMo)], ['Saving / year', formatLakhCrore(savYr)]);
  }

  return {
    title: `${seg === 'retail' ? 'Supply' : 'Savings'} estimate — ${lead.companyName}`,
    columns: ['Clear Energy', 'Indicative · subject to site survey'],
    rows,
    // Keep TS happy; stateName accepted for context callers
    ...(stateName ? {} : {}),
  };
}

export async function exportLeadsFile(input: {
  format: 'csv' | 'xlsx';
  filters?: Record<string, string | undefined>;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}) {
  return request<{ data: { resultFileId?: string; id?: string } }>('/leads/export', {
    method: 'POST',
    body: JSON.stringify({
      format: input.format,
      ...(input.filters ? { filters: Object.fromEntries(Object.entries(input.filters).filter(([, v]) => !!v)) } : {}),
      ...(input.sortBy ? { sortBy: input.sortBy } : {}),
      ...(input.sortOrder ? { sortOrder: input.sortOrder } : {}),
    }),
  });
}

export function getLeadsImportTemplatePath(): string {
  return '/leads/import/template';
}

export async function previewLeadsImport(input: {
  fileId: string;
  defaultLeadTypeId?: string;
  columnMappings?: Record<string, string>;
}) {
  return request<{
    data: {
      id: string;
      status: string;
      rows: Array<Record<string, unknown>>;
      errors: Array<{ row: number; error: string }>;
    };
  }>('/leads/import/preview', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function commitLeadsImport(input: {
  previewId: string;
  duplicateStrategy: 'skip' | 'error';
}) {
  return request<{
    data: {
      id: string;
      results?: Array<{ skipped?: boolean; id?: string }>;
    };
  }>('/leads/import/commit', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
