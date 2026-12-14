import { request } from '../lib/api';

export type ServerTask = { id: string; title: string; description?: string; status: string; priorityId: string; dueDate: string; assigneeIds: string[]; version: number; createdAt?: string };
export type TaskPage = { data: ServerTask[]; meta: { page: number; pageSize: number; total: number } };
export type TaskInput = { title: string; description?: string; priorityId: string; dueDate: string; assigneeIds: string[] };
export type EmployeeOption = { id: string; fullName: string };
export const listTasks = (status: string, search: string, page: number, signal?: AbortSignal) => request<TaskPage>(`/tasks?status=${encodeURIComponent(status)}&search=${encodeURIComponent(search)}&page=${page}&pageSize=25&sortBy=dueDate&sortOrder=asc`, { signal });
export const getTask = (id: string, signal?: AbortSignal) => request<{ data: ServerTask }>(`/tasks/${encodeURIComponent(id)}`, { signal });
export const createTask = (input: TaskInput) => request<{ data: ServerTask }>('/tasks', { method: 'POST', body: JSON.stringify(input) });
export const updateTaskStatus = (id: string, statusId: string, version: number) => request<{ data: ServerTask }>(`/tasks/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ statusId, version }) });
export const listEmployees = (signal?: AbortSignal) => request<{ data: EmployeeOption[]; meta: { total: number } }>('/employees?pageSize=200', { signal });
