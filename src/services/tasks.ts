import { ApiError, request } from '../lib/api';
import { hasModuleAccess, type ModulePermission } from '../auth/roles';
import { getMasterRecords, type MasterRecord } from './masters';
import { getToday } from './dashboard';
import { getLeadOptions, listAllSegmentLeads, type LeadOptions, type ServerLead } from './leads';

export type ServerTask = {
  id: string;
  code?: string | null;
  taskTypeId?: string | null;
  title: string;
  description?: string | null;
  status: string;
  priorityId: string;
  priorityBand?: string | null;
  dueDate: string;
  leadId?: string | null;
  followUpOf?: string | null;
  ownerId?: string | null;
  assigneeIds: string[];
  attachmentIds?: string[];
  readReceipts?: Array<{ readerId: string; userId?: string; employeeId?: string; readerName?: string; roleCode?: string; readAt: string }>;
  completedAt?: string | null;
  completedBy?: string | null;
  createdBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
  version: number;
};

export type TaskPage = {
  data: ServerTask[];
  meta: { page: number; pageSize: number; total: number };
};

export type TaskInput = {
  taskTypeId?: string;
  title: string;
  description?: string;
  priorityId: string;
  dueDate: string;
  assigneeIds: string[];
  leadId?: string;
  attachmentIds?: string[];
};

export type TaskPatchInput = Partial<TaskInput> & { version: number };

export type EmployeeOption = {
  id: string;
  fullName: string;
  roleCode?: string;
  officeId?: string | null;
};

export type TaskSummaryCounts = {
  total: number;
  done: number;
  open: number;
};

export type TaskReferenceLookups = {
  priorities: MasterRecord[];
  statuses: MasterRecord[];
  taskTypes: MasterRecord[];
  visitOutcomes: MasterRecord[];
  nextStepTypes: MasterRecord[];
  employees: EmployeeOption[];
  leads: ServerLead[];
  leadOptions?: LeadOptions;
  todayDate: string;
};

export const listTasks = (status: string, search: string, page: number, signal?: AbortSignal) => {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: '25',
    sortBy: 'dueDate',
    sortOrder: 'asc',
  });
  if (status) params.set('status', status);
  if (search) params.set('search', search);
  return request<TaskPage>(`/tasks?${params.toString()}`, { signal });
};

export async function listAllTasks(
  filters: { status?: string; search?: string; assigneeId?: string; priorityId?: string; leadId?: string } = {},
  signal?: AbortSignal,
  maxPages = 5,
): Promise<{ data: ServerTask[]; total: number }> {
  const collectPage = async (page: number) => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: '200',
      sortBy: 'dueDate',
      sortOrder: 'asc',
    });
    if (filters.status) params.set('status', filters.status);
    if (filters.search) params.set('search', filters.search);
    if (filters.assigneeId) params.set('assigneeId', filters.assigneeId);
    if (filters.priorityId) params.set('priorityId', filters.priorityId);
    if (filters.leadId) params.set('leadId', filters.leadId);
    return request<TaskPage>(`/tasks?${params.toString()}`, { signal });
  };

  const first = await collectPage(1);
  const rows = [...first.data];
  const total = first.meta?.total ?? rows.length;
  let page = 2;
  while (rows.length < total && page <= maxPages) {
    const next = await collectPage(page);
    if (!next.data.length) break;
    rows.push(...next.data);
    page++;
  }
  return { data: rows, total };
}

export const getTaskSummary = (
  filters: { assigneeId?: string; priorityId?: string; statusId?: string; leadId?: string } = {},
  signal?: AbortSignal,
) => {
  const params = new URLSearchParams();
  if (filters.assigneeId) params.set('assigneeId', filters.assigneeId);
  if (filters.priorityId) params.set('priorityId', filters.priorityId);
  if (filters.statusId) params.set('statusId', filters.statusId);
  if (filters.leadId) params.set('leadId', filters.leadId);
  const qs = params.toString();
  return request<{ data: TaskSummaryCounts }>(`/tasks/summary${qs ? `?${qs}` : ''}`, { signal });
};

export const getTask = (id: string, signal?: AbortSignal) =>
  request<{ data: ServerTask }>(`/tasks/${encodeURIComponent(id)}`, { signal });

export const markTaskRead = (id: string) =>
  request<{ data: ServerTask }>(`/tasks/${encodeURIComponent(id)}/read`, { method: 'POST' });

export const createTask = (input: TaskInput) =>
  request<{ data: ServerTask }>('/tasks', { method: 'POST', body: JSON.stringify(input) });

export const updateTask = (id: string, input: TaskPatchInput) =>
  request<{ data: ServerTask }>(`/tasks/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });

export const deleteTask = (id: string, version: number) =>
  request<{ data: { id: string } }>(
    `/tasks/${encodeURIComponent(id)}?version=${encodeURIComponent(String(version))}`,
    { method: 'DELETE' },
  );

export const updateTaskStatus = (id: string, statusId: string, version: number, note?: string) =>
  request<{ data: ServerTask }>(`/tasks/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify(note ? { statusId, note, version } : { statusId, version }),
  });

export const updateTaskAssignees = (id: string, assigneeIds: string[], version: number) =>
  request<{ data: ServerTask }>(`/tasks/${encodeURIComponent(id)}/assignees`, {
    method: 'PUT',
    body: JSON.stringify({ assigneeIds, version }),
  });

