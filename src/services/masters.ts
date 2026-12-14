import { request } from '../lib/api';

export type MasterRecord = { id: string; name?: string; code?: string | null; active?: boolean; [key: string]: unknown };
export type MasterPage = { data: MasterRecord[]; meta: { page: number; pageSize: number; total: number } };
export const getMasterTypes = (signal?: AbortSignal) => request<{ data: Record<string, string> }>('/masters/types', { signal });
export const getMasterRecords = (type: string, query: string, page: number, signal?: AbortSignal) => request<MasterPage>(`/masters/${encodeURIComponent(type)}?page=${page}&pageSize=50&search=${encodeURIComponent(query)}`, { signal });
