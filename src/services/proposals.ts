import { ApiError, request } from '../lib/api';
import { downloadAuthenticatedAnyFile } from '../lib/exportTables';
import { getMasterRecords, type MasterRecord } from './masters';
import { createLeadContactLog, getLeadOptions, listAllSegmentLeads, type LeadOption, type LeadOptions, type ServerLead } from './leads';
import { listPriceBases, type ServerPriceBasis } from './priceBases';
import { listAllItems, type ServerItem } from './inventory';
import { createNote, createReminder, listNotes, type ServerNote } from './collaboration';
import { completeTask, createTask, listAllTasks } from './tasks';
import { listAllEmployees, type EmployeeProfile } from './directory';
import type { ProposalBoqRow, ProposalInputs } from '../v101/calcs';

// ─── Types ────────────────────────────────────────────────────────────────────

export type ProposalApprovalStatus = 'draft' | 'pending_approval' | 'approved' | 'rejected';

export type ServerProposalTemplate = {
  id: string;
  name: string;
  leadTypeId?: string | null;
  sections?: Array<Record<string, unknown>>;
  terms?: string | null;
  branding?: Record<string, unknown> | null;
  active?: boolean;
  version: number;
};

export type ServerProposalVersion = {
  id: string;
  parentId?: string;
  changeNote?: string | null;
  snapshot?: Record<string, unknown>;
  createdAt?: string;
  createdBy?: string;
};

export type ServerProposalCalcResult = {
  engine?: string;
  priceBasisId?: string | null;
  sizing?: {
    dailyKg?: number;
    dailyLph?: number;
    kgph?: number;
    cylinders?: number;
    manifolds?: number;
    vaporisers?: number;
    storeDays?: number;
    areaText?: string;
    areaM2?: number;
  } | null;
  cylinders?: number;
  vaporisers?: number;
  manifolds?: number;
  monthlyLpgKg?: number;
  co2AvoidedTonnesPerYear?: number;
  savingsComparison?: {
    avg?: number;
    annual?: number;
    total?: number;
    n?: number;
    start?: string;
    end?: string;
    rows?: Array<{
      month: string;
      lpg?: number;
      fuel?: number;
      saveMonth: number;
    }>;
  } | null;
  historicalPeriodsAvailable?: number;
  customerPriceComparison?: {
    saveMonth?: number;
    saveYear?: number;
    fuelPrice?: number;
  } | null;
  boq?: {
    rows?: Array<Record<string, unknown>>;
    sub?: number;
    gst?: number;
    total?: number;
  } | null;
  pricingStatus?: string;
  warnings?: string[];
  paybackMonths?: number | null;
};

export type ServerProposal = {
  id: string;
  code?: string | null;
  leadId?: string | null;
  templateId: string;
  companyName: string;
  shortName?: string | null;
  address?: string | null;
  attention?: string | null;
  plantTypeId?: string | null;
  equipment?: Array<{
    equipmentTypeId?: string;
    otherName?: string;
    capacity?: number | string;
    capacityUnitId?: string;
    make?: string;
    specifications?: string;
  }>;
  fuelId?: string | null;
  dailyConsumption?: number | string | null;
  monthlyConsumption?: number | string | null;
  consumptionUnitId?: string | null;
  operatingHoursPerDay?: number | string | null;
  workingDaysPerMonth?: number | string | null;
  customerFuelPrice?: number | string | null;
  priceBasisId?: string | null;
  cylinderCountOverride?: number | string | null;
  vaporiserCountOverride?: number | string | null;
  installationDays?: number | string | null;
  area?: string | null;
  boqLines?: Array<{
    itemId: string;
    vendorQuoteId?: string;
    quantity: number | string;
    unitId: string;
    unitPrice?: number | string;
    taxRateId?: string;
    description?: string;
  }>;
  discount?: number | string | null;
  paymentTermId?: string | null;
  warrantyTermId?: string | null;
  contractTermId?: string | null;
  model?: string | null;
  notes?: string | null;
  logoFileId?: string | null;
  status?: string | null;
  ownerId?: string | null;
  sentAt?: string | null;
  validUntil?: string | null;
  tenureYears?: number | string | null;
  calculation?: ServerProposalCalcResult | null;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
  version: number;
};

