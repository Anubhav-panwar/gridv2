import { request } from '../lib/api';

export type LeadOption = { id: string; code?: string | null; name?: string; active?: boolean };
export type LeadOptions = { 'lead-types': LeadOption[]; 'lead-sources': LeadOption[]; 'lead-stages': LeadOption[]; [key: string]: LeadOption[] };
export type ServerLead = { id: string; code?: string | null; companyName: string; leadTypeId: string; sourceId: string; stageId?: string; city?: string; address?: string; contactName?: string; designation?: string; phone?: string; email?: string; score?: number; priorityBand?: string; followUpDate?: string; version: number };
export type LeadPage = { data: ServerLead[]; meta: { page: number; pageSize: number; total: number } };
export type LeadSummary = { total: number; open: number; highPriority: number; followUpsDue: number };
export const getLeadOptions = (signal?: AbortSignal) => request<{ data: LeadOptions }>('/leads/form-options', { signal });
export const listLeads = (leadTypeId: string, search: string, page: number, signal?: AbortSignal) => request<LeadPage>(`/leads?leadTypeId=${encodeURIComponent(leadTypeId)}&search=${encodeURIComponent(search)}&page=${page}&pageSize=25&sortBy=companyName&sortOrder=asc`, { signal });
export const getLeadSummary = (leadTypeId: string, search: string, signal?: AbortSignal) => request<{ data: LeadSummary }>(`/leads/summary?leadTypeId=${encodeURIComponent(leadTypeId)}&search=${encodeURIComponent(search)}`, { signal });
export const getLead = (id: string, signal?: AbortSignal) => request<{ data: ServerLead }>(`/leads/${encodeURIComponent(id)}`, { signal });
