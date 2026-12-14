import { request } from '../lib/api';
import type { V101ReportDef } from './reportsEngine';

export type ReportSource = (definition: V101ReportDef, token: string | null) => Promise<V101ReportDef>;

// Configure this relative path only when the backend implements the row contract.
export const loadReport: ReportSource = async (definition, token) => {
  const path = process.env.EXPO_PUBLIC_REPORT_ROWS_PATH;
  if (!path || !token) return definition;
  if (!path.startsWith('/') || !path.includes('{no}')) throw new Error('Expected a relative report path with {no}.');
  const data = await request<{rows: unknown[]}>(path.replace('{no}', String(definition.no)), {}, token);
  if (!Array.isArray(data?.rows) || !data.rows.every(row => Array.isArray(row) &&
    row.length === definition.cols.length && row.every(v=>v===null || typeof v==='string' ||
      (typeof v==='number' && Number.isFinite(v))))) {
    throw new Error('The response does not match the report columns.');
  }
  return {...definition,rows:data.rows as V101ReportDef['rows']};
};
