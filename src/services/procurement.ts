import { ApiError, request } from '../lib/api';
import { hasModuleAccess, type ModulePermission } from '../auth/roles';
import { getMasterRecords, type MasterRecord } from './masters';
import { listLeads, type ServerLead } from './leads';

// ─── Types ────────────────────────────────────────────────────────────────────

export type ServerVendorContact = {
  id: string;
  vendorId?: string;
  parentId?: string;
  name: string;
  designation?: string | null;
  phone?: string | null;
  email?: string | null;
  primary?: boolean;
  version: number;
};

export type ServerVendorDocument = {
  id: string;
  vendorId?: string;
  parentId?: string;
  fileId: string;
  documentTypeId: string;
  issuedOn?: string | null;
  expiresOn?: string | null;
  version: number;
};

export type ServerVendorBankDetails = {
  accountHolderName: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  branch?: string | null;
};

export type ServerVendor = {
  id: string;
  code?: string | null;
  name: string;
  vendorTypeId: string;
  categoryIds?: string[];
  gstin?: string | null;
  pan?: string | null;
  udyam?: string | null;
  address?: string | null;
  city?: string | null;
  stateId?: string | null;
  contactName?: string | null;
  designation?: string | null;
  phone?: string | null;
  alternatePhone?: string | null;
  email?: string | null;
  website?: string | null;
  establishedYear?: string | null;
  brands?: Array<Record<string, unknown>>;
  authorisedBrandIds?: string[];
  deliveryAreas?: Array<Record<string, unknown>>;
  paymentTermId?: string | null;
  leadTimeDays?: string | number | null;
  creditLimit?: string | number | null;
  minimumOrderQuantity?: string | number | null;
  warrantyTerms?: string | null;
  afterSalesTerms?: string | null;
  returnTerms?: string | null;
  approvalNotes?: string | null;
  statusId?: string | null;
  status?: string | null;
  bankDetails?: ServerVendorBankDetails | null;
  attachmentIds?: string[];
  createdAt?: string;
  version: number;
};

export type ServerVendorQuote = {
  id: string;
  vendorId: string;
  itemId: string;
  unitPrice: string | number;
  currencyId?: string | null;
  gstRateId?: string | null;
  quantity?: string | number | null;
  unitId?: string | null;
  minimumOrderQuantity?: string | number | null;
  leadTimeDays?: string | number | null;
  validFrom?: string | null;
  validUntil?: string | null;
  paymentTermId?: string | null;
  freightAmount?: string | number | null;
  freightIncluded?: boolean | null;
  warrantyTerms?: string | null;
  referenceNumber?: string | null;
  attachmentIds?: string[];
  notes?: string | null;
  status?: string | null;
  createdAt?: string;
  version: number;
};

export type ServerQuoteComparisonGroup = {
  itemId: string;
  quotes: ServerVendorQuote[];
  lowestQuoteId: string | null;
  basis: string;
};

export type ServerPurchaseOrderLine = {
  itemId: string;
  vendorQuoteId?: string | null;
  quantity: number | string;
  unitId?: string | null;
  unitPrice?: number | string | null;
  taxRateId?: string | null;
  description?: string | null;
};

export type ServerPoRating = {
  id: string;
  rating: number;
  notes?: string | null;
  createdAt?: string;
};

export type ServerPurchaseOrder = {
  id: string;
  code?: string | null;
  vendorId: string;
  leadId?: string | null;
  status?: string | null;
  lines: ServerPurchaseOrderLine[];
  paymentTermId?: string | null;
  expectedDeliveryDate?: string | null;
  notes?: string | null;
  createdAt?: string;
  version: number;
};

export type ServerVendorPerformance = {
  purchaseOrders: number;
  ratings: ServerPoRating[];
};

