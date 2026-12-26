import { API_BASE, getBearerTokenSync, request } from '../lib/api';

export type ServerFile = {
  id: string;
  originalName?: string;
  name?: string;
  mimeType?: string;
  contentType?: string;
  sizeBytes?: number;
  purpose?: string;
  entityType?: string;
  entityId?: string;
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

const ALLOWED_EXTENSION_MIME_MAP: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  mpeg: 'audio/mpeg',
  webm: 'audio/webm',
  pdf: 'application/pdf',
  csv: 'text/csv',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
};

export function normalizeUploadMimeType(fileName: string, mimeType?: string): string {
  const cleanMime = String(mimeType || '').trim().toLowerCase();
  if (cleanMime === 'image/jpg') return 'image/jpeg';
  if (cleanMime === 'audio/x-wav' || cleanMime === 'audio/wave' || cleanMime === 'audio/vnd.wave') {
    return 'audio/wav';
  }
  if (cleanMime === 'audio/mp3') return 'audio/mpeg';
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  if (ALLOWED_EXTENSION_MIME_MAP[ext] && (!cleanMime || cleanMime === 'application/octet-stream')) {
    return ALLOWED_EXTENSION_MIME_MAP[ext];
  }
  if (cleanMime && Object.values(ALLOWED_EXTENSION_MIME_MAP).includes(cleanMime)) {
    return cleanMime;
  }
  return ALLOWED_EXTENSION_MIME_MAP[ext] || cleanMime || 'application/octet-stream';
}

export function getFilePreviewSource(fileId: string): {
  uri: string;
  headers?: Record<string, string>;
} {
  const token = getBearerTokenSync();
  return {
    uri: `${API_BASE}/files/${encodeURIComponent(fileId)}/preview`,
    ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
  };
}

// ─── Files ────────────────────────────────────────────────────────────────────

export const getFile = (fileId: string, signal?: AbortSignal) =>
  request<{ data: ServerFile }>(`/files/${encodeURIComponent(fileId)}`, { signal });

export const uploadFile = (formData: FormData) =>
  request<{ data: ServerFile }>('/files', {
    method: 'POST',
    body: formData,
  });

async function readNativeFileBytes(uri: string): Promise<Uint8Array | null> {
  try {
    const fs = await import('expo-file-system');
    if (typeof fs?.File === 'function') {
      const localFile = new fs.File(uri);
      if (typeof localFile.bytes === 'function') {
        const bytes = await localFile.bytes();
        if (bytes instanceof Uint8Array) return bytes;
      }
    }
  } catch {
    // URI may be an Android content:// URI or mock string; try fetch fallback below
  }
  try {
    if (typeof fetch === 'function' && /^(?:content|file|data):/i.test(uri)) {
      const res = await fetch(uri);
      if (res && res.ok && typeof res.arrayBuffer === 'function') {
        return new Uint8Array(await res.arrayBuffer());
      }
    }
  } catch {
    // Fall back to URI part when running in mocked test environments
  }
  return null;
}

export async function buildUploadFormData(input: {
  uri: string;
  name: string;
  mimeType?: string;
  purpose: string;
  entityType?: string;
  entityId?: string;
}): Promise<FormData> {
  const resolvedMime = normalizeUploadMimeType(input.name, input.mimeType);
  const fd = new FormData();
  const isReactNativeFormData = Array.isArray((fd as unknown as { _parts?: unknown[] })._parts);

  if (typeof document !== 'undefined') {
    const res = await fetch(input.uri);
    const blob = await res.blob();
    fd.append('file', blob, input.name);
  } else {
    // Expo SDK 55/58 winter fetch rejects plain `{ uri }` FormData parts (`Unsupported FormDataPart implementation`),
    // requiring an entry with `name`, `type`, and `bytes()` on RN FormData (or a Blob on Web/Node FormData).
    const fileBytes = await readNativeFileBytes(input.uri);
    if (fileBytes) {
      if (!isReactNativeFormData && typeof Blob !== 'undefined') {
        const ab = fileBytes.buffer.slice(
          fileBytes.byteOffset,
          fileBytes.byteOffset + fileBytes.byteLength,
        ) as ArrayBuffer;
        fd.append('file', new Blob([ab], { type: resolvedMime }), input.name);
      } else {
        fd.append('file', {
          name: input.name,
          type: resolvedMime,
          bytes: async () => fileBytes,
        } as unknown as Blob);
      }
    } else {
      fd.append('file', {
        uri: input.uri,
        name: input.name,
        type: resolvedMime,
      } as unknown as Blob);
    }
  }

  fd.append('purpose', input.purpose);
  if (input.entityType) fd.append('entityType', input.entityType);
  if (input.entityId) fd.append('entityId', input.entityId);
  return fd;
}

export async function uploadUploadedFile(input: {
  uri: string;
  name: string;
  mimeType?: string;
  purpose: string;
  entityType?: string;
  entityId?: string;
}) {
  const fd = await buildUploadFormData(input);
  return request<{
    data: { id: string; originalName: string; mimeType: string; sizeBytes: number };
  }>('/files', {
    method: 'POST',
    body: fd,
  });
}

export const deleteFile = (fileId: string) =>
  request<{ data: { id: string } }>(`/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
  });

// ─── Trash ────────────────────────────────────────────────────────────────────

export const listTrash = (kind = 'All', page = 1, signal?: AbortSignal, search?: string) => {
  const params = new URLSearchParams({ page: String(page), pageSize: '50' });
  if (kind && kind !== 'All') params.set('entityType', kind);
  if (search?.trim()) params.set('search', search.trim());
  return request<TrashPage>(`/trash?${params.toString()}`, { signal });
};

export async function listAllTrash(signal?: AbortSignal): Promise<TrashRecord[]> {
  const rows: TrashRecord[] = [];
  let page = 1;
  let total = 0;
  do {
    const res = await request<TrashPage>(`/trash?page=${page}&pageSize=200`, { signal });
    const batch = Array.isArray(res?.data) ? res.data : [];
    rows.push(...batch);
    total = Number(res?.meta?.total ?? rows.length);
    if (!batch.length || rows.length >= total) break;
    page += 1;
  } while (page <= 50);
  return rows.sort(
    (a, b) => Date.parse(b.deletedAt || '0') - Date.parse(a.deletedAt || '0'),
  );
}

export const restoreFromTrash = (id: string, version?: number) =>
  request<{ data: TrashRecord }>(`/trash/${encodeURIComponent(id)}/restore`, {
    method: 'POST',
    body: JSON.stringify(version != null ? { version } : {}),
  });

export const permanentlyDelete = (id: string, version?: number) =>
  request<{ data: { id?: string; purged?: boolean } }>(
    `/trash/${encodeURIComponent(id)}/permanent${version != null ? `?version=${encodeURIComponent(String(version))}` : ''}`,
    { method: 'DELETE' },
  );