export const updateTaskDueDate = (id: string, dueDate: string, version: number, reason?: string) =>
  request<{ data: ServerTask }>(`/tasks/${encodeURIComponent(id)}/due-date`, {
    method: 'PATCH',
    body: JSON.stringify(reason ? { dueDate, reason, version } : { dueDate, version }),
  });

export const completeTask = (id: string, version: number, note?: string) =>
  request<{ data: ServerTask }>(`/tasks/${encodeURIComponent(id)}/complete`, {
    method: 'POST',
    body: JSON.stringify(note ? { version, note } : { version }),
  });

export const listCrossLeadFollowUps = (
  filters: { page?: number; pageSize?: number; ownerId?: string; leadId?: string; overdueOnly?: boolean } = {},
  signal?: AbortSignal,
) => {
  const params = new URLSearchParams({
    page: String(filters.page ?? 1),
    pageSize: String(filters.pageSize ?? 200),
  });
  if (filters.ownerId) params.set('ownerId', filters.ownerId);
  if (filters.leadId) params.set('leadId', filters.leadId);
  if (filters.overdueOnly) params.set('overdueOnly', 'true');
  return request<TaskPage>(`/follow-ups?${params.toString()}`, { signal });
};

export const listEmployees = (signal?: AbortSignal) =>
  request<{ data: EmployeeOption[]; meta: { total: number } }>('/employees?pageSize=200', { signal });

async function safeMaster(type: string, allowed: boolean, signal?: AbortSignal): Promise<MasterRecord[]> {
  if (!allowed) return [];
  try {
    const res = await getMasterRecords(type, '', 1, signal);
    return (res.data || []).filter(x => x.active !== false);
  } catch (err) {
    if (err instanceof ApiError && err.status === 403) return [];
    return [];
  }
}

export async function getTaskReferenceLookups(
  permissions: ModulePermission[],
  roleKey: string,
  signal?: AbortSignal,
): Promise<TaskReferenceLookups> {
  const canMasters = hasModuleAccess(permissions, roleKey, 'masters');
  const canEmployees = hasModuleAccess(permissions, roleKey, 'employees');
  const canToday = hasModuleAccess(permissions, roleKey, 'today');
  const canLeads = hasModuleAccess(permissions, roleKey, 'leads');

  const [priorities, statuses, taskTypes, visitOutcomes, nextStepTypes, empRes, todayRes, leadOptionsRes, leadsRes] =
    await Promise.all([
      safeMaster('task-priorities', canMasters, signal),
      safeMaster('task-statuses', canMasters, signal),
      safeMaster('task-types', canMasters, signal),
      safeMaster('visit-outcomes', canMasters, signal),
      safeMaster('next-step-types', canMasters, signal),
      canEmployees
        ? listEmployees(signal).catch(() => ({ data: [] as EmployeeOption[], meta: { total: 0 } }))
        : Promise.resolve({ data: [] as EmployeeOption[], meta: { total: 0 } }),
      canToday ? getToday(signal).catch(() => null) : Promise.resolve(null),
      canLeads ? getLeadOptions(signal).catch(() => null) : Promise.resolve(null),
      canLeads ? listAllSegmentLeads('', signal).catch(() => ({ data: [] as ServerLead[], total: 0 })) : Promise.resolve({ data: [] as ServerLead[], total: 0 }),
    ]);

  const mergedPriorities =
    priorities.length > 0
      ? priorities
      : ((todayRes?.data?.priorities || []) as MasterRecord[]);
  const employees =
    empRes.data && empRes.data.length > 0
      ? empRes.data
      : ((todayRes?.data?.employees || []) as EmployeeOption[]);
  const leads =
    leadsRes.data && leadsRes.data.length > 0
      ? leadsRes.data
      : ((todayRes?.data?.leadRows || []) as unknown as ServerLead[]);

  return {
    priorities: mergedPriorities,
    statuses,
    taskTypes,
    visitOutcomes,
    nextStepTypes,
    employees,
    leads,
    leadOptions: leadOptionsRes?.data,
    todayDate: todayRes?.data?.date || new Date().toISOString().slice(0, 10),
  };
}

// ─── Pure UI & Filtering Helpers ──────────────────────────────────────────────

export function normalizeTaskStatusCol(status?: string | null): 'todo' | 'week' | 'prog' | 'done' {
  const s = String(status || 'todo').toLowerCase().trim();
  if (s === 'done' || s === 'completed' || s === 'closed') return 'done';
  if (s === 'prog' || s === 'in_progress' || s === 'in-progress' || s === 'in progress') return 'prog';
  if (s === 'week' || s === 'this_week' || s === 'this-week' || s === 'this week') return 'week';
  return 'todo';
}

export function normalizePriorityName(name?: string | null): 'Urgent' | 'High' | 'Medium' | 'Low' {
  const s = String(name || 'Medium').toLowerCase();
  if (/urgent|critical/.test(s)) return 'Urgent';
  if (/high/.test(s)) return 'High';
  if (/low/.test(s)) return 'Low';
  return 'Medium';
}

export function taskAgeDaysFrom(createdAt?: string | null, todayIso = new Date().toISOString().slice(0, 10)): number {
  if (!createdAt) return 0;
  const created = createdAt.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(created)) return 0;
  const [y1, m1, d1] = created.split('-').map(Number);
  const [y2, m2, d2] = todayIso.split('-').map(Number);
  return Math.max(
    0,
    Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000),
  );
}
