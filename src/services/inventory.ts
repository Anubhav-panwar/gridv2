import { ApiError, request } from '../lib/api';
import { hasModuleAccess, type ModulePermission } from '../auth/roles';
import { getToday } from './dashboard';
import { listLeads, type ServerLead } from './leads';
import { getMasterRecords, type MasterRecord } from './masters';
import { listVendors, type ServerVendor } from './procurement';

// ─── Types ────────────────────────────────────────────────────────────────────

export type ServerItem = {
  id: string;
  code?: string | null;
  sku?: string | null;
  make?: string | null;
  brand?: string | null;
  name: string;
  categoryId: string;
  subcategoryId: string;
  description?: string | null;
  specifications?: Record<string, unknown> | null;
  unitId: string;
  hsnCode?: string | null;
  gstRateId?: string | null;
  purchaseCost: string | number;
  sellingPrice?: string | number | null;
  packQuantity?: string | number | null;
  serialTracked?: boolean;
  attachmentIds?: string[];
  requestId?: string | null;
  status?: string | null;
  version: number;
};

export type ServerItemRequest = {
  id: string;
  code?: string | null;
  name: string;
  categoryId: string;
  subcategoryId: string;
  description?: string | null;
  specifications?: Record<string, unknown> | null;
  unitId: string;
  hsnCode?: string | null;
  gstRateId?: string | null;
  purchaseCost: string | number;
  sellingPrice?: string | number | null;
  packQuantity?: string | number | null;
  serialTracked?: boolean;
  sku?: string | null;
  make?: string | null;
  attachmentIds?: string[];
  proposedQuote?: Record<string, unknown> | null;
  origin?: string | null;
  status: 'pending' | 'approved' | 'rejected' | string;
  itemId?: string | null;
  reason?: string | null;
  ownerId?: string | null;
  decisionBy?: string | null;
  decisionAt?: string | null;
  createdAt?: string;
  version: number;
};

export type ServerWarehouse = {
  id: string;
  name: string;
  code: string;
  officeId?: string | null;
  address?: string | null;
  active?: boolean;
  version: number;
};

export type ServerSerialLocation = {
  serialNumber: string;
  itemId: string;
  location: string;
  movementId: string;
};

export type ServerItemStock = {
  itemId: string;
  warehouseId: string | null;
  onHand: string;
  reserved: string;
  available: string;
  inTransit: string;
  averageCost: string;
  serials: ServerSerialLocation[];
};

export type ServerInventoryLine = {
  itemId: string;
  quantity: number | string;
  unitCost?: number | string;
  serialNumbers?: string[];
};

export type ServerInventoryMovement = {
  id: string;
  code?: string | null;
  type: 'open' | 'grn' | 'issue' | 'xfer' | 'adj' | 'ret' | string;
  warehouseId?: string | null;
  sourceWarehouseId?: string | null;
  destinationWarehouseId?: string | null;
  vendorId?: string | null;
  leadId?: string | null;
  issueId?: string | null;
  purpose?: string | null;
  reason?: string | null;
  rejectionReason?: string | null;
  supplierReference?: string | null;
  receivedDate?: string | null;
  effectiveDate?: string | null;
  effectiveAt?: string | null;
  challanNumber?: string | null;
  status: 'requested' | 'pending' | 'approved' | 'posted' | 'dispatched' | 'delivered' | 'rejected' | 'cancelled' | string;
  lines: ServerInventoryLine[];
  notes?: string | null;
  ownerId?: string | null;
  createdBy?: string | null;
  createdAt?: string;
  dispatch?: {
    vehicleNumber?: string;
    driverName?: string;
    driverPhone?: string;
    ewayBillNumber?: string;
    at?: string;
    by?: string;
  } | null;
  proofOfDelivery?: {
    receiverName?: string;
    receiverPhone?: string;
    photoFileId?: string;
    signatureFileId?: string;
    latitude?: number | string;
    longitude?: number | string;
    at?: string;
    by?: string;
  } | null;
  version: number;
};

