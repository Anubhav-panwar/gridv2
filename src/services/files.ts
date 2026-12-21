import { request } from '../lib/api';

export type ServerFile = {
  id: string;
  name?: string;
  contentType?: string;
  sizeBytes?: number;
  url?: string;
  downloadUrl?: string;
  uploadedBy?: string;
  createdAt?: string;
};

export type TrashRecord = {
  id: string;
  kind: string;
  code?: string | null;
  name?: string | null;
  companyName?: string | null;
  title?: string | null;
  deletedAt?: string;
  deletedBy?: string;
  version: number;
};

export type TrashPage = {
  data: TrashRecord[];
  meta: { page: number; pageSize: number; total: number };
};

// ─── Files ────────────────────────────────────────────────────────────────────

export const getFile = (fileId: string, signal?: AbortSignal) =>
  request<{ data: ServerFile }>(`/files/${encodeURIComponent(fileId)}`, { signal });

export const uploadFile = (formData: FormData) =>
  request<{ data: ServerFile }>('/files', {
    method: 'POST',
    body: formData,
  });

export const deleteFile = (fileId: string) =>
  request<{ data: { id: string } }>(`/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
  });

// ─── Trash ────────────────────────────────────────────────────────────────────

export const listTrash = (kind: string, page = 1, signal?: AbortSignal) => {
  const params = new URLSearchParams({ kind, page: String(page), pageSize: '50' });
  return request<TrashPage>(`/trash?${params.toString()}`, { signal });
};

export const restoreFromTrash = (id: string, version?: number) =>
  request<{ data: TrashRecord }>(`/trash/${encodeURIComponent(id)}/restore`, {
    method: 'POST',
    body: JSON.stringify(version != null ? { version } : {}),
  });

export const permanentlyDelete = (id: string, version?: number) =>
  request<{ data: { id: string } }>(
    `/trash/${encodeURIComponent(id)}${version != null ? `?version=${encodeURIComponent(String(version))}` : ''}`,
    { method: 'DELETE' },
  );