export type ProcurementLookups = {
  vendorTypes: MasterRecord[];
  vendorCategories: MasterRecord[];
  paymentTerms: MasterRecord[];
  taxRates: MasterRecord[];
  units: MasterRecord[];
  states: MasterRecord[];
  brands: MasterRecord[];
  documentTypes: MasterRecord[];
  leads: ServerLead[];
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      sp.set(key, String(value));
    }
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

function compactPayload<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (typeof v === 'string' && v.trim() === '') continue;
    out[k] = typeof v === 'string' ? v.trim() : v;
  }
  return out as Partial<T>;
}

export async function uploadUploadedFile(input: {
  uri: string;
  name: string;
  mimeType?: string;
  purpose: string;
  entityType?: string;
  entityId?: string;
}) {
  const fd = new FormData();
  fd.append('file', {
    uri: input.uri,
    name: input.name,
    type: input.mimeType || 'application/octet-stream',
  } as unknown as Blob);
  fd.append('purpose', input.purpose);
  if (input.entityType) fd.append('entityType', input.entityType);
  if (input.entityId) fd.append('entityId', input.entityId);
  return request<{ data: { id: string; originalName: string; mimeType: string; sizeBytes: number } }>('/files', {
    method: 'POST',
    body: fd,
  });
}

// ─── Vendors CRUD & Child Resources ───────────────────────────────────────────

export function listVendors(
  query: { page?: number; pageSize?: number; search?: string; sortBy?: string; sortOrder?: 'asc' | 'desc' } = {},
  signal?: AbortSignal,
) {
  return request<{
    data: ServerVendor[];
    meta: { page: number; pageSize: number; total: number; totalPages?: number };
  }>(
    `/vendors${buildQuery({
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 200,
      search: query.search,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    })}`,
    { signal },
  );
}

export function getVendor(id: string, signal?: AbortSignal) {
  return request<{ data: ServerVendor }>(`/vendors/${encodeURIComponent(id)}`, { signal });
}

