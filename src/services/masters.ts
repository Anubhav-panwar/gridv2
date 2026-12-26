import { request } from '../lib/api';

export type MasterRecord = {
  id: string;
  name?: string;
  code?: string | null;
  active?: boolean;
  sortOrder?: number;
  version?: number;
  plantTypeId?: string;
  equipmentTypeId?: string;
  lpgConversionFactor?: number | string | null;
  co2Factor?: number | string | null;
  capacityKg?: number | string | null;
  unitId?: string | null;
  density?: number | string | null;
  dimension?: string | null;
  followUpDays?: number | string | null;
  scorePoints?: number | string | null;
  [key: string]: unknown;
};

export type MasterPage = {
  data: MasterRecord[];
  meta: { page: number; pageSize: number; total: number };
};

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
  return rows;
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