export type ProposalWorkflowMeta = {
  ref?: string;
  proposalDate?: string;
  approvalStatus?: ProposalApprovalStatus;
  submittedBy?: string;
  submittedById?: string;
  submittedAt?: string;
  approvedBy?: string;
  approvedById?: string;
  approvedAt?: string;
  rejectedBy?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  approvalTaskId?: string;
  sentAt?: string;
  sentVia?: 'whatsapp' | 'email';
  sentTo?: string;
  mobile?: boolean;
  plantTypeText?: string;
  burnerText?: string;
  payTermsText?: string;
  warrantyText?: string;
  validityText?: string;
  customBoq?: ProposalBoqRow[];
};

export type ProposalLookups = {
  templates: ServerProposalTemplate[];
  leadOptions: LeadOptions;
  states: MasterRecord[];
  paymentTerms: MasterRecord[];
  warrantyTerms: MasterRecord[];
  contractTerms: MasterRecord[];
  taxRates: MasterRecord[];
  taskPriorities: MasterRecord[];
  priceBases: ServerPriceBasis[];
  items: ServerItem[];
  employees: EmployeeProfile[];
  leads: ServerLead[];
};

export type ProposalWritePayload = {
  leadId?: string;
  templateId: string;
  companyName: string;
  shortName?: string;
  address?: string;
  attention?: string;
  plantTypeId?: string;
  equipment?: Array<{
    equipmentTypeId?: string;
    otherName?: string;
    capacity?: number | string;
    capacityUnitId?: string;
    make?: string;
    specifications?: string;
  }>;
  fuelId?: string;
  dailyConsumption?: number | string;
  monthlyConsumption?: number | string;
  consumptionUnitId?: string;
  operatingHoursPerDay?: number | string;
  workingDaysPerMonth?: number | string;
  customerFuelPrice?: number | string;
  priceBasisId?: string;
  cylinderCountOverride?: number | string;
  vaporiserCountOverride?: number | string;
  installationDays?: number | string;
  area?: string;
  boqLines?: Array<{
    itemId: string;
    vendorQuoteId?: string;
    quantity: number | string;
    unitId: string;
    unitPrice?: number | string;
    taxRateId?: string;
    description?: string;
  }>;
  discount?: number | string;
  paymentTermId?: string;
  warrantyTermId?: string;
  contractTermId?: string;
  model?: string;
  notes?: string;
  logoFileId?: string;
};

// ─── Strict API Helpers ───────────────────────────────────────────────────────

function compact<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === '') continue;
    if (Array.isArray(v) && v.length === 0) continue;
    out[k] = v;
  }
  return out as Partial<T>;
}

function stringifyOptionalField(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Coerces ProposalWritePayload fields whose backend Zod schema (`validateBody`)
 * expects strings rather than raw JS numbers (`installationDays`, `discount`,
 * `cylinderCountOverride`, `vaporiserCountOverride`, `equipment[].capacity`),
 * then strips null/undefined/empty values.
 */
export function sanitizeProposalWritePayload<T extends Partial<ProposalWritePayload> & Record<string, unknown>>(
  payload: T,
): Partial<T> {
  const out: Record<string, unknown> = { ...payload };
  for (const key of [
    'cylinderCountOverride',
    'vaporiserCountOverride',
    'installationDays',
    'discount',
  ] as const) {
    if (key in out) {
      out[key] = stringifyOptionalField(out[key]);
    }
  }
  if (Array.isArray(out.equipment)) {
    out.equipment = out.equipment
      .map(item => {
        if (!item || typeof item !== 'object') return item;
        const rec = item as Record<string, unknown>;
        return compact({
          ...rec,
          capacity: stringifyOptionalField(rec.capacity),
          make: stringifyOptionalField(rec.make),
          otherName: stringifyOptionalField(rec.otherName),
          specifications:
            typeof rec.specifications === 'string'
              ? stringifyOptionalField(rec.specifications)
              : rec.specifications,
        });
      })
      .filter(entry => entry && typeof entry === 'object' && Object.keys(entry).length > 0);
  }
  return compact(out) as Partial<T>;
}

const DOC_MIME: Record<'pdf' | 'docx' | 'xlsx' | 'zip', string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip',
};

export function listProposalTemplates(signal?: AbortSignal) {
  return request<{ data: ServerProposalTemplate[] }>('/proposal-templates?page=1&pageSize=200', {
    signal,
  });
}

