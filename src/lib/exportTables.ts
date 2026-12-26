import { Alert, Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { printToFileAsync } from 'expo-print';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { API_BASE, getBearerTokenSync } from '../lib/api';
import { csvDocument, printDocument, workbook, type Table } from '../v101/documents';

export type ExportFormat = 'pdf' | 'xlsx' | 'csv';

const MIME_BY_FORMAT: Record<ExportFormat, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
};

export function sanitizeExportBaseName(raw: string): string {
  const slug = String(raw || 'Report').replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '').slice(0, 64);
  return slug.startsWith('Grid_') ? slug : `Grid_${slug || 'Report'}`;
}

export async function saveAndShareBytes(
  bytes: Uint8Array | string,
  fileName: string,
  mimeType: string,
  dialogTitle: string,
): Promise<string | null> {
  if (Platform.OS === 'web') {
    const payload = typeof bytes === 'string' ? bytes : new Uint8Array(bytes).buffer;
    const blob = new Blob([payload], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return fileName;
  }

  if (!(await isAvailableAsync())) {
    throw new Error('File sharing is unavailable on this device.');
  }
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]+/g, '_');
  const file = new File(Paths.cache, safeName);
  file.create({ overwrite: true });
  file.write(bytes);
  await shareAsync(file.uri, { mimeType, dialogTitle });
  return file.uri;
}

export async function exportTables(
  tables: Table[],
  format: ExportFormat,
  customFileNameBase?: string,
): Promise<string | null> {
  try {
    if (!tables.length) throw new Error('Nothing to export.');
    const baseName = sanitizeExportBaseName(customFileNameBase || tables[0].title);
    const mimeType = MIME_BY_FORMAT[format];

    if (Platform.OS === 'web' && format === 'pdf') {
      const win = window.open('', '_blank');
      if (!win) throw new Error('Allow pop-ups for print preview.');
      win.document.write(printDocument(tables));
      win.document.close();
      win.print();
      return `${baseName}.pdf`;
    }

    if (format === 'pdf') {
      if (!(await isAvailableAsync())) throw new Error('File sharing is unavailable on this device.');
      const { uri } = await printToFileAsync({ html: printDocument(tables) });
      let shareUri = uri;
      try {
        const file = new File(Paths.cache, `${baseName}_${Date.now()}.pdf`);
        new File(uri).move(file);
        shareUri = file.uri;
      } catch {
        // expo-print output paths on Android Expo Go may deny File.move permission;
        // expo-sharing shares the generated PDF URI directly.
      }
      await shareAsync(shareUri, { mimeType, dialogTitle: tables[0].title });
      return shareUri;
    }

    if (format === 'csv') {
      const csv = csvDocument(tables);
      return await saveAndShareBytes(csv, `${baseName}_${Date.now()}.csv`, mimeType, tables[0].title);
    }

    const bytes = workbook(tables);
    return await saveAndShareBytes(bytes, `${baseName}_${Date.now()}.xlsx`, mimeType, tables[0].title);
  } catch (e) {
    Alert.alert('Unable to export', e instanceof Error ? e.message : 'Please try again.');
    return null;
  }
}

export async function downloadAuthenticatedAnyFile(
  fileId: string,
  fileName: string,
  mimeType: string,
  dialogTitle: string,
): Promise<string | null> {
  const token = getBearerTokenSync();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_BASE}/files/${encodeURIComponent(fileId)}/download`, {
    method: 'GET',
    headers,
    credentials: 'include',
  });
  if (!response.ok) {
    throw new Error(`Unable to download file (${response.status}).`);
  }
  const buffer = await response.arrayBuffer();
  return await saveAndShareBytes(new Uint8Array(buffer), fileName, mimeType, dialogTitle);
}

export async function downloadAuthenticatedFile(
  fileId: string,
  fileName: string,
  format: ExportFormat,
  dialogTitle: string,
): Promise<string | null> {
  const mimeType = MIME_BY_FORMAT[format];
  const ext = `.${format}`;
  const cleanFileName = fileName.toLowerCase().endsWith(ext) ? fileName : `${fileName}${ext}`;
  return await downloadAuthenticatedAnyFile(fileId, cleanFileName, mimeType, dialogTitle);
}

export async function downloadAuthenticatedRouteFile(
  apiPath: string,
  fileName: string,
  mimeType: string,
  dialogTitle: string,
): Promise<string | null> {
  const token = getBearerTokenSync();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;

  const cleanPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const response = await fetch(`${API_BASE}${cleanPath}`, {
    method: 'GET',
    headers,
    credentials: 'include',
  });
  if (!response.ok) {
    throw new Error(`Unable to download file (${response.status}).`);
  }
  const buffer = await response.arrayBuffer();
  return await saveAndShareBytes(new Uint8Array(buffer), fileName, mimeType, dialogTitle);
}