export type ServerReorderLevel = {
  id: string;
  warehouseId: string;
  itemId: string;
  minimumQuantity: number | string;
  version: number;
};

export type ServerCustomerStockLine = {
  itemId: string;
  quantity: number | string;
  serialNumbers?: string[];
  movementId: string;
};

export type InventoryLookups = {
  items: ServerItem[];
  warehouses: ServerWarehouse[];
  categories: MasterRecord[];
  subcategories: MasterRecord[];
  units: MasterRecord[];
  taxRates: MasterRecord[];
  movementReasons: MasterRecord[];
  vendors: ServerVendor[];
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

function sanitizeInventoryLines(lines: ServerInventoryLine[]) {
  return lines.map(l =>
    compactPayload({
      itemId: l.itemId,
      quantity: String(l.quantity),
      unitCost: l.unitCost != null && l.unitCost !== '' ? String(l.unitCost) : undefined,
      serialNumbers: l.serialNumbers && l.serialNumbers.length > 0 ? l.serialNumbers : undefined,
    }),
  );
}

// ─── Items & Item Requests ────────────────────────────────────────────────────

export function listItems(
  query: {
    page?: number;
    pageSize?: number;
    search?: string;
    categoryId?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  } = {},
  signal?: AbortSignal,
) {
  return request<{
    data: ServerItem[];
    meta: { page: number; pageSize: number; total: number; totalPages?: number };
  }>(
    `/items${buildQuery({
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 200,
      search: query.search,
      categoryId: query.categoryId,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    })}`,
    { signal },
  );
}

export async function listAllItems(signal?: AbortSignal): Promise<ServerItem[]> {
  const items: ServerItem[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const res = await listItems({ page, pageSize: 200 }, signal);
    items.push(...(res.data || []));
    totalPages = res.meta?.totalPages ?? Math.max(1, Math.ceil((res.meta?.total ?? items.length) / 200));
    page += 1;
  } while (page <= totalPages && page <= 10);
  return items;
}

export function getItem(id: string, signal?: AbortSignal) {
  return request<{ data: ServerItem }>(`/items/${encodeURIComponent(id)}`, { signal });
}

export function createItem(input: {
  name: string;
  categoryId: string;
  subcategoryId: string;
  unitId: string;
  purchaseCost: string | number;
  sellingPrice?: string | number;
  packQuantity?: string | number;
  hsnCode?: string;
  gstRateId?: string;
  sku?: string;
  make?: string;
  serialTracked?: boolean;
  description?: string;
  specifications?: Record<string, unknown>;
  attachmentIds?: string[];
}) {
  const body = compactPayload({
    ...input,
    purchaseCost: String(input.purchaseCost),
    sellingPrice: input.sellingPrice != null && input.sellingPrice !== '' ? String(input.sellingPrice) : undefined,
    packQuantity: input.packQuantity != null && input.packQuantity !== '' ? String(input.packQuantity) : undefined,
  });
  return request<{ data: ServerItem }>('/items', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function updateItem(id: string, input: Record<string, unknown> & { version: number }) {
  return request<{ data: ServerItem }>(`/items/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(compactPayload(input)),
  });
}

export function deleteItem(id: string, version: number) {
  return request<{ data: unknown }>(`/items/${encodeURIComponent(id)}?version=${version}`, {
    method: 'DELETE',
  });
}

export function getItemStock(id: string, warehouseId?: string, signal?: AbortSignal) {
  return request<{ data: ServerItemStock }>(
    `/items/${encodeURIComponent(id)}/stock${buildQuery({ warehouseId })}`,
    { signal },
  );
}

export function getItemRequestsForItem(id: string, status?: string, signal?: AbortSignal) {
  return request<{ data: ServerItemRequest[] }>(
    `/items/${encodeURIComponent(id)}/requests${buildQuery({ status })}`,
    { signal },
  );
}

export function exportItems(format: 'csv' | 'xlsx' | 'pdf' = 'csv') {
  return request<{ data: { id: string; resultFileId?: string } }>('/items/export', {
    method: 'POST',
    body: JSON.stringify({ format }),
  });
}

export function listItemRequests(
  query: { page?: number; pageSize?: number; status?: string; search?: string } = {},
  signal?: AbortSignal,
) {
  return request<{
    data: ServerItemRequest[];
    meta: { page: number; pageSize: number; total: number };
  }>(
    `/item-requests${buildQuery({
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 200,
      status: query.status,
      search: query.search,
    })}`,
    { signal },
  );
}

export function getItemRequest(id: string, signal?: AbortSignal) {
  return request<{ data: ServerItemRequest }>(`/item-requests/${encodeURIComponent(id)}`, { signal });
}

export function createItemRequest(input: {
  name: string;
  categoryId: string;
  subcategoryId: string;
  unitId: string;
  purchaseCost: string | number;
  sellingPrice?: string | number;
  packQuantity?: string | number;
  hsnCode?: string;
  gstRateId?: string;
  sku?: string;
  make?: string;
  serialTracked?: boolean;
  description?: string;
  specifications?: Record<string, unknown>;
  attachmentIds?: string[];
  proposedQuote?: Record<string, unknown>;
  origin?: string;
}) {
  const body = compactPayload({
    ...input,
    purchaseCost: String(input.purchaseCost),
    sellingPrice: input.sellingPrice != null && input.sellingPrice !== '' ? String(input.sellingPrice) : undefined,
    packQuantity: input.packQuantity != null && input.packQuantity !== '' ? String(input.packQuantity) : undefined,
  });
  return request<{ data: ServerItemRequest }>('/item-requests', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function approveItemRequest(
  id: string,
  version: number,
  options: { edits?: Record<string, unknown>; notes?: string } = {},
) {
  return request<{ data: ServerItemRequest }>(`/item-requests/${encodeURIComponent(id)}/approve`, {
    method: 'POST',
    body: JSON.stringify(compactPayload({ version, edits: options.edits, notes: options.notes })),
  });
}

export function rejectItemRequest(id: string, reason: string, version: number) {
  return request<{ data: ServerItemRequest }>(`/item-requests/${encodeURIComponent(id)}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason: reason.trim(), version }),
  });
}