export function createVendor(input: {
  name: string;
  vendorTypeId: string;
  categoryIds: string[];
  gstin?: string;
  pan?: string;
  udyam?: string;
  address?: string;
  city?: string;
  stateId?: string;
  contactName?: string;
  designation?: string;
  phone?: string;
  alternatePhone?: string;
  email?: string;
  website?: string;
  establishedYear?: string;
  authorisedBrandIds?: string[];
  paymentTermId?: string;
  leadTimeDays?: string | number;
  creditLimit?: string | number;
  minimumOrderQuantity?: string | number;
  warrantyTerms?: string;
  afterSalesTerms?: string;
  returnTerms?: string;
  approvalNotes?: string;
  attachmentIds?: string[];
}) {
  const body = compactPayload({
    ...input,
    leadTimeDays: input.leadTimeDays != null && input.leadTimeDays !== '' ? String(input.leadTimeDays) : undefined,
    creditLimit: input.creditLimit != null && input.creditLimit !== '' ? String(input.creditLimit) : undefined,
    minimumOrderQuantity:
      input.minimumOrderQuantity != null && input.minimumOrderQuantity !== ''
        ? String(input.minimumOrderQuantity)
        : undefined,
  });
  return request<{ data: ServerVendor }>('/vendors', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function updateVendor(id: string, input: Record<string, unknown> & { version: number }) {
  const body = compactPayload(input);
  return request<{ data: ServerVendor }>(`/vendors/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function deleteVendor(id: string, version: number) {
  return request<{ data: Record<string, unknown> }>(`/vendors/${encodeURIComponent(id)}?version=${version}`, {
    method: 'DELETE',
  });
}

export function updateVendorStatus(id: string, statusId: string, version: number, reason?: string) {
  const body = compactPayload({ statusId, reason, version });
  return request<{ data: ServerVendor }>(`/vendors/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function getVendorPerformance(id: string, fromDate?: string, toDate?: string, signal?: AbortSignal) {
  return request<{ data: ServerVendorPerformance }>(
    `/vendors/${encodeURIComponent(id)}/performance${buildQuery({ fromDate, toDate })}`,
    { signal },
  );
}

export async function getVendorBankDetails(
  id: string,
  roleKey?: string,
  signal?: AbortSignal,
): Promise<{ data: ServerVendorBankDetails | null }> {
  if ((roleKey || '').toUpperCase() !== 'ADMIN') return { data: null };
  try {
    return await request<{ data: ServerVendorBankDetails | null }>(
      `/vendors/${encodeURIComponent(id)}/bank-details`,
      { signal },
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 403) return { data: null };
    throw err;
  }
}

export function updateVendorBankDetails(
  id: string,
  input: ServerVendorBankDetails & { version: number },
) {
  const body = compactPayload(input);
  return request<{ data: ServerVendorBankDetails }>(`/vendors/${encodeURIComponent(id)}/bank-details`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export function exportVendors(format: 'csv' | 'xlsx' | 'pdf' | 'docx' | 'zip' = 'csv') {
  return request<{ data: { id: string; resultFileId?: string } }>('/vendors/export', {
    method: 'POST',
    body: JSON.stringify({ format }),
  });
}

// Contacts
export function listVendorContacts(vendorId: string, signal?: AbortSignal) {
  return request<{ data: ServerVendorContact[] }>(
    `/vendors/${encodeURIComponent(vendorId)}/contacts`,
    { signal },
  ).catch(err => {
    if (err instanceof ApiError && err.status === 404) return { data: [] as ServerVendorContact[] };
    throw err;
  });
}

export function addVendorContact(
  vendorId: string,
  input: { name: string; designation?: string; phone?: string; email?: string; primary?: boolean },
) {
  return request<{ data: ServerVendorContact }>(`/vendors/${encodeURIComponent(vendorId)}/contacts`, {
    method: 'POST',
    body: JSON.stringify(compactPayload(input)),
  });
}

export function updateVendorContact(
  vendorId: string,
  contactId: string,
  input: { name?: string; designation?: string; phone?: string; email?: string; primary?: boolean; version: number },
) {
  return request<{ data: ServerVendorContact }>(
    `/vendors/${encodeURIComponent(vendorId)}/contacts/${encodeURIComponent(contactId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(compactPayload(input)),
    },
  );
}

export function deleteVendorContact(vendorId: string, contactId: string, version: number) {
  return request<{ data: unknown }>(
    `/vendors/${encodeURIComponent(vendorId)}/contacts/${encodeURIComponent(contactId)}?version=${version}`,
    { method: 'DELETE' },
  );
}

// Documents
export function listVendorDocuments(vendorId: string, signal?: AbortSignal) {
  return request<{ data: ServerVendorDocument[] }>(
    `/vendors/${encodeURIComponent(vendorId)}/documents`,
    { signal },
  );
}

export function addVendorDocument(
  vendorId: string,
  input: { fileId: string; documentTypeId: string; issuedOn?: string; expiresOn?: string },
) {
  return request<{ data: ServerVendorDocument }>(`/vendors/${encodeURIComponent(vendorId)}/documents`, {
    method: 'POST',
    body: JSON.stringify(compactPayload(input)),
  });
}

export function deleteVendorDocument(vendorId: string, documentId: string, version: number) {
  return request<{ data: unknown }>(
    `/vendors/${encodeURIComponent(vendorId)}/documents/${encodeURIComponent(documentId)}?version=${version}`,
    { method: 'DELETE' },
  );
}

// ─── Quotes & Quote Comparisons ───────────────────────────────────────────────

export function listVendorQuotes(
  vendorId: string,
  query: { page?: number; pageSize?: number; itemId?: string; status?: string; validOn?: string } = {},
  signal?: AbortSignal,
) {
  return request<{
    data: ServerVendorQuote[];
    meta?: { page: number; pageSize: number; total: number };
  }>(
    `/vendors/${encodeURIComponent(vendorId)}/quotes${buildQuery({
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 100,
      itemId: query.itemId,
      status: query.status,
      validOn: query.validOn,
    })}`,
    { signal },
  );
}

export function listItemQuotes(
  itemId: string,
  query: { validOn?: string; vendorId?: string } = {},
  signal?: AbortSignal,
) {
  return request<{
    data: ServerVendorQuote[];
    meta?: { page: number; pageSize: number; total: number };
  }>(
    `/items/${encodeURIComponent(itemId)}/quotes${buildQuery({
      validOn: query.validOn,
      vendorId: query.vendorId,
    })}`,
    { signal },
  );
}

export function addVendorQuote(
  vendorId: string,
  input: {
    itemId: string;
    unitPrice: string | number;
    currencyId?: string;
    gstRateId?: string;
    quantity?: string | number;
    unitId?: string;
    minimumOrderQuantity?: string | number;
    leadTimeDays?: string | number;
    validFrom?: string;
    validUntil?: string;
    paymentTermId?: string;
    freightAmount?: string | number;
    freightIncluded?: boolean;
    warrantyTerms?: string;
    referenceNumber?: string;
    attachmentIds?: string[];
    notes?: string;
  },
) {
  const body = compactPayload({
    ...input,
    unitPrice: String(input.unitPrice),
    quantity: input.quantity != null && input.quantity !== '' ? String(input.quantity) : undefined,
    minimumOrderQuantity:
      input.minimumOrderQuantity != null && input.minimumOrderQuantity !== ''
        ? String(input.minimumOrderQuantity)
        : undefined,
    leadTimeDays: input.leadTimeDays != null && input.leadTimeDays !== '' ? String(input.leadTimeDays) : undefined,
    freightAmount:
      input.freightAmount != null && input.freightAmount !== '' ? String(input.freightAmount) : undefined,
  });
  return request<{ data: ServerVendorQuote }>(`/vendors/${encodeURIComponent(vendorId)}/quotes`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function getQuote(id: string, signal?: AbortSignal) {
  return request<{ data: ServerVendorQuote }>(`/quotes/${encodeURIComponent(id)}`, { signal });
}

export function updateQuote(id: string, input: Record<string, unknown> & { version: number }) {
  return request<{ data: ServerVendorQuote }>(`/quotes/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(compactPayload(input)),
  });
}

export function deleteQuote(id: string, version: number) {
  return request<{ data: unknown }>(`/quotes/${encodeURIComponent(id)}?version=${version}`, {
    method: 'DELETE',
  });
}

export async function compareQuotes(input: {
  itemIds: string[];
  vendorIds?: string[];
  quantities?: Record<string, number>;
  asOfDate?: string;
}): Promise<{ data: ServerQuoteComparisonGroup[] }> {
  if (!input.itemIds.length) return { data: [] };
  const body = compactPayload({
    itemIds: input.itemIds,
    vendorIds: input.vendorIds && input.vendorIds.length > 0 ? input.vendorIds : undefined,
    quantities: input.quantities,
    asOfDate: input.asOfDate,
  });
  return request<{ data: ServerQuoteComparisonGroup[] }>('/quote-comparisons', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function exportQuoteComparison(input: {
  itemIds: string[];
  vendorIds?: string[];
  quantities?: Record<string, number>;
  asOfDate?: string;
  format: 'csv' | 'xlsx' | 'pdf' | 'docx' | 'zip';
}) {
  return request<{ data: { id: string; resultFileId?: string } }>('/quote-comparisons/export', {
    method: 'POST',
    body: JSON.stringify(compactPayload(input)),
  });
}

// ─── Purchase Orders ──────────────────────────────────────────────────────────

export function listPurchaseOrders(
  query: { page?: number; pageSize?: number; vendorId?: string; leadId?: string; status?: string } = {},
  signal?: AbortSignal,
) {
  return request<{
    data: ServerPurchaseOrder[];
    meta?: { page: number; pageSize: number; total: number };
  }>(
    `/purchase-orders${buildQuery({
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 200,
      vendorId: query.vendorId,
      leadId: query.leadId,
      status: query.status,
    })}`,
    { signal },
  );
}

export function getPurchaseOrder(id: string, signal?: AbortSignal) {
  return request<{ data: ServerPurchaseOrder }>(`/purchase-orders/${encodeURIComponent(id)}`, { signal });
}

export function createPurchaseOrder(input: {
  vendorId: string;
  leadId?: string;
  lines: ServerPurchaseOrderLine[];
  paymentTermId?: string;
  expectedDeliveryDate?: string;
  notes?: string;
}) {
  const body = compactPayload({
    vendorId: input.vendorId,
    leadId: input.leadId,
    lines: input.lines,
    paymentTermId: input.paymentTermId,
    expectedDeliveryDate: input.expectedDeliveryDate,
    notes: input.notes,
  });
  return request<{ data: ServerPurchaseOrder }>('/purchase-orders', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function generatePoDocument(id: string, format: 'pdf' | 'docx' | 'xlsx' = 'pdf') {
  return request<{ data: { id: string; resultFileId?: string } }>(
    `/purchase-orders/${encodeURIComponent(id)}/documents`,
    {
      method: 'POST',
      body: JSON.stringify({ format }),
    },
  );
}

export function ratePurchaseOrder(id: string, rating: number, notes?: string) {
  return request<{ data: ServerPoRating }>(`/purchase-orders/${encodeURIComponent(id)}/ratings`, {
    method: 'POST',
    body: JSON.stringify(compactPayload({ rating, notes })),
  });
}

// ─── Lookups & Helpers ────────────────────────────────────────────────────────

async function safeMaster(type: string, allowed: boolean, signal?: AbortSignal): Promise<MasterRecord[]> {
  if (!allowed) return [];
  try {
    const res = await getMasterRecords(type, '', 1, signal);
    return (res.data || []).filter(r => r.active !== false);
  } catch (err) {
    if (err instanceof ApiError && err.status === 403) return [];
    return [];
  }
}

export async function getProcurementLookups(
  permissions: ModulePermission[],
  roleKey: string,
  signal?: AbortSignal,
): Promise<ProcurementLookups> {
  const canMasters = hasModuleAccess(permissions, roleKey, 'masters');
  const canLeads = hasModuleAccess(permissions, roleKey, 'leads');

  const [vendorTypes, vendorCategories, paymentTerms, taxRates, units, states, brands, documentTypes, leadsRes] =
    await Promise.all([
      safeMaster('vendor-types', canMasters, signal),
      safeMaster('vendor-categories', canMasters, signal),
      safeMaster('payment-terms', canMasters, signal),
      safeMaster('tax-rates', canMasters, signal),
      safeMaster('units', canMasters, signal),
      safeMaster('states', canMasters, signal),
      safeMaster('brands', canMasters, signal),
      safeMaster('document-types', canMasters, signal),
      canLeads
        ? listLeads('', '', 1, signal, { pageSize: 100 }).catch(() => ({ data: [] as ServerLead[] }))
        : Promise.resolve({ data: [] as ServerLead[] }),
    ]);

  return {
    vendorTypes,
    vendorCategories,
    paymentTerms,
    taxRates,
    units,
    states,
    brands,
    documentTypes,
    leads: leadsRes.data || [],
  };
}

export function taxPercentFromQuote(quote: ServerVendorQuote, taxRates: MasterRecord[]): number {
  const rate = taxRates.find(t => t.id === quote.gstRateId);
  if (rate?.percent != null) return Number(rate.percent) || 0;
  return 18;
}

export function landedUnitPrice(quote: ServerVendorQuote, taxRates: MasterRecord[]): number {
  const unit = Number(quote.unitPrice) || 0;
  const pct = taxPercentFromQuote(quote, taxRates);
  return unit * (1 + pct / 100);
}
