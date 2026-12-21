import { ApiError, request } from '../lib/api';
import { hasModuleAccess, type ModulePermission } from '../auth/roles';
import { istTodayString } from '../checkins/utils';
import { getToday, type ServerEmployee, type ServerOffice } from './dashboard';
import { getLeadOptions, listLeads, type LeadOption, type LeadOptions, type ServerLead } from './leads';
import type { V101FieldRep } from '../components/v101/mapTypes';
import type { Table } from '../v101/documents';

// ─── Types matching backendnew Visits / Field / Attendance contracts ───────────

export type FieldLocationPoint = {
  id: string;
  employeeId: string;
  ownerId?: string;
  timestamp: string;
  latitude: number | string;
  longitude: number | string;
  accuracyMetres?: number;
  speedMetresPerSecond?: number;
  visitId?: string | null;
  deviceId?: string;
  createdAt?: string;
};

export type ServerFieldVisit = {
  id: string;
  leadId: string;
  employeeId: string;
  ownerId?: string;
  checkInAt: string;
  checkOutAt?: string | null;
  status?: 'active' | 'completed' | string;
  latitude?: number;
  longitude?: number;
  accuracyMetres?: number;
  distanceMetres?: number;
  insideRadius?: boolean;
  outsideRadiusReason?: string;
  objective?: string;
  outcomeId?: string;
  objectiveResult?: string;
  nextStepTypeId?: string;
  nextStepText?: string;
  followUpDate?: string;
  notes?: string;
  attachmentIds?: string[];
  checkOutLocation?: {
    latitude?: number;
    longitude?: number;
    accuracyMetres?: number;
    reason?: string;
  };
  version: number;
};

export type FieldPolicySettings = {
  siteRadiusMetres: number;
  unplannedStopMinutes: number;
  stopNotificationMinutes: number;
  missingSignalMinutes: number;
  locationIntervalMinutes: number;
  version?: number;
};

export const DEFAULT_FIELD_POLICY: FieldPolicySettings = {
  siteRadiusMetres: 200,
  unplannedStopMinutes: 10,
  stopNotificationMinutes: 10,
  missingSignalMinutes: 30,
  locationIntervalMinutes: 2,
};

export type UnplannedStop = {
  from: string;
  to: string;
  minutes: number;
  latitude: number | string;
  longitude: number | string;
};

export type AttendanceStatus = 'present' | 'late' | 'leave' | 'absent' | 'off' | 'holiday' | 'future';

export type AttendanceRecordRow = {
  employeeId: string;
  date: string;
  status: AttendanceStatus;
  lateMinutes?: number;
  earlyLeave?: boolean;
  earlyLeaveMinutes?: number;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  leaveId?: string;
  holidayId?: string;
  schedule?: { startTime: string; endTime: string; graceMinutes: number };
};

export type AttendanceSummary = {
  date: string;
  total: number;
  present: number;
  late: number;
  leave: number;
  absent: number;
  weekOff: number;
  holiday: number;
  future: number;
};

export type FieldSummaryRow = {
  employeeId: string;
  name: string;
  managerId: string | null;
  managerName: string | null;
  fromDate: string;
  toDate: string;
  attendance: AttendanceRecordRow;
  visits: number;
  completedVisits: number;
  insideRadius: number;
  minutesAtCustomers: number;
  recordedDistanceKm: number;
  distanceMethod: string;
  unplannedStops: UnplannedStop[];
  signalAgeMinutes: number | null;
  missingSignal: boolean;
  points: FieldLocationPoint[];
  visitRecords: ServerFieldVisit[];
};

export type FieldOffice = ServerOffice & {
  city?: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  radiusMetres?: number | null;
  address?: string;
};

export type FieldLeadOption = {
  id: string;
  code?: string | null;
  companyName: string;
  city?: string | null;
  stageId?: string | null;
  leadTypeId?: string | null;
  ownerId?: string | null;
  followUpDate?: string | null;
  siteLatitude?: number | string | null;
  siteLongitude?: number | string | null;
  version?: number;
};

export type FieldReferenceLookups = {
  offices: FieldOffice[];
  employees: ServerEmployee[];
  visitOutcomes: LeadOption[];
  nextStepTypes: LeadOption[];
  leads: FieldLeadOption[];
  leadOptions?: LeadOptions;
  policy: FieldPolicySettings;
};

export type MappedFieldRep = V101FieldRep & {
  employeeId: string;
  officeId?: string;
  officeName?: string;
  attendance: AttendanceRecordRow;
  attendanceBadge: string;
  activeVisit?: ServerFieldVisit;
  completedVisits: number;
  totalVisits: number;
  insideRadiusCount: number;
  outsideRadiusCount: number;
  minutesAtCustomers: number;
  recordedDistanceKm: number;
  distanceMethod: string;
  signalAgeMinutes: number | null;
  missingSignal: boolean;
  lateMinutes: number;
  unplannedStops: UnplannedStop[];
  visitRecords: ServerFieldVisit[];
  points: FieldLocationPoint[];
  hasLocationPoints: boolean;
  latestLatLng?: { lat: number; lng: number; timestamp: string };
  attentionReasons: string[];
  needsAttention: boolean;
  isInOffice: boolean;
  isInField: boolean;
};