// ─── Warehouses & Stock ───────────────────────────────────────────────────────

export function listWarehouses(
  query: { page?: number; pageSize?: number; search?: string } = {},
  signal?: AbortSignal,
) {
  return request<{
    data: ServerWarehouse[];
    meta?: { page: number; pageSize: number; total: number };
  }>(
    `/warehouses${buildQuery({ page: query.page ?? 1, pageSize: query.pageSize ?? 100, search: query.search })}`,
    { signal },
  );
}

export function getWarehouse(id: string, signal?: AbortSignal) {
  return request<{ data: ServerWarehouse }>(`/warehouses/${encodeURIComponent(id)}`, { signal });
}

export function createWarehouse(input: {
  name: string;
  code: string;
  officeId?: string;
  address?: string;
  active?: boolean;
}) {
  return request<{ data: ServerWarehouse }>('/warehouses', {
    method: 'POST',
    body: JSON.stringify(compactPayload(input)),
  });
}

export function updateWarehouse(id: string, input: Record<string, unknown> & { version: number }) {
  return request<{ data: ServerWarehouse }>(`/warehouses/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(compactPayload(input)),
  });
}

export function getInventorySummary(query: { warehouseId?: string; categoryId?: string } = {}, signal?: AbortSignal) {
  return request<{ data: ServerItemStock[] }>(
    `/inventory/summary${buildQuery({ warehouseId: query.warehouseId, categoryId: query.categoryId })}`,
    { signal },
  );
}

export function getInventoryStock(
  query: { warehouseId?: string; itemId?: string; lowStockOnly?: boolean } = {},
  signal?: AbortSignal,
) {
  return request<{ data: ServerItemStock[] }>(
    `/inventory/stock${buildQuery({
      warehouseId: query.warehouseId,
      itemId: query.itemId,
      lowStockOnly: query.lowStockOnly,
    })}`,
    { signal },
  );
}

export function getInventorySerials(
  query: { itemId?: string; warehouseId?: string; serialNumber?: string } = {},
  signal?: AbortSignal,
) {
  return request<{ data: ServerSerialLocation[] }>(
    `/inventory/serials${buildQuery({
      itemId: query.itemId,
      warehouseId: query.warehouseId,
      serialNumber: query.serialNumber,
    })}`,
    { signal },
  );
}

export function getSerialHistory(serialId: string, signal?: AbortSignal) {
  return request<{ data: ServerInventoryMovement[] }>(
    `/inventory/serials/${encodeURIComponent(serialId)}/history`,
    { signal },
  );
}

export function getInventoryReorderLevels(
  query: { warehouseId?: string; itemId?: string } = {},
  signal?: AbortSignal,
) {
  return request<{ data: ServerReorderLevel[] }>(
    `/inventory/reorder-levels${buildQuery({ warehouseId: query.warehouseId, itemId: query.itemId })}`,
    { signal },
  );
}

export function upsertInventoryReorderLevel(input: {
  warehouseId: string;
  itemId: string;
  minimumQuantity: number | string;
  version?: number;
}) {
  return request<{ data: ServerReorderLevel }>('/inventory/reorder-levels', {
    method: 'PUT',
    body: JSON.stringify(
      compactPayload({
        warehouseId: input.warehouseId,
        itemId: input.itemId,
        minimumQuantity: String(input.minimumQuantity),
        version: input.version,
      }),
    ),
  });
}

export function getCustomerStock(leadId: string, itemId?: string, signal?: AbortSignal) {
  return request<{ data: ServerCustomerStockLine[] }>(
    `/inventory/customer-stock/${encodeURIComponent(leadId)}${buildQuery({ itemId })}`,
    { signal },
  );
}

// ─── Inventory Movements & Lifecycle ──────────────────────────────────────────

export function listInventoryLedger(
  query: {
    page?: number;
    pageSize?: number;
    itemId?: string;
    warehouseId?: string;
    movementType?: string;
    status?: string;
    fromDate?: string;
    toDate?: string;
    search?: string;
  } = {},
  signal?: AbortSignal,
) {
  return request<{
    data: ServerInventoryMovement[];
    meta: { page: number; pageSize: number; total: number };
  }>(
    `/inventory/ledger${buildQuery({
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 200,
      itemId: query.itemId,
      warehouseId: query.warehouseId,
      movementType: query.movementType,
      status: query.status,
      fromDate: query.fromDate,
      toDate: query.toDate,
      search: query.search,
    })}`,
    { signal },
  );
}

export function getInventoryMovement(id: string, signal?: AbortSignal) {
  return request<{ data: ServerInventoryMovement }>(`/inventory/movements/${encodeURIComponent(id)}`, { signal });
}

export function createMaterialRequest(input: {
  warehouseId: string;
  leadId: string;
  purpose?: string;
  lines: ServerInventoryLine[];
  notes?: string;
}) {
  return request<{ data: ServerInventoryMovement }>('/inventory/material-requests', {
    method: 'POST',
    body: JSON.stringify(
      compactPayload({
        warehouseId: input.warehouseId,
        leadId: input.leadId,
        purpose: input.purpose,
        lines: sanitizeInventoryLines(input.lines),
        notes: input.notes,
      }),
    ),
  });
}

export function createGoodsReceipt(input: {
  warehouseId: string;
  vendorId: string;
  supplierReference?: string;
  receivedDate: string;
  lines: ServerInventoryLine[];
  attachmentIds?: string[];
  notes?: string;
}) {
  return request<{ data: ServerInventoryMovement }>('/inventory/receipts', {
    method: 'POST',
    body: JSON.stringify(
      compactPayload({
        warehouseId: input.warehouseId,
        vendorId: input.vendorId,
        supplierReference: input.supplierReference,
        receivedDate: input.receivedDate,
        lines: sanitizeInventoryLines(input.lines),
        attachmentIds: input.attachmentIds && input.attachmentIds.length > 0 ? input.attachmentIds : undefined,
        notes: input.notes,
      }),
    ),
  });
}

export function createStockTransfer(input: {
  sourceWarehouseId: string;
  destinationWarehouseId: string;
  lines: ServerInventoryLine[];
  reason?: string;
}) {
  return request<{ data: ServerInventoryMovement }>('/inventory/transfers', {
    method: 'POST',
    body: JSON.stringify(
      compactPayload({
        sourceWarehouseId: input.sourceWarehouseId,
        destinationWarehouseId: input.destinationWarehouseId,
        lines: sanitizeInventoryLines(input.lines),
        reason: input.reason,
      }),
    ),
  });
}

export function createStockAdjustment(input: {
  warehouseId: string;
  lines: ServerInventoryLine[];
  reason: string;
}) {
  return request<{ data: ServerInventoryMovement }>('/inventory/adjustments', {
    method: 'POST',
    body: JSON.stringify({
      warehouseId: input.warehouseId,
      lines: sanitizeInventoryLines(input.lines),
      reason: input.reason.trim(),
    }),
  });
}

export function createOpeningBalance(input: {
  warehouseId: string;
  lines: ServerInventoryLine[];
  effectiveDate: string;
  reason: string;
}) {
  return request<{ data: ServerInventoryMovement }>('/inventory/opening-balances', {
    method: 'POST',
    body: JSON.stringify({
      warehouseId: input.warehouseId,
      lines: sanitizeInventoryLines(input.lines),
      effectiveDate: input.effectiveDate,
      reason: input.reason.trim(),
    }),
  });
}

export function createMaterialReturn(input: {
  issueId: string;
  warehouseId: string;
  lines: ServerInventoryLine[];
  reason?: string;
  attachmentIds?: string[];
}) {
  return request<{ data: ServerInventoryMovement }>('/inventory/returns', {
    method: 'POST',
    body: JSON.stringify(
      compactPayload({
        issueId: input.issueId,
        warehouseId: input.warehouseId,
        lines: sanitizeInventoryLines(input.lines),
        reason: input.reason,
        attachmentIds: input.attachmentIds && input.attachmentIds.length > 0 ? input.attachmentIds : undefined,
      }),
    ),
  });
}

export function approveInventoryMovement(id: string, version: number, note?: string) {
  return request<{ data: ServerInventoryMovement }>(
    `/inventory/movements/${encodeURIComponent(id)}/approve`,
    {
      method: 'POST',
      body: JSON.stringify(compactPayload({ version, note })),
    },
  );
}

export function rejectInventoryMovement(id: string, reason: string, version: number) {
  return request<{ data: ServerInventoryMovement }>(
    `/inventory/movements/${encodeURIComponent(id)}/reject`,
    {
      method: 'POST',
      body: JSON.stringify({ reason: reason.trim(), version }),
    },
  );
}

export function cancelInventoryMovement(id: string, version: number, reason?: string) {
  return request<{ data: ServerInventoryMovement }>(
    `/inventory/movements/${encodeURIComponent(id)}/cancel`,
    {
      method: 'POST',
      body: JSON.stringify(compactPayload({ version, reason })),
    },
  );
}

export function dispatchInventoryMovement(
  id: string,
  input: {
    vehicleNumber: string;
    driverName: string;
    driverPhone?: string;
    ewayBillNumber?: string;
    serialSelections?: Record<string, string[]>;
    version: number;
  },
) {
  return request<{ data: ServerInventoryMovement }>(
    `/inventory/movements/${encodeURIComponent(id)}/dispatch`,
    {
      method: 'POST',
      body: JSON.stringify(
        compactPayload({
          vehicleNumber: input.vehicleNumber,
          driverName: input.driverName,
          driverPhone: input.driverPhone,
          ewayBillNumber: input.ewayBillNumber,
          serialSelections:
            input.serialSelections && Object.keys(input.serialSelections).length > 0
              ? input.serialSelections
              : undefined,
          version: input.version,
        }),
      ),
    },
  );
}

export function deliverInventoryMovement(
  id: string,
  input: {
    receiverName: string;
    receiverPhone?: string;
    photoFileId?: string;
    signatureFileId?: string;
    latitude?: number | string;
    longitude?: number | string;
    version: number;
  },
) {
  return request<{ data: ServerInventoryMovement }>(
    `/inventory/movements/${encodeURIComponent(id)}/deliver`,
    {
      method: 'POST',
      body: JSON.stringify(
        compactPayload({
          receiverName: input.receiverName,
          receiverPhone: input.receiverPhone,
          photoFileId: input.photoFileId,
          signatureFileId: input.signatureFileId,
          latitude: input.latitude != null ? String(input.latitude) : undefined,
          longitude: input.longitude != null ? String(input.longitude) : undefined,
          version: input.version,
        }),
      ),
    },
  );
}

export function getMovementChallan(id: string, signal?: AbortSignal) {
  return request<{ data: { id: string; resultFileId?: string } }>(
    `/inventory/movements/${encodeURIComponent(id)}/challan`,
    { signal },
  );
}

export function exportInventory(format: 'csv' | 'xlsx' | 'pdf' = 'csv') {
  return request<{ data: { id: string; resultFileId?: string } }>('/inventory/export', {
    method: 'POST',
    body: JSON.stringify({ format }),
  });
}

// ─── Lookups ──────────────────────────────────────────────────────────────────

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

export async function getInventoryLookups(
  permissions: ModulePermission[],
  roleKey: string,
  signal?: AbortSignal,
): Promise<InventoryLookups> {
  const canItems = hasModuleAccess(permissions, roleKey, 'items');
  const canWarehouses = hasModuleAccess(permissions, roleKey, 'warehouses');
  const canMasters = hasModuleAccess(permissions, roleKey, 'masters');
  const canVendors = hasModuleAccess(permissions, roleKey, 'vendors');
  const canLeads = hasModuleAccess(permissions, roleKey, 'leads');
  const canToday = hasModuleAccess(permissions, roleKey, 'today');

  const [
    items,
    warehousesRes,
    categories,
    subcategories,
    units,
    taxRates,
    movementReasons,
    vendorsRes,
    leadsRes,
    todayRes,
  ] = await Promise.all([
    canItems ? listAllItems(signal).catch(() => [] as ServerItem[]) : Promise.resolve([] as ServerItem[]),
    canWarehouses
      ? listWarehouses({ page: 1, pageSize: 100 }, signal).catch(() => ({ data: [] as ServerWarehouse[] }))
      : Promise.resolve({ data: [] as ServerWarehouse[] }),
    safeMaster('item-categories', canMasters, signal),
    safeMaster('item-subcategories', canMasters, signal),
    safeMaster('units', canMasters, signal),
    safeMaster('tax-rates', canMasters, signal),
    safeMaster('movement-reasons', canMasters, signal),
    canVendors
      ? listVendors({ page: 1, pageSize: 200 }, signal).catch(() => ({ data: [] as ServerVendor[] }))
      : Promise.resolve({ data: [] as ServerVendor[] }),
    canLeads
      ? listLeads('', '', 1, signal, { pageSize: 100 }).catch(() => ({ data: [] as ServerLead[] }))
      : Promise.resolve({ data: [] as ServerLead[] }),
    canToday ? getToday(signal).catch(() => null) : Promise.resolve(null),
  ]);

  const mergedCategories =
    categories.length > 0
      ? categories
      : (((todayRes?.data as unknown as Record<string, unknown>)?.categories || []) as MasterRecord[]);
  const mergedSubcategories =
    subcategories.length > 0
      ? subcategories
      : (((todayRes?.data as unknown as Record<string, unknown>)?.subcategories || []) as MasterRecord[]);
  const mergedUnits =
    units.length > 0
      ? units
      : (((todayRes?.data as unknown as Record<string, unknown>)?.units || []) as MasterRecord[]);

  return {
    items: items.length > 0 ? items : ((todayRes?.data?.items || []) as ServerItem[]),
    warehouses: warehousesRes.data || [],
    categories: mergedCategories,
    subcategories: mergedSubcategories,
    units: mergedUnits,
    taxRates,
    movementReasons,
    vendors: vendorsRes.data || [],
    leads: leadsRes.data || [],
  };
}

// ─── Serial Validation & Warehouse Movement Reconciliation ────────────────────

export function parseSerialNumbersInput(raw: string): string[] {
  const tokens = String(raw || '')
    .split(/[\s,;]+/)
    .map(s => s.trim().toUpperCase())
    .filter(Boolean);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of tokens) {
    if (!seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
  }
  return out;
}

export function validateSerialNumbersForLine(params: {
  serialTracked?: boolean;
  quantity: number;
  serials: string[];
  availableSourceSerials?: string[];
  requireFromSource?: boolean;
}): string | null {
  if (!params.serialTracked) return null;
  const need = Math.abs(Number(params.quantity) || 0);
  if (!Number.isInteger(need) || need <= 0) {
    return 'Serial-tracked items require a whole-number quantity.';
  }
  const normalized = params.serials.map(s => s.trim().toUpperCase()).filter(Boolean);
  if (normalized.length !== need) {
    return `Enter exactly ${need} unique serial number${need === 1 ? '' : 's'} (got ${normalized.length}).`;
  }
  const uniqueSet = new Set(normalized);
  if (uniqueSet.size !== need) {
    return `Duplicate serial numbers detected — enter ${need} unique serial number${need === 1 ? '' : 's'}.`;
  }
  if (params.requireFromSource && params.availableSourceSerials) {
    const avail = new Set(params.availableSourceSerials.map(s => s.toUpperCase()));
    const missing = normalized.filter(s => !avail.has(s));
    if (missing.length > 0) {
      return `Serial(s) not in source warehouse stock: ${missing.join(', ')}`;
    }
  }
  return null;
}

export type ReconciledMovementEntry = {
  movementId: string;
  code: string;
  type: string;
  status: string;
  deltaOnHand: number;
  deltaReserved: number;
  deltaInTransit: number;
  dateLabel: string;
  note: string;
  serialNumbers: string[];
};

export type ReconciledWarehouseStock = {
  itemId: string;
  warehouseId: string | null;
  opening: number;
  receipts: number;
  returns: number;
  adjustments: number;
  transfersIn: number;
  transfersOut: number;
  dispatched: number;
  delivered: number;
  onHand: number;
  reserved: number;
  available: number;
  inTransit: number;
  pendingIn: number;
  pendingOut: number;
  entries: ReconciledMovementEntry[];
};

const roundQty = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;

/**
 * Computes exact per-warehouse stock totals from ledger movements using the exact same
 * rules as backend `inventory.service.ts` `stock()`.
 */
export function reconcileWarehouseStock(
  movements: ServerInventoryMovement[],
  itemId: string,
  warehouseId?: string,
): ReconciledWarehouseStock {
  let opening = 0;
  let receipts = 0;
  let returns = 0;
  let adjustments = 0;
  let transfersIn = 0;
  let transfersOut = 0;
  let dispatched = 0;
  let delivered = 0;
  let reserved = 0;
  let inTransit = 0;
  let pendingIn = 0;
  let pendingOut = 0;
  const entries: ReconciledMovementEntry[] = [];

  const sorted = [...movements].sort((a, b) =>
    String(a.effectiveAt || a.createdAt || '').localeCompare(String(b.effectiveAt || b.createdAt || '')),
  );

  for (const m of sorted) {
    for (const line of m.lines || []) {
      if (line.itemId !== itemId) continue;
      const q = Number(line.quantity) || 0;
      const whMatch = !warehouseId || m.warehouseId === warehouseId;
      let dOn = 0;
      let dRes = 0;
      let dTr = 0;

      if (m.status === 'posted') {
        if (m.type === 'open' && whMatch) {
          opening = roundQty(opening + q);
          dOn = roundQty(dOn + q);
        } else if (m.type === 'grn' && whMatch) {
          receipts = roundQty(receipts + q);
          dOn = roundQty(dOn + q);
        } else if (m.type === 'ret' && whMatch) {
          returns = roundQty(returns + q);
          dOn = roundQty(dOn + q);
        } else if (m.type === 'adj' && whMatch) {
          adjustments = roundQty(adjustments + q);
          dOn = roundQty(dOn + q);
        } else if (m.type === 'xfer') {
          if (warehouseId) {
            if (m.sourceWarehouseId === warehouseId) {
              transfersOut = roundQty(transfersOut + q);
              dOn = roundQty(dOn - q);
            }
            if (m.destinationWarehouseId === warehouseId) {
              transfersIn = roundQty(transfersIn + q);
              dOn = roundQty(dOn + q);
            }
          }
        }
      } else if (m.type === 'issue' && whMatch) {
        if (m.status === 'approved') {
          reserved = roundQty(reserved + q);
          dRes = roundQty(dRes + q);
        } else if (m.status === 'dispatched') {
          dispatched = roundQty(dispatched + q);
          inTransit = roundQty(inTransit + q);
          dOn = roundQty(dOn - q);
          dTr = roundQty(dTr + q);
        } else if (m.status === 'delivered') {
          delivered = roundQty(delivered + q);
          dOn = roundQty(dOn - q);
        } else if (m.status === 'requested') {
          pendingOut = roundQty(pendingOut + q);
        }
      } else if (m.status === 'pending') {
        if (['open', 'grn', 'ret'].includes(m.type) && whMatch) {
          pendingIn = roundQty(pendingIn + q);
        } else if (m.type === 'adj' && whMatch) {
          if (q >= 0) pendingIn = roundQty(pendingIn + q);
          else pendingOut = roundQty(pendingOut + Math.abs(q));
        } else if (m.type === 'xfer') {
          if (!warehouseId || m.sourceWarehouseId === warehouseId) {
            pendingOut = roundQty(pendingOut + q);
          }
          if (!warehouseId || m.destinationWarehouseId === warehouseId) {
            pendingIn = roundQty(pendingIn + q);
          }
        }
      }

      const relevantToWh =
        m.type === 'xfer'
          ? !warehouseId || m.sourceWarehouseId === warehouseId || m.destinationWarehouseId === warehouseId
          : whMatch;

      if (relevantToWh) {
        entries.push({
          movementId: m.id,
          code: m.code || m.id.slice(0, 8),
          type: m.type,
          status: m.status,
          deltaOnHand: dOn,
          deltaReserved: dRes,
          deltaInTransit: dTr,
          dateLabel: String(m.effectiveAt || m.createdAt || '').slice(0, 10),
          note: m.purpose || m.reason || m.notes || m.type.toUpperCase(),
          serialNumbers: line.serialNumbers || [],
        });
      }
    }
  }

  const onHand = roundQty(opening + receipts + returns + adjustments + transfersIn - transfersOut - dispatched - delivered);
  const available = roundQty(onHand - reserved);

  return {
    itemId,
    warehouseId: warehouseId || null,
    opening,
    receipts,
    returns,
    adjustments,
    transfersIn,
    transfersOut,
    dispatched,
    delivered,
    onHand,
    reserved,
    available,
    inTransit,
    pendingIn,
    pendingOut,
    entries: entries.reverse(),
  };
}
