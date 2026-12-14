import { request } from '../lib/api';

export type EmployeeProfile = { id: string; fullName?: string; workEmail?: string; phone?: string; officeId?: string; departmentId?: string; designationId?: string; roleCode?: string };
export type SearchRecord = { id: string; kind: string; code?: string | null; name?: string; fullName?: string; companyName?: string; title?: string; status?: string };
export type SearchPage = { data: SearchRecord[]; meta: { page: number; pageSize: number; total: number } };
export const getEmployeeProfile = (id: string, signal?: AbortSignal) => request<{ data: EmployeeProfile }>(`/employees/${encodeURIComponent(id)}/profile`, { signal });
export const searchRecords = (query: string, page: number, signal?: AbortSignal) => request<SearchPage>(`/search?q=${encodeURIComponent(query)}&page=${page}&pageSize=50`, { signal });