// ─── Query string builder & helpers ───────────────────────────────────────────

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      sp.set(key, String(value));
    }
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

function compactObject<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as Partial<T>;
}

// ─── Visits endpoints ─────────────────────────────────────────────────────────

export function listVisits(
  query: {
    page?: number;
    pageSize?: number;
    employeeId?: string;
    leadId?: string;
    fromDate?: string;
    toDate?: string;
  } = {},
  signal?: AbortSignal,
) {
  return request<{
    data: ServerFieldVisit[];
    meta: { page: number; pageSize: number; total: number; totalPages?: number };
  }>(
    `/visits${buildQuery({
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 200,
      employeeId: query.employeeId,
      leadId: query.leadId,
      fromDate: query.fromDate,
      toDate: query.toDate,
    })}`,
    { signal },
  );
}

export function getVisit(id: string, signal?: AbortSignal) {
  return request<{ data: ServerFieldVisit }>(`/visits/${encodeURIComponent(id)}`, { signal });
}

export function visitCheckIn(input: {
  leadId: string;
  latitude: number;
  longitude: number;
  accuracyMetres?: number;
  outsideRadiusReason?: string;
  objective?: string;
}) {
  const body = compactObject({
    leadId: input.leadId,
    latitude: Number(input.latitude.toFixed(6)),
    longitude: Number(input.longitude.toFixed(6)),
    accuracyMetres: input.accuracyMetres != null ? Math.max(0, Math.round(input.accuracyMetres)) : undefined,
    outsideRadiusReason: input.outsideRadiusReason?.trim() || undefined,
    objective: input.objective?.trim() || undefined,
  });
  return request<{ data: ServerFieldVisit }>('/visits/check-in', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function recordVisitOutcome(
  id: string,
  input: {
    outcomeId: string;
    objectiveResult: string;
    nextStepTypeId?: string;
    nextStepText?: string;
    followUpDate?: string;
    notes?: string;
    attachmentIds?: string[];
    version: number;
  },
) {
  const body = compactObject({
    outcomeId: input.outcomeId,
    objectiveResult: input.objectiveResult.trim() || 'Completed',
    nextStepTypeId: input.nextStepTypeId?.trim() || undefined,
    nextStepText: input.nextStepText?.trim() || undefined,
    followUpDate: input.followUpDate?.trim() || undefined,
    notes: input.notes?.trim() || undefined,
    attachmentIds: input.attachmentIds && input.attachmentIds.length > 0 ? input.attachmentIds : undefined,
    version: input.version,
  });
  return request<{ data: ServerFieldVisit }>(`/visits/${encodeURIComponent(id)}/outcome`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function visitCheckOut(
  id: string,
  input: {
    latitude?: number;
    longitude?: number;
    accuracyMetres?: number;
    locationUnavailableReason?: string;
    version: number;
  },
) {
  const hasCoords =
    typeof input.latitude === 'number' &&
    Number.isFinite(input.latitude) &&
    typeof input.longitude === 'number' &&
    Number.isFinite(input.longitude);
  const body = hasCoords
    ? compactObject({
        latitude: Number(input.latitude!.toFixed(6)),
        longitude: Number(input.longitude!.toFixed(6)),
        accuracyMetres: input.accuracyMetres != null ? Math.max(0, Math.round(input.accuracyMetres)) : undefined,
        version: input.version,
      })
    : {
        locationUnavailableReason: input.locationUnavailableReason?.trim() || 'GPS unavailable on check-out',
        version: input.version,
      };
  return request<{ data: ServerFieldVisit }>(`/visits/${encodeURIComponent(id)}/check-out`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

// ─── Field Activity endpoints ─────────────────────────────────────────────────

export function getLiveFieldLocations(
  query: { employeeId?: string; officeId?: string; stateId?: string } = {},
  signal?: AbortSignal,
) {
  return request<{ data: FieldLocationPoint[] }>(
    `/field/live${buildQuery({
      employeeId: query.employeeId,
      officeId: query.officeId,
      stateId: query.stateId,
    })}`,
    { signal },
  );
}

export function getEmployeeRoute(
  employeeId: string,
  fromDate: string,
  toDate: string,
  page = 1,
  pageSize = 200,
  signal?: AbortSignal,
) {
  return request<{
    data: FieldLocationPoint[];
    meta: { page: number; pageSize: number; total: number };
  }>(
    `/field/routes/${encodeURIComponent(employeeId)}${buildQuery({
      fromDate,
      toDate,
      page,
      pageSize,
    })}`,
    { signal },
  );
}

export function getFieldDayReport(
  query: { date: string; employeeId?: string; officeId?: string; managerId?: string },
  signal?: AbortSignal,
) {
  return request<{ data: FieldSummaryRow[] }>(
    `/field/day-report${buildQuery({
      date: query.date,
      employeeId: query.employeeId,
      officeId: query.officeId,
      managerId: query.managerId,
    })}`,
    { signal },
  );
}

export function getFieldPerformance(
  query: { fromDate: string; toDate: string; employeeId?: string; officeId?: string; managerId?: string },
  signal?: AbortSignal,
) {
  return request<{ data: FieldSummaryRow[] }>(
    `/field/performance${buildQuery({
      fromDate: query.fromDate,
      toDate: query.toDate,
      employeeId: query.employeeId,
      officeId: query.officeId,
      managerId: query.managerId,
    })}`,
    { signal },
  );
}

export function uploadLocationBatch(input: {
  points: Array<{
    timestamp: string;
    latitude: number;
    longitude: number;
    accuracyMetres?: number;
    speedMetresPerSecond?: number;
    visitId?: string;
  }>;
  deviceId?: string;
}) {
  const points = input.points.slice(0, 1000).map(p =>
    compactObject({
      timestamp: p.timestamp,
      latitude: Number(p.latitude),
      longitude: Number(p.longitude),
      accuracyMetres: p.accuracyMetres != null && p.accuracyMetres >= 0 ? Number(p.accuracyMetres) : undefined,
      speedMetresPerSecond:
        p.speedMetresPerSecond != null && p.speedMetresPerSecond >= 0 ? Number(p.speedMetresPerSecond) : undefined,
      visitId: p.visitId?.trim() || undefined,
    }),
  );
  const body = compactObject({
    points,
    deviceId: input.deviceId?.trim() || undefined,
  });
  return request<{ data: { accepted: number } }>('/field/location-batches', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function getFieldPolicy(roleKey?: string, signal?: AbortSignal): Promise<{ data: FieldPolicySettings }> {
  if ((roleKey || '').toUpperCase() !== 'ADMIN') {
    return { data: DEFAULT_FIELD_POLICY };
  }
  try {
    return await request<{ data: FieldPolicySettings }>('/settings/field-policy', { signal });
  } catch (err) {
    if (err instanceof ApiError && err.status === 403) {
      return { data: DEFAULT_FIELD_POLICY };
    }
    throw err;
  }
}

// ─── Attendance endpoints ─────────────────────────────────────────────────────

export function listAttendance(
  query: { date?: string; officeId?: string; employeeId?: string; status?: string } = {},
  signal?: AbortSignal,
) {
  return request<{ data: AttendanceRecordRow[] }>(
    `/attendance${buildQuery({
      date: query.date,
      officeId: query.officeId,
      employeeId: query.employeeId,
      status: query.status,
    })}`,
    { signal },
  );
}

export function getAttendanceSummary(
  query: { date: string; officeId?: string },
  signal?: AbortSignal,
) {
  return request<{ data: AttendanceSummary }>(
    `/attendance/summary${buildQuery({
      date: query.date,
      officeId: query.officeId,
    })}`,
    { signal },
  );
}

export function attendanceCheckIn(input: {
  officeId: string;
  latitude?: number;
  longitude?: number;
  accuracyMetres?: number;
  outsideRadiusReason?: string;
  locationUnavailableReason?: string;
}) {
  const hasCoords =
    typeof input.latitude === 'number' &&
    Number.isFinite(input.latitude) &&
    typeof input.longitude === 'number' &&
    Number.isFinite(input.longitude);
  const body = hasCoords
    ? compactObject({
        officeId: input.officeId,
        latitude: Number(input.latitude!.toFixed(6)),
        longitude: Number(input.longitude!.toFixed(6)),
        accuracyMetres: input.accuracyMetres != null ? Math.max(0, Math.round(input.accuracyMetres)) : undefined,
        outsideRadiusReason: input.outsideRadiusReason?.trim() || undefined,
      })
    : compactObject({
        officeId: input.officeId,
        locationUnavailableReason: input.locationUnavailableReason?.trim() || 'GPS unavailable on device',
      });
  return request<{ data: Record<string, unknown> }>('/attendance/check-in', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function attendanceCheckOut(input: {
  latitude?: number;
  longitude?: number;
  accuracyMetres?: number;
  locationUnavailableReason?: string;
} = {}) {
  const hasCoords =
    typeof input.latitude === 'number' &&
    Number.isFinite(input.latitude) &&
    typeof input.longitude === 'number' &&
    Number.isFinite(input.longitude);
  const body = hasCoords
    ? compactObject({
        latitude: Number(input.latitude!.toFixed(6)),
        longitude: Number(input.longitude!.toFixed(6)),
        accuracyMetres: input.accuracyMetres != null ? Math.max(0, Math.round(input.accuracyMetres)) : undefined,
      })
    : {
        locationUnavailableReason: input.locationUnavailableReason?.trim() || 'GPS unavailable on device',
      };
  return request<{ data: Record<string, unknown> }>('/attendance/check-out', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function requestAttendanceRegularisation(input: {
  employeeId: string;
  date: string;
  checkInAt?: string;
  checkOutAt?: string;
  reason: string;
}) {
  const body = compactObject({
    employeeId: input.employeeId,
    date: input.date,
    checkInAt: input.checkInAt?.trim() || undefined,
    checkOutAt: input.checkOutAt?.trim() || undefined,
    reason: input.reason.trim(),
  });
  return request<{ data: Record<string, unknown> }>('/attendance/regularisations', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function getEmployeeAttendanceHistory(
  employeeId: string,
  fromDate: string,
  toDate: string,
  signal?: AbortSignal,
) {
  return request<{ data: AttendanceRecordRow[] }>(
    `/employees/${encodeURIComponent(employeeId)}/attendance${buildQuery({
      fromDate,
      toDate,
    })}`,
    { signal },
  );
}

// ─── Reference lookups (permission-aware, zero unhandled 403s) ────────────────

async function safeGet<T>(
  allowed: boolean,
  path: string,
  fallback: T,
  signal?: AbortSignal,
): Promise<T> {
  if (!allowed) return fallback;
  try {
    return await request<T>(path, { signal });
  } catch (err) {
    if (err instanceof ApiError && err.status === 403) return fallback;
    return fallback;
  }
}

export async function getFieldReferenceLookups(
  permissions: ModulePermission[],
  roleKey: string,
  signal?: AbortSignal,
): Promise<FieldReferenceLookups> {
  const canOffices = hasModuleAccess(permissions, roleKey, 'offices');
  const canEmployees = hasModuleAccess(permissions, roleKey, 'employees');
  const canMasters = hasModuleAccess(permissions, roleKey, 'masters');
  const canLeads = hasModuleAccess(permissions, roleKey, 'leads');
  const canToday = hasModuleAccess(permissions, roleKey, 'today');

  const [officesRes, employeesRes, outcomesRes, nextStepsRes, leadsRes, leadOptsRes, todayRes, policyRes] =
    await Promise.all([
      safeGet<{ data: FieldOffice[] }>(canOffices, '/offices?page=1&pageSize=100', { data: [] }, signal),
      safeGet<{ data: ServerEmployee[] }>(canEmployees, '/employees?page=1&pageSize=200', { data: [] }, signal),
      safeGet<{ data: LeadOption[] }>(canMasters, '/masters/visit-outcomes?page=1&pageSize=100', { data: [] }, signal),
      safeGet<{ data: LeadOption[] }>(canMasters, '/masters/next-step-types?page=1&pageSize=100', { data: [] }, signal),
      safeGet<{ data: ServerLead[] }>(canLeads, '/leads?page=1&pageSize=100', { data: [] }, signal),
      canLeads ? getLeadOptions(signal).catch(() => null) : Promise.resolve(null),
      canToday ? getToday(signal).catch(() => null) : Promise.resolve(null),
      getFieldPolicy(roleKey, signal),
    ]);

  const offices: FieldOffice[] =
    officesRes.data && officesRes.data.length > 0
      ? officesRes.data
      : ((todayRes?.data?.offices || []) as FieldOffice[]);

  const employees: ServerEmployee[] =
    employeesRes.data && employeesRes.data.length > 0
      ? employeesRes.data
      : todayRes?.data?.employees || [];

  const leads: FieldLeadOption[] =
    leadsRes.data && leadsRes.data.length > 0
      ? leadsRes.data.map(l => ({
          id: l.id,
          code: l.code,
          companyName: l.companyName,
          city: l.city,
          stageId: l.stageId,
          leadTypeId: l.leadTypeId,
          ownerId: l.ownerId,
          followUpDate: l.followUpDate,
          siteLatitude: l.siteLatitude,
          siteLongitude: l.siteLongitude,
          version: l.version,
        }))
      : (todayRes?.data?.leadRows || []).map(l => ({
          id: l.id,
          code: l.code,
          companyName: l.companyName,
          city: l.city,
          stageId: l.stageId,
          leadTypeId: l.leadTypeId,
          ownerId: l.ownerId,
          followUpDate: l.followUpDate,
        }));

  return {
    offices,
    employees,
    visitOutcomes: (outcomesRes.data || []).filter(o => o.active !== false),
    nextStepTypes: (nextStepsRes.data || []).filter(n => n.active !== false),
    leads,
    leadOptions: leadOptsRes?.data,
    policy: policyRes.data || DEFAULT_FIELD_POLICY,
  };
}

// ─── Date, duration & formatting helpers ──────────────────────────────────────

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAY_TINY = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + deltaDays, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

export function recentIsoDays(anchorDate: string, count = 7): Array<{ iso: string; day: string; num: string; label: string }> {
  const out: Array<{ iso: string; day: string; num: string; label: string }> = [];
  for (let i = count - 1; i >= 0; i--) {
    const iso = shiftIsoDate(anchorDate, -i);
    const dt = new Date(`${iso}T12:00:00Z`);
    const day = WEEKDAY_TINY[dt.getUTCDay()];
    const num = String(dt.getUTCDate());
    const mon = SHORT_MONTHS[dt.getUTCMonth()];
    out.push({ iso, day, num, label: i === 0 ? 'Today' : `${num} ${mon}` });
  }
  return out;
}

export function weekStartIso(isoDate: string): string {
  const dt = new Date(`${isoDate.slice(0, 10)}T12:00:00Z`);
  const dow = dt.getUTCDay(); // 0 = Sun
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  return shiftIsoDate(isoDate, mondayOffset);
}

export function formatClockIst(iso?: string | null): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  const ist = new Date(ts + 5.5 * 60 * 60 * 1000);
  const h24 = ist.getUTCHours();
  const min = String(ist.getUTCMinutes()).padStart(2, '0');
  const ampm = h24 >= 12 ? 'pm' : 'am';
  const h12 = h24 % 12 || 12;
  return `${h12}:${min} ${ampm}`;
}

export function formatMinutesLabel(mins: number): string {
  const rounded = Math.max(0, Math.round(mins));
  if (rounded === 0) return '0m';
  if (rounded < 60) return `${rounded}m`;
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function formatSignalAge(ageMinutes: number | null): string {
  if (ageMinutes == null || !Number.isFinite(ageMinutes)) return 'No GPS';
  if (ageMinutes < 1.5) return 'Live now';
  if (ageMinutes < 60) return `${Math.round(ageMinutes)}m ago`;
  return `${Math.round(ageMinutes / 60)}h ago`;
}

export function formatDistanceKm(km: number): string {
  if (!Number.isFinite(km) || km <= 0) return '0.0 km';
  return `${km.toFixed(1)} km`;
}

export function initialsForName(name?: string | null): string {
  return (name || 'GR')
    .trim()
    .split(/\s+/)
    .map(w => w[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function durationBetweenMinutes(fromIso?: string | null, toIso?: string | null, nowMs = Date.now()): number {
  if (!fromIso) return 0;
  const start = Date.parse(fromIso);
  if (!Number.isFinite(start)) return 0;
  const end = toIso ? Date.parse(toIso) : nowMs;
  if (!Number.isFinite(end)) return 0;
  return Math.max(0, Math.round((end - start) / 60_000));
}

// ─── GPS -> V101 SVG Viewport Projection ──────────────────────────────────────

// TeamRouteMapCanvas SVG viewBox is "100 20 800 590".
const SVG_MIN_X = 148;
const SVG_MAX_X = 852;
const SVG_MIN_Y = 72;
const SVG_MAX_Y = 556;
const SVG_CENTER_X = (SVG_MIN_X + SVG_MAX_X) / 2;
const SVG_CENTER_Y = (SVG_MIN_Y + SVG_MAX_Y) / 2;

export function createLatLngProjector(
  coords: Array<{ lat: number; lng: number }>,
): (lat: number, lng: number) => [number, number] {
  const valid = coords.filter(c => Number.isFinite(c.lat) && Number.isFinite(c.lng));
  if (valid.length === 0) {
    return () => [Math.round(SVG_CENTER_X), Math.round(SVG_CENTER_Y)];
  }
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const c of valid) {
    if (c.lat < minLat) minLat = c.lat;
    if (c.lat > maxLat) maxLat = c.lat;
    if (c.lng < minLng) minLng = c.lng;
    if (c.lng > maxLng) maxLng = c.lng;
  }
  const spanLng = Math.max(maxLng - minLng, 0.008);
  const spanLat = Math.max(maxLat - minLat, 0.008);
  const midLat = (minLat + maxLat) / 2;
  const midLng = (minLng + maxLng) / 2;

  return (lat: number, lng: number): [number, number] => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return [Math.round(SVG_CENTER_X), Math.round(SVG_CENTER_Y)];
    }
    const nx = (lng - (midLng - spanLng / 2)) / spanLng;
    const ny = 1 - (lat - (midLat - spanLat / 2)) / spanLat; // north = higher up (lower SVG y)
    const x = Math.round(SVG_MIN_X + Math.min(1, Math.max(0, nx)) * (SVG_MAX_X - SVG_MIN_X));
    const y = Math.round(SVG_MIN_Y + Math.min(1, Math.max(0, ny)) * (SVG_MAX_Y - SVG_MIN_Y));
    return [x, y];
  };
}

function deterministicFallbackPoint(index: number): [number, number] {
  const cols = 4;
  const row = Math.floor(index / cols);
  const col = index % cols;
  const x = Math.round(220 + col * 165);
  const y = Math.round(145 + (row % 3) * 145);
  return [x, y];
}

// ─── Domain mapper: Backend FieldSummaryRow + Live -> MappedFieldRep ──────────

export function mapFieldSummaryToReps(params: {
  rows: FieldSummaryRow[];
  livePoints?: FieldLocationPoint[];
  employees?: ServerEmployee[];
  offices?: FieldOffice[];
  leadsById?: Map<string, FieldLeadOption>;
  rolesById?: Map<string, string>;
  policy?: FieldPolicySettings;
  nowMs?: number;
}): MappedFieldRep[] {
  const {
    rows,
    livePoints = [],
    employees = [],
    offices = [],
    leadsById = new Map(),
    rolesById = new Map(),
    policy = DEFAULT_FIELD_POLICY,
    nowMs = Date.now(),
  } = params;

  const empById = new Map(employees.map(e => [e.id, e]));
  const officeById = new Map(offices.map(o => [o.id, o]));
  const liveByEmpId = new Map(livePoints.map(p => [p.employeeId, p]));

  // Collect all valid GPS points across all employees & visits to share a common bounding box
  const allCoords: Array<{ lat: number; lng: number }> = [];
  for (const row of rows) {
    for (const p of row.points || []) {
      const lat = Number(p.latitude);
      const lng = Number(p.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) allCoords.push({ lat, lng });
    }
    for (const v of row.visitRecords || []) {
      const lead = leadsById.get(v.leadId);
      const lat = v.latitude != null ? Number(v.latitude) : Number(lead?.siteLatitude);
      const lng = v.longitude != null ? Number(v.longitude) : Number(lead?.siteLongitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) allCoords.push({ lat, lng });
    }
    const live = liveByEmpId.get(row.employeeId);
    if (live) {
      const lat = Number(live.latitude);
      const lng = Number(live.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) allCoords.push({ lat, lng });
    }
  }
  for (const off of offices) {
    if (off.latitude != null && off.longitude != null) {
      const lat = Number(off.latitude);
      const lng = Number(off.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) allCoords.push({ lat, lng });
    }
  }

  const project = createLatLngProjector(allCoords);

  return rows.map((row, index) => {
    const emp = empById.get(row.employeeId);
    const office = emp?.officeId ? officeById.get(emp.officeId) : undefined;
    const roleLabel =
      (emp?.designationId && rolesById.get(emp.designationId)) ||
      (emp?.roleId && rolesById.get(emp.roleId)) ||
      office?.name ||
      'Field engineer';

    const att = row.attendance;
    const live = liveByEmpId.get(row.employeeId);
    const sortedPoints = [...(row.points || [])].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    const latestPoint = live || sortedPoints[sortedPoints.length - 1];
    const visits = [...(row.visitRecords || [])].sort((a, b) => a.checkInAt.localeCompare(b.checkInAt));
    const activeVisit = visits.find(v => v.status === 'active' || !v.checkOutAt);

    // Build chronological stops + raw projected polyline
    const rawPts: number[][] = [];
    const stops: V101FieldRep['stops'] = [];
    const legs: Array<Array<string | number>> = [];
    const tl: Array<Array<string>> = [];

    if (att.checkInAt) {
      const startCoords =
        office?.latitude != null && office?.longitude != null
          ? project(Number(office.latitude), Number(office.longitude))
          : sortedPoints[0]
            ? project(Number(sortedPoints[0].latitude), Number(sortedPoints[0].longitude))
            : deterministicFallbackPoint(index);
      rawPts.push(startCoords);
      stops.push({ n: 'S', i: 0, label: `Day start · ${formatClockIst(att.checkInAt)}` });
      tl.push([
        formatClockIst(att.checkInAt),
        'Started day',
        `${office?.name || 'Check-in'}${att.lateMinutes ? ` · ${att.lateMinutes}m late` : ''}`,
      ]);
    }

    for (const p of sortedPoints) {
      const lat = Number(p.latitude);
      const lng = Number(p.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        rawPts.push(project(lat, lng));
      }
    }

    // Add visit stops
    visits.forEach((v, idx) => {
      const lead = leadsById.get(v.leadId);
      const leadName = lead?.companyName || v.leadId;
      const lat = v.latitude != null ? Number(v.latitude) : Number(lead?.siteLatitude);
      const lng = v.longitude != null ? Number(v.longitude) : Number(lead?.siteLongitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        const pt = project(lat, lng);
        const ptIdx = rawPts.length;
        rawPts.push(pt);
        stops.push({ n: String(idx + 1), i: ptIdx, label: leadName });
      }
      const durMins = durationBetweenMinutes(v.checkInAt, v.checkOutAt, nowMs);
      const radiusLabel = v.insideRadius === false ? 'Outside pin' : 'Inside pin';
      legs.push([
        idx === 0 ? 'Start ->' : `Stop ${idx} ->`,
        leadName,
        v.distanceMetres != null ? `${Math.round(v.distanceMetres)}m` : 'On site',
        v.checkOutAt ? `${formatMinutesLabel(durMins)} on site` : `Active · ${formatMinutesLabel(durMins)}`,
        v.insideRadius === false ? 'Flag' : radiusLabel,
      ]);
      tl.push([
        formatClockIst(v.checkInAt),
        v.checkOutAt ? `Visited ${leadName}` : `At ${leadName} (now)`,
        `${lead?.city || ''}${lead?.city ? ' · ' : ''}${formatMinutesLabel(durMins)}${v.insideRadius === false ? ' · outside pin' : ''}`,
      ]);
      if (v.checkOutAt) {
        tl.push([
          formatClockIst(v.checkOutAt),
          `Left ${leadName}`,
          v.objectiveResult || v.notes || 'Visit completed',
        ]);
      }
    });

    // Add unplanned stop flags
    const unplannedStops = row.unplannedStops || [];
    unplannedStops.forEach((st, idx) => {
      const lat = Number(st.latitude);
      const lng = Number(st.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        const ptIdx = rawPts.length;
        rawPts.push(project(lat, lng));
        stops.push({
          n: `!${idx + 1}`,
          i: ptIdx,
          label: `Idle ${Math.round(st.minutes)}m`,
          idle: true,
        });
      }
      tl.push([
        formatClockIst(st.from),
        `Unplanned stop · ${Math.round(st.minutes)}m`,
        `Paused between ${formatClockIst(st.from)} and ${formatClockIst(st.to)}`,
      ]);
    });

    if (att.checkOutAt) {
      tl.push([
        formatClockIst(att.checkOutAt),
        'Ended day',
        `${formatDistanceKm(row.recordedDistanceKm)} recorded`,
      ]);
    }

    // Ensure at least one point so TeamRouteMapCanvas renders a marker safely
    if (rawPts.length === 0) {
      if (latestPoint && Number.isFinite(Number(latestPoint.latitude)) && Number.isFinite(Number(latestPoint.longitude))) {
        rawPts.push(project(Number(latestPoint.latitude), Number(latestPoint.longitude)));
      } else if (office?.latitude != null && office?.longitude != null) {
        rawPts.push(project(Number(office.latitude), Number(office.longitude)));
      } else {
        rawPts.push(deterministicFallbackPoint(index));
      }
    }

    // Signal age (minutes)
    const computedSignalAge =
      row.signalAgeMinutes != null
        ? row.signalAgeMinutes
        : latestPoint?.timestamp
          ? Math.max(0, (nowMs - Date.parse(latestPoint.timestamp)) / 60_000)
          : null;
    const missingSignal =
      row.missingSignal ||
      (Boolean(att.checkInAt) &&
        !att.checkOutAt &&
        computedSignalAge != null &&
        computedSignalAge > (policy.missingSignalMinutes || 30));

    // Attention reasons & status flags
    const outsideRadiusCount = visits.filter(v => v.insideRadius === false).length;
    const attentionReasons: string[] = [];
    if (att.status === 'absent') attentionReasons.push('Missed check-in');
    if ((att.lateMinutes || 0) > 0) attentionReasons.push(`${att.lateMinutes}m late`);
    if (missingSignal) attentionReasons.push(`No GPS ${Math.round(computedSignalAge || policy.missingSignalMinutes)}m`);
    if (unplannedStops.length > 0) {
      const maxStop = Math.max(...unplannedStops.map(s => Math.round(s.minutes)));
      attentionReasons.push(`Unplanned stop ${maxStop}m`);
    }
    if (outsideRadiusCount > 0) attentionReasons.push(`${outsideRadiusCount} outside site pin`);

    const st: V101FieldRep['st'] = activeVisit
      ? 'visit'
      : unplannedStops.length > 0 || missingSignal
        ? 'idle'
        : att.checkInAt && !att.checkOutAt
          ? 'travel'
          : row.visits > 0 || sortedPoints.length > 0
            ? 'travel'
            : 'off';

    const activeLeadName = activeVisit ? leadsById.get(activeVisit.leadId)?.companyName || 'Customer site' : '';
    const lastVisit = visits[visits.length - 1];
    const lastLeadName = lastVisit ? leadsById.get(lastVisit.leadId)?.companyName || 'Customer site' : '';

    const where = activeVisit
      ? `On site · ${activeLeadName}`
      : att.checkOutAt
        ? 'Ended day'
        : att.checkInAt
          ? lastLeadName
            ? `Last near ${lastLeadName}`
            : `Checked in · ${office?.name || 'On duty'}`
          : att.status === 'leave'
            ? 'On approved leave'
            : att.status === 'holiday'
              ? 'Holiday'
              : att.status === 'off'
                ? 'Week off'
                : 'Not checked in yet';

    const since = activeVisit
      ? `Checked in ${formatClockIst(activeVisit.checkInAt)}`
      : computedSignalAge != null
        ? `Signal ${formatSignalAge(computedSignalAge)}`
        : att.checkInAt
          ? `Day started ${formatClockIst(att.checkInAt)}`
          : att.status === 'absent'
            ? 'Due before shift cutoff'
            : att.status;

    const totalWorkMins = durationBetweenMinutes(att.checkInAt, att.checkOutAt, nowMs);
    const onsiteMins = Math.round(row.minutesAtCustomers || 0);
    const idleMins = Math.round(unplannedStops.reduce((s, x) => s + (x.minutes || 0), 0));
    const travelMins = Math.max(0, totalWorkMins - onsiteMins - idleMins);

    const short =
      activeVisit
        ? activeLeadName
        : visits.length > 0
          ? `${visits.length} visit${visits.length === 1 ? '' : 's'} · ${formatDistanceKm(row.recordedDistanceKm)}`
          : where;

    const attendanceBadge =
      att.status === 'present'
        ? 'Present'
        : att.status === 'late'
          ? `Late · ${att.lateMinutes || 0}m`
          : att.status === 'leave'
            ? 'On leave'
            : att.status === 'holiday'
              ? 'Holiday'
              : att.status === 'off'
                ? 'Week off'
                : att.status === 'future'
                  ? 'Scheduled'
                  : 'Absent';

    const isInField = Boolean(activeVisit || sortedPoints.length > 0 || row.visits > 0);
    const isInOffice = Boolean(att.checkInAt && !isInField);

    return {
      id: row.employeeId,
      employeeId: row.employeeId,
      name: row.name,
      ini: initialsForName(row.name),
      role: roleLabel,
      officeId: emp?.officeId,
      officeName: office?.name,
      st,
      where,
      since,
      short,
      km: formatDistanceKm(row.recordedDistanceKm),
      visits: `${row.visits}`,
      pts: rawPts,
      stops,
      legs,
      routeText: `${formatDistanceKm(row.recordedDistanceKm)} · ${row.visits} visit${row.visits === 1 ? '' : 's'}`,
      checkin: att.checkInAt ? formatClockIst(att.checkInAt) : '—',
      duty: att.checkInAt
        ? `${formatClockIst(att.checkInAt)} -> ${att.checkOutAt ? formatClockIst(att.checkOutAt) : 'On duty'}`
        : attendanceBadge,
      dist: formatDistanceKm(row.recordedDistanceKm),
      travel: formatMinutesLabel(travelMins),
      onsite: formatMinutesLabel(onsiteMins),
      vt: `${row.visits} (${row.completedVisits} done)`,
      idle: formatMinutesLabel(idleMins),
      tl,
      attendance: att,
      attendanceBadge,
      activeVisit,
      completedVisits: row.completedVisits,
      totalVisits: row.visits,
      insideRadiusCount: row.insideRadius,
      outsideRadiusCount,
      minutesAtCustomers: onsiteMins,
      recordedDistanceKm: row.recordedDistanceKm,
      distanceMethod: row.distanceMethod,
      signalAgeMinutes: computedSignalAge,
      missingSignal,
      lateMinutes: att.lateMinutes || 0,
      unplannedStops,
      visitRecords: visits,
      points: sortedPoints,
      hasLocationPoints: sortedPoints.length > 0 || Boolean(live),
      latestLatLng:
        latestPoint && Number.isFinite(Number(latestPoint.latitude)) && Number.isFinite(Number(latestPoint.longitude))
          ? {
              lat: Number(latestPoint.latitude),
              lng: Number(latestPoint.longitude),
              timestamp: latestPoint.timestamp,
            }
          : undefined,
      attentionReasons,
      needsAttention: attentionReasons.length > 0,
      isInOffice,
      isInField,
    };
  });
}

// ─── Export table builder (CSV/XLSX/PDF via src/lib/exportTables.ts) ─────────

export function buildFieldDayReportTables(params: {
  date: string;
  reps: MappedFieldRep[];
  leadsById?: Map<string, FieldLeadOption>;
  outcomesById?: Map<string, string>;
}): Table[] {
  const { date, reps, leadsById = new Map(), outcomesById = new Map() } = params;

  const peopleRows = reps.map(r => [
    r.name,
    r.attendanceBadge,
    r.checkin,
    r.dist,
    r.onsite,
    r.totalVisits,
    r.insideRadiusCount,
    r.unplannedStops.length,
  ]);

  const visitRows: Array<Array<string | number | null>> = [];
  for (const r of reps) {
    for (const v of r.visitRecords) {
      const lead = leadsById.get(v.leadId);
      const mins = durationBetweenMinutes(v.checkInAt, v.checkOutAt);
      visitRows.push([
        r.name,
        lead?.companyName || v.leadId,
        lead?.city || '',
        formatClockIst(v.checkInAt),
        v.checkOutAt ? formatClockIst(v.checkOutAt) : 'Active',
        formatMinutesLabel(mins),
        v.distanceMetres != null ? `${Math.round(v.distanceMetres)} m` : '—',
        v.insideRadius === false ? 'Outside pin' : 'Inside pin',
        v.outcomeId ? outcomesById.get(v.outcomeId) || v.objectiveResult || '' : v.objectiveResult || '',
      ]);
    }
  }

  return [
    {
      title: `Field Day Summary (${date})`,
      columns: ['Person', 'Attendance', 'Check-in', 'Distance', 'At sites', 'Visits', 'Inside pin', 'Idle flags'],
      rows: peopleRows.length > 0 ? peopleRows : [['No staff records for selected date', '', '', '', '', 0, 0, 0]],
    },
    {
      title: `Visit Log (${date})`,
      columns: ['Person', 'Customer', 'City', 'Check-in', 'Check-out', 'Duration', 'Distance to pin', 'Radius', 'Outcome'],
      rows: visitRows.length > 0 ? visitRows : [['No visits logged for selected date', '', '', '', '', '', '', '', '']],
    },
  ];
}

export function buildPerformanceExportTables(params: {
  label: string;
  reps: MappedFieldRep[];
}): Table[] {
  return [
    {
      title: `Field Performance (${params.label})`,
      columns: ['Person', 'Role', 'Distance', 'Travel time', 'Time at sites', 'Total visits', 'Completed', 'Inside radius', 'Flags'],
      rows:
        params.reps.length > 0
          ? params.reps.map(r => [
              r.name,
              r.role,
              r.dist,
              r.travel,
              r.onsite,
              r.totalVisits,
              r.completedVisits,
              r.insideRadiusCount,
              r.attentionReasons.join('; ') || 'Clear',
            ])
          : [['No performance rows', '', '', '', '', 0, 0, 0, '']],
    },
  ];
}

export function todayIstDate(): string {
  return istTodayString();
}