export function createProposalTemplate(input: {
  name: string;
  leadTypeId?: string;
  sections?: Array<{ key: string; title: string; enabled: boolean }>;
  terms?: string;
  branding?: Record<string, string>;
  active?: boolean;
}) {
  return request<{ data: ServerProposalTemplate }>('/proposal-templates', {
    method: 'POST',
    body: JSON.stringify(compact({
      name: input.name,
      leadTypeId: input.leadTypeId,
      sections: input.sections || [
        { key: 'cover', title: 'Cover & Executive Summary', enabled: true },
        { key: 'fuel_savings', title: 'Fuel Cost & Savings Analysis', enabled: true },
        { key: 'sizing', title: 'LPG Installation Sizing', enabled: true },
        { key: 'boq', title: 'Equipment Scope & Commercials', enabled: true },
        { key: 'terms', title: 'Terms & Conditions', enabled: true },
      ],
      terms: input.terms || 'Standard Clear Energy commercial terms apply.',
      branding: input.branding || { company: 'Clear Energy', tagline: 'Clean industrial heating' },
    })),
  });
}

export function listProposals(query: { page?: number; pageSize?: number; leadId?: string; ownerId?: string } = {}, signal?: AbortSignal) {
  const qs = new URLSearchParams();
  qs.set('page', String(query.page ?? 1));
  qs.set('pageSize', String(query.pageSize ?? 200));
  if (query.leadId) qs.set('leadId', query.leadId);
  if (query.ownerId) qs.set('ownerId', query.ownerId);
  return request<{ data: ServerProposal[]; meta?: { page: number; pageSize: number; total: number } }>(
    `/proposals?${qs.toString()}`,
    { signal },
  );
}

export function getProposal(id: string, signal?: AbortSignal) {
  return request<{ data: ServerProposal }>(`/proposals/${encodeURIComponent(id)}`, { signal });
}

export function createProposal(payload: ProposalWritePayload) {
  return request<{ data: ServerProposal }>('/proposals', {
    method: 'POST',
    body: JSON.stringify(sanitizeProposalWritePayload(payload)),
  });
}

export function updateProposal(id: string, payload: Partial<ProposalWritePayload> & { version: number }) {
  return request<{ data: ServerProposal }>(`/proposals/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(sanitizeProposalWritePayload(payload)),
  });
}

export function deleteProposal(id: string, version: number) {
  return request<{ data: unknown }>(`/proposals/${encodeURIComponent(id)}?version=${version}`, {
    method: 'DELETE',
  });
}

export function createProposalFromLead(leadId: string, templateId: string, asOfDate?: string) {
  return request<{ data: ServerProposal }>(`/proposals/from-lead/${encodeURIComponent(leadId)}`, {
    method: 'POST',
    body: JSON.stringify(compact({ templateId, asOfDate })),
  });
}

export function previewProposalSizing(input: {
  plantTypeId: string;
  equipment?: Array<Record<string, unknown>>;
  fuelId?: string;
  dailyConsumption?: number | string;
  monthlyConsumption?: number | string;
  operatingHoursPerDay?: number | string;
  workingDaysPerMonth?: number | string;
  priceBasisId?: string;
}) {
  return request<{ data: Record<string, unknown> }>('/proposals/sizing-preview', {
    method: 'POST',
    body: JSON.stringify(compact(input)),
  });
}

export function previewProposalCalculation(payload: ProposalWritePayload, signal?: AbortSignal) {
  return request<{ data: ServerProposalCalcResult }>('/proposals/calculation-preview', {
    method: 'POST',
    body: JSON.stringify(sanitizeProposalWritePayload(payload)),
    signal,
  });
}

export function recalculateProposal(id: string, version: number, priceBasisId?: string, asOfDate?: string) {
  return request<{ data: ServerProposal }>(`/proposals/${encodeURIComponent(id)}/recalculate`, {
    method: 'POST',
    body: JSON.stringify(compact({ version, priceBasisId, asOfDate })),
  });
}

export function listProposalVersions(id: string, signal?: AbortSignal) {
  return request<{ data: ServerProposalVersion[] }>(`/proposals/${encodeURIComponent(id)}/versions`, { signal });
}

export function saveProposalVersion(id: string, version: number, changeNote?: string) {
  return request<{ data: ServerProposalVersion }>(`/proposals/${encodeURIComponent(id)}/versions`, {
    method: 'POST',
    body: JSON.stringify(compact({ version, changeNote })),
  });
}

export async function generateAndDownloadProposalDocument(params: {
  proposalId: string;
  format: 'pdf' | 'docx' | 'xlsx' | 'zip';
  companyName?: string;
  refCode?: string;
  versionId?: string;
}): Promise<string | null> {
  const { proposalId, format, companyName, refCode, versionId } = params;
  const res = await request<{ data: { id?: string; resultFileId?: string; fileId?: string } }>(
    `/proposals/${encodeURIComponent(proposalId)}/documents`,
    {
      method: 'POST',
      body: JSON.stringify(compact({ format, versionId })),
    },
  );
  const fileId = res?.data?.resultFileId || res?.data?.fileId;
  if (!fileId) {
    throw new Error(`Document export job did not return a downloadable ${format.toUpperCase()} file.`);
  }
  const slug = String(refCode || companyName || 'Proposal')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const fileName = `Clear_Energy_Proposal_${slug || 'Proposal'}.${format}`;
  return await downloadAuthenticatedAnyFile(fileId, fileName, DOC_MIME[format], `Proposal · ${companyName || refCode || format.toUpperCase()}`);
}

async function safeMasterList(type: string, signal?: AbortSignal): Promise<MasterRecord[]> {
  try {
    const res = await getMasterRecords(type, '', 1, signal);
    return res.data || [];
  } catch {
    return [];
  }
}

const EMPTY_LEAD_OPTIONS: LeadOptions = {
  'lead-types': [],
  'lead-sources': [],
  'lead-stages': [],
};

export async function getProposalLookups(signal?: AbortSignal): Promise<ProposalLookups> {
  const [
    templatesRes,
    leadOptionsRes,
    states,
    paymentTerms,
    warrantyTerms,
    contractTerms,
    taxRates,
    taskPriorities,
    priceBases,
    items,
    employees,
    leadsRes,
  ] = await Promise.all([
    listProposalTemplates(signal).catch(() => ({ data: [] as ServerProposalTemplate[] })),
    getLeadOptions(signal).catch(() => ({ data: EMPTY_LEAD_OPTIONS })),
    safeMasterList('states', signal),
    safeMasterList('payment-terms', signal),
    safeMasterList('warranty-terms', signal),
    safeMasterList('contract-terms', signal),
    safeMasterList('tax-rates', signal),
    safeMasterList('task-priorities', signal),
    listPriceBases({}, signal).catch(() => [] as ServerPriceBasis[]),
    listAllItems(signal).catch(() => [] as ServerItem[]),
    listAllEmployees(signal).catch(() => [] as EmployeeProfile[]),
    listAllSegmentLeads('', signal).catch(() => ({ data: [] as ServerLead[] })),
  ]);

  return {
    templates: templatesRes.data || [],
    leadOptions: leadOptionsRes.data || EMPTY_LEAD_OPTIONS,
    states,
    paymentTerms,
    warrantyTerms,
    contractTerms,
    taxRates,
    taskPriorities,
    priceBases,
    items,
    employees,
    leads: leadsRes.data || [],
  };
}

// ─── Reference Code, Meta Encoding & Approval Workflow Logic ─────────────────

const META_OPEN = '<!--GRID_PROP_META:';
const META_CLOSE = ':END_META-->';

export function deriveShortName(companyName: string): string {
  const clean = String(companyName || '')
    .replace(/\b(Private|Pvt\.?|Limited|Ltd\.?|LLP|Inc\.?|Co\.?)\b/gi, '')
    .trim();
  const words = clean.split(/\s+/).filter(Boolean);
  return words.slice(0, 2).join(' ') || String(companyName || 'Customer').trim();
}

export function generateProposalRefCode(
  companyOrShort: string,
  year = new Date().getFullYear(),
  existingRefs: Array<string | null | undefined> = [],
): string {
  const baseWords = deriveShortName(companyOrShort)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const shortTag =
    (baseWords[0]?.slice(0, 6) || 'CE').replace(/[^A-Z0-9]/g, '') || 'CE';
  const prefix = `CE/${shortTag}/LPG/${year}-`;

  let maxSeq = 0;
  for (const r of existingRefs) {
    const raw = String(r || '').trim().toUpperCase();
    const match = new RegExp(`^CE/[A-Z0-9]+/LPG/${year}-(\\d+)$`).exec(raw);
    if (match) {
      maxSeq = Math.max(maxSeq, Number(match[1]) || 0);
    }
  }
  const nextSeq = String(maxSeq + 1).padStart(2, '0');
  return `${prefix}${nextSeq}`;
}

export function parseProposalMeta(
  notes?: string | null,
  proposal?: Partial<ServerProposal> | null,
  notesTrail: ServerNote[] = [],
): { siteNote: string; meta: ProposalWorkflowMeta; status: ProposalApprovalStatus } {
  const raw = String(notes || '');
  let siteNote = raw;
  let meta: ProposalWorkflowMeta = {};

  const start = raw.indexOf(META_OPEN);
  const end = start >= 0 ? raw.indexOf(META_CLOSE, start) : -1;
  if (start >= 0 && end > start) {
    const jsonStr = raw.slice(start + META_OPEN.length, end);
    try {
      const parsed = JSON.parse(jsonStr);
      if (parsed && typeof parsed === 'object') meta = parsed;
    } catch {
      // ignore malformed meta tag
    }
    siteNote = (raw.slice(0, start) + raw.slice(end + META_CLOSE.length)).trim();
  }

  // Also check proposal status field directly in case backend returns native approved/rejected/pending status
  const rawServerStatus = String(proposal?.status || '').toLowerCase();
  let status: ProposalApprovalStatus = meta.approvalStatus || 'draft';

  if (rawServerStatus === 'approved' || rawServerStatus === 'sent' || rawServerStatus === 'accepted') {
    status = 'approved';
  } else if (rawServerStatus === 'pending_approval' || rawServerStatus === 'pending') {
    status = 'pending_approval';
  } else if (rawServerStatus === 'rejected') {
    status = 'rejected';
  }

  // Cross-check latest manager approval note if notesTrail is supplied
  for (const n of notesTrail) {
    const txt = String(n.text || '');
    if (txt.startsWith('[PROPOSAL_APPROVED]') && status !== 'approved') {
      status = 'approved';
    } else if (txt.startsWith('[PROPOSAL_REJECTED]') && !meta.approvalStatus) {
      status = 'rejected';
    }
  }

  if (!meta.ref && proposal?.code) {
    meta.ref = proposal.code;
  }

  return { siteNote, meta: { ...meta, approvalStatus: status }, status };
}

export function encodeProposalNotesWithMeta(siteNote: string, meta: ProposalWorkflowMeta): string {
  const cleanNote = String(siteNote || '').trim();
  const compactMeta: ProposalWorkflowMeta = {};
  for (const [k, v] of Object.entries(meta)) {
    if (v !== undefined && v !== null && v !== '') {
      (compactMeta as Record<string, unknown>)[k] = v;
    }
  }
  const encoded = `${META_OPEN}${JSON.stringify(compactMeta)}${META_CLOSE}`;
  return cleanNote ? `${cleanNote}\n\n${encoded}` : encoded;
}

export function canSendProposalToCustomer(
  status: ProposalApprovalStatus | string | null | undefined,
): { allowed: boolean; reason?: string } {
  if (status === 'approved') {
    return { allowed: true };
  }
  if (status === 'pending_approval') {
    return {
      allowed: false,
      reason: 'Awaiting Manager approval. Unapproved proposals cannot be sent to customers.',
    };
  }
  if (status === 'rejected') {
    return {
      allowed: false,
      reason: 'Proposal was rejected. Revise and obtain Manager approval before sending.',
    };
  }
  return {
    allowed: false,
    reason: 'Proposal is still a draft. Submit for Manager approval before downloading official client PDF or sending to customer.',
  };
}

export function resolveFuelCodeFromOption(fuel?: Pick<LeadOption, 'code' | 'name'> | null): 'FO' | 'LDO' | 'HSD' | 'TYRE' {
  const s = `${fuel?.code || ''} ${fuel?.name || ''}`.toUpperCase();
  if (/TYRE|PYROLYSIS|TPO/.test(s)) return 'TYRE';
  if (/\bLDO\b|LIGHT.?DIESEL/.test(s)) return 'LDO';
  if (/\bHSD\b|HIGH.?SPEED.?DIESEL/.test(s)) return 'HSD';
  return 'FO';
}

export function resolveIndustryKeyFromPlant(plantName?: string | null): string {
  const s = String(plantName || '');
  if (/asphalt|hot\s*mix|bitumen/i.test(s)) return 'asphalt';
  if (/dairy|milk|cheese/i.test(s)) return 'dairy';
  if (/pharma|api/i.test(s)) return 'pharma';
  if (/galvan/i.test(s)) return 'galv';
  if (/bakery|biscuit/i.test(s)) return 'bakery';
  if (/textile|dyeing|fabric/i.test(s)) return 'textile';
  if (/chem|paint|resin/i.test(s)) return 'chem';
  if (/forg|heat\s*treat/i.test(s)) return 'forging';
  if (/foundry|cast/i.test(s)) return 'foundry';
  if (/steel|re-?roll/i.test(s)) return 'steel';
  if (/hotel|hospital|laundr/i.test(s)) return 'hotel';
  if (/food|snack|beverage/i.test(s)) return 'food';
  if (/ceramic|tile|kiln/i.test(s)) return 'ceramic';
  if (/paper|corrugat/i.test(s)) return 'paper';
  if (/agro|rice|parboil|mill/i.test(s)) return 'agro';
  return 'other';
}

export function mapServerLeadToProposalPrefill(
  lead: ServerLead,
  lookups: ProposalLookups,
  existingRefs: Array<string | null | undefined> = [],
): {
  company: string;
  shortName: string;
  attention: string;
  address: string;
  industry: string;
  plantTypeId: string;
  fuel: 'FO' | 'LDO' | 'HSD' | 'TYRE';
  fuelId: string;
  hours: number;
  dailyL: number;
  monthlyL: number;
  customerPrice: string;
  ref: string;
  equipment: Array<{ eq: string; qty: number; cap: string; unit: string; make: string; otherName?: string; equipmentTypeId?: string }>;
} {
  const opts = lookups.leadOptions;
  const fuels = opts.fuels || [];
  const units = opts.units || [];
  const plantTypes = opts['plant-types'] || opts.plantTypes || [];
  const eqTypes = opts['equipment-types'] || opts.equipmentTypes || [];

  const company = String(lead.companyName || '').trim();
  const shortName = deriveShortName(company);
  const attention = [lead.contactName, lead.designation].filter(Boolean).join(', ');
  const stateName = lookups.states.find(s => s.id === lead.stateId)?.name || lead.stateId || '';
  const address = [lead.address, lead.city, stateName].filter(Boolean).join(', ');

  const pt = plantTypes.find(p => p.id === lead.plantTypeId);
  const industry = resolveIndustryKeyFromPlant(pt?.name || lead.otherPlantType);

  const matchedFuel = fuels.find(f => f.id === lead.fuelId) || fuels[0];
  const fuel = resolveFuelCodeFromOption(matchedFuel);

  // Convert daily & monthly consumption to litres (matching newfe useProposalManagement.js)
  let dailyL = Number(lead.calculation?.dailyConsumptionBase);
  if (!Number.isFinite(dailyL) || dailyL <= 0) {
    const minD = Number(lead.dailyConsumption);
    const maxD = Number(lead.dailyConsumptionMax);
    const rawDaily = Number.isFinite(minD) && Number.isFinite(maxD) && maxD > 0 ? (minD + maxD) / 2 : minD;
    if (Number.isFinite(rawDaily) && rawDaily > 0) {
      const unitObj = units.find(u => u.id === lead.dailyUnitId);
      const mult = Number(unitObj?.conversionMultiplier || 1);
      dailyL = Math.round(rawDaily * (Number.isFinite(mult) && mult > 0 ? mult : 1));
    } else {
      dailyL = 0;
    }
  } else {
    dailyL = Math.round(dailyL);
  }

  const wDays = Number(lead.workingDaysPerMonth) || 26;
  let monthlyL = Number(lead.calculation?.monthlyConsumptionBase);
  if (!Number.isFinite(monthlyL) || monthlyL <= 0) {
    monthlyL = dailyL > 0 ? Math.round(dailyL * wDays) : Number(lead.monthlyConsumption) || 0;
  } else {
    monthlyL = Math.round(monthlyL);
  }

  const hours = Number(lead.operatingHoursPerDay) || 10;
  const customerPrice = lead.customerFuelPrice != null && lead.customerFuelPrice !== '' ? String(lead.customerFuelPrice) : '';

  const eqRows: Array<{
    eq: string;
    qty: number;
    cap: string;
    unit: string;
    make: string;
    otherName?: string;
    equipmentTypeId?: string;
  }> =
    Array.isArray(lead.equipment) && lead.equipment.length > 0
      ? lead.equipment.map(e => {
          const matchedEq = e.equipmentTypeId ? eqTypes.find(t => t.id === e.equipmentTypeId) : undefined;
          const capUnit = units.find(u => u.id === e.capacityUnitId);
          return {
            eq: matchedEq?.code || 'other',
            qty: 1,
            cap: e.capacity != null ? String(e.capacity) : '',
            unit: capUnit?.code || capUnit?.name || 'TPH',
            make: e.make || '',
            otherName: e.otherName || matchedEq?.name || 'Process heating equipment',
            equipmentTypeId: e.equipmentTypeId || undefined,
          };
        })
      : [{ eq: 'other', qty: 1, cap: '', unit: 'TPH', make: '', otherName: 'Process heating equipment' }];

  return {
    company,
    shortName,
    attention,
    address,
    industry,
    plantTypeId: lead.plantTypeId || '',
    fuel,
    fuelId: matchedFuel?.id || lead.fuelId || '',
    hours,
    dailyL,
    monthlyL,
    customerPrice,
    ref: generateProposalRefCode(shortName, new Date().getFullYear(), existingRefs),
    equipment: eqRows,
  };
}

export function resolveManagerApproversForUser(params: {
  employees: EmployeeProfile[];
  currentEmployeeId?: string | null;
}): string[] {
  const { employees, currentEmployeeId } = params;
  const ids = new Set<string>();
  const me = employees.find(e => e.id === currentEmployeeId || e.userId === currentEmployeeId);
  if (me?.reportingManagerId) ids.add(me.reportingManagerId);
  for (const e of employees) {
    if (e.active === false || e.id === currentEmployeeId) continue;
    const rc = String(e.roleCode || '').toLowerCase();
    if (rc === 'admin' || rc === 'manager') ids.add(e.id);
  }
  return [...ids];
}

export async function submitProposalForApproval(params: {
  proposal: ServerProposal;
  siteNote: string;
  meta: ProposalWorkflowMeta;
  submitterName: string;
  submitterId?: string | null;
  approverIds: string[];
  priorityId?: string;
}): Promise<ServerProposal> {
  const { proposal, siteNote, meta, submitterName, submitterId, approverIds, priorityId } = params;
  const refCode = meta.ref || generateProposalRefCode(proposal.shortName || proposal.companyName);
  const nowIso = new Date().toISOString();
  const recipients = approverIds.filter(Boolean);
  if (!recipients.length) {
    throw new Error('No Manager or Admin approver found to assign this approval.');
  }

  let approvalTaskId = meta.approvalTaskId;
  try {
    const tomorrow = new Date(Date.now() + 86400_000).toISOString().slice(0, 10);
    const taskRes = await createTask({
      title: `Approve Proposal · ${refCode} · ${proposal.companyName}`,
      assigneeIds: [recipients[0]],
      priorityId: priorityId || 'pri-high',
      dueDate: tomorrow,
      leadId: proposal.leadId || undefined,
      description: `Review & approve commercial proposal ${refCode} for ${proposal.companyName} before sending to customer.`,
    });
    approvalTaskId = taskRes.data.id;
  } catch {
    // Task creation is best-effort if priority master ID differs
  }

  const nextMeta: ProposalWorkflowMeta = {
    ...meta,
    ref: refCode,
    approvalStatus: 'pending_approval',
    submittedBy: submitterName,
    submittedById: submitterId || undefined,
    submittedAt: nowIso,
    rejectedBy: undefined,
    rejectedAt: undefined,
    rejectionReason: undefined,
    approvalTaskId,
  };

  const res = await updateProposal(proposal.id, {
    notes: encodeProposalNotesWithMeta(siteNote, nextMeta),
    version: proposal.version,
  });

  await createNote({
    entityType: 'proposals',
    entityId: proposal.id,
    text: `[PROPOSAL_SUBMITTED] Submitted ${refCode} for Manager approval by ${submitterName}.`,
  }).catch(() => {});

  await createReminder({
    entityType: 'proposals',
    entityId: proposal.id,
    recipientIds: recipients,
    channels: ['App'],
    message: `${submitterName} submitted proposal ${refCode} (${proposal.companyName}) for Manager approval.`,
    scheduleType: 'now',
  }).catch(() => {});

  return res.data;
}

export async function decideProposalApproval(params: {
  proposal: ServerProposal;
  decision: 'approve' | 'reject';
  siteNote: string;
  meta: ProposalWorkflowMeta;
  approverName: string;
  approverId?: string | null;
  reason?: string;
}): Promise<ServerProposal> {
  const { proposal, decision, siteNote, meta, approverName, approverId, reason } = params;
  const refCode = meta.ref || generateProposalRefCode(proposal.shortName || proposal.companyName);
  const nowIso = new Date().toISOString();

  if (decision === 'reject' && !String(reason || '').trim()) {
    throw new Error('Enter a rejection reason before rejecting.');
  }

  const nextMeta: ProposalWorkflowMeta =
    decision === 'approve'
      ? {
          ...meta,
          ref: refCode,
          approvalStatus: 'approved',
          approvedBy: approverName,
          approvedById: approverId || undefined,
          approvedAt: nowIso,
          rejectedBy: undefined,
          rejectedAt: undefined,
          rejectionReason: undefined,
        }
      : {
          ...meta,
          ref: refCode,
          approvalStatus: 'rejected',
          rejectedBy: approverName,
          rejectedAt: nowIso,
          rejectionReason: String(reason || '').trim(),
        };

  const updated = await updateProposal(proposal.id, {
    notes: encodeProposalNotesWithMeta(siteNote, nextMeta),
    version: proposal.version,
  });

  if (decision === 'approve') {
    await saveProposalVersion(
      updated.data.id,
      updated.data.version,
      `Approved by ${approverName} · Ref ${refCode}`,
    ).catch(() => {});
  }

  // Close pending approval task if we know it
  if (meta.approvalTaskId) {
    try {
      const tasksPage = await listAllTasks();
      const matched = (tasksPage.data || []).find(t => t.id === meta.approvalTaskId && t.status !== 'done');
      if (matched) {
        await completeTask(matched.id, matched.version, `Proposal ${refCode} ${decision}d by ${approverName}`);
      }
    } catch {
      // non-blocking
    }
  }

  await createNote({
    entityType: 'proposals',
    entityId: proposal.id,
    text:
      decision === 'approve'
        ? `[PROPOSAL_APPROVED] Approved ${refCode} by ${approverName}. Ready to download & send.`
        : `[PROPOSAL_REJECTED] Rejected ${refCode} by ${approverName}: ${String(reason || '').trim()}`,
  }).catch(() => {});

  const notifyRecipient = meta.submittedById || proposal.ownerId;
  if (notifyRecipient) {
    await createReminder({
      entityType: 'proposals',
      entityId: proposal.id,
      recipientIds: [notifyRecipient],
      channels: ['App'],
      message:
        decision === 'approve'
          ? `${approverName} approved proposal ${refCode} (${proposal.companyName}). You can now download PDF & send to customer.`
          : `${approverName} rejected proposal ${refCode} (${proposal.companyName}): ${String(reason || '').trim()}`,
      scheduleType: 'now',
    }).catch(() => {});
  }

  return updated.data;
}

export async function recordProposalSentToCustomer(params: {
  proposal: ServerProposal;
  siteNote: string;
  meta: ProposalWorkflowMeta;
  recipient: string;
}): Promise<ServerProposal> {
  const { proposal, siteNote, meta, recipient } = params;
  const gate = canSendProposalToCustomer(meta.approvalStatus);
  if (!gate.allowed) {
    throw new Error(gate.reason || 'Unapproved proposals cannot be sent.');
  }
  const refCode = meta.ref || generateProposalRefCode(proposal.shortName || proposal.companyName);
  const nowIso = new Date().toISOString();
  const nextMeta: ProposalWorkflowMeta = {
    ...meta,
    ref: refCode,
    sentAt: nowIso,
    sentTo: recipient,
  };
  const updated = await updateProposal(proposal.id, {
    notes: encodeProposalNotesWithMeta(siteNote, nextMeta),
    version: proposal.version,
  });

  if (proposal.leadId) {
    await createLeadContactLog(proposal.leadId, {
      channel: 'Email',
      outcome: 'Proposal sent',
      notes: `Sent approved proposal ${refCode} (${proposal.companyName}) to ${recipient || 'customer'}.`,
      contactedAt: nowIso,
    }).catch(() => {});
  }

  await createNote({
    entityType: 'proposals',
    entityId: proposal.id,
    text: `[PROPOSAL_SENT] Sent approved proposal ${refCode} to ${recipient || 'customer'}.`,
  }).catch(() => {});

  return updated.data;
}

export function formatProposalApiError(err: unknown, fallback = 'Please try again.'): string {
  if (err instanceof ApiError) {
    const fields = (err as ApiError & { fields?: unknown }).fields;
    if (fields && typeof fields === 'object') {
      const rec = fields as {
        formErrors?: unknown[];
        fieldErrors?: Record<string, unknown>;
      };
      const details: string[] = [];
      if (Array.isArray(rec.formErrors)) {
        for (const msg of rec.formErrors) {
          if (typeof msg === 'string' && msg.trim()) details.push(msg.trim());
        }
      }
      if (rec.fieldErrors && typeof rec.fieldErrors === 'object') {
        for (const [field, msgs] of Object.entries(rec.fieldErrors)) {
          if (Array.isArray(msgs) && msgs.length > 0) {
            const firstMsg = msgs.find(m => typeof m === 'string' && m.trim());
            if (firstMsg) details.push(`${field}: ${String(firstMsg).trim()}`);
          } else if (typeof msgs === 'string' && msgs.trim()) {
            details.push(`${field}: ${msgs.trim()}`);
          }
        }
      }
      if (details.length > 0) {
        return `${err.message}: ${details.join(' · ')}`;
      }
    }
    return err.message;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}

export { listNotes };
