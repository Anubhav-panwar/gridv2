import type { TagTone } from '../components/v101/V101UI';
import { istTodayString } from '../checkins/utils';
import { ApiError, request } from '../lib/api';
import type { ServerProposalRecord } from './priceBases';
import {
  listAttendance,
  getAttendanceSummary,
  listVisits,
  shiftIsoDate,
  type AttendanceRecordRow,
  type AttendanceSummary,
  type ServerFieldVisit,
} from './fieldActivity';
import {
  isClosedStage,
  listLeads,
  listAllSegmentLeads,
  type LeadOption,
  type LeadOptions,
  type ServerLead,
} from './leads';
import { listLeaveRequests, type ServerLeaveBalance, type ServerLeaveRequest } from './leaves';
import { getMasterRecords, type MasterRecord } from './masters';
import { listAllTasks, type ServerTask } from './tasks';

// ─── Core Employee & Search Contracts ────────────────────────────────────────

export type EmployeeProfile = {
  id: string;
  employeeId?: string | null;
  userId?: string | null;
  code?: string | null;
  fullName?: string;
  name?: string;
  workEmail?: string;
  email?: string;
  phone?: string;
  officeId?: string | null;
  officeName?: string;
  departmentId?: string | null;
  departmentName?: string;
  designationId?: string | null;
  designation?: string;
  employmentTypeId?: string | null;
  reportingManagerId?: string | null;
  joiningDate?: string | null;
  baseLocation?: string | null;
  city?: string | null;
  stateId?: string | null;
  stateName?: string | null;
  roleId?: string | null;
  roleCode?: string | null;
  active?: boolean;
  accountActive?: boolean;
  accountStatus?: string;
  hasEmployeeRecord?: boolean;
  isUserOnly?: boolean;
  version?: number;
};

export type SearchRecord = {
  id: string;
  kind: string;
  code?: string | null;
  name?: string;
  fullName?: string;
  companyName?: string;
  title?: string;
  status?: string;
};

export type SearchPage = {
  data: SearchRecord[];
  meta: { page: number; pageSize: number; total: number };
};

export type OrgChartNode = {
  id: string;
  name: string;
  reportingManagerId?: string | null;
  officeId?: string | null;
};

export type RoleRecord = {
  id: string;
  code?: string | null;
  name: string;
  active?: boolean;
};

export type OfficeRecord = {
  id: string;
  code?: string | null;
  name: string;
  city?: string | null;
  stateId?: string | null;
  stateName?: string | null;
  timezone?: string | null;
  active?: boolean;
};

export type ReportingTimingRecord = {
  id?: string;
  employeeId: string;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  workingDays?: number[];
  effectiveFrom?: string;
  sourceVersion?: number;
  version?: number;
};

export const getEmployeeProfile = (id: string, signal?: AbortSignal) =>
  request<{ data: EmployeeProfile }>(`/employees/${encodeURIComponent(id)}/profile`, { signal });

export const searchRecords = (query: string, page: number, signal?: AbortSignal) =>
  request<SearchPage>(`/search?q=${encodeURIComponent(query)}&page=${page}&pageSize=50`, { signal });

export function updateEmployeeProfile(
  id: string,
  patch: Partial<{
    fullName: string;
    phone: string;
    officeId: string;
    departmentId: string;
    designationId: string;
    reportingManagerId: string | null;
    baseLocation: string;
    roleId: string;
  }>,
  version: number,
) {
  return request<{ data: EmployeeProfile }>(`/employees/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ ...patch, version }),
  });
}

// ─── Paginated Directory & Org Fetchers ──────────────────────────────────────

async function fetchAllPages<T>(pathPrefix: string, signal?: AbortSignal, maxPages = 5): Promise<T[]> {
  const sep = pathPrefix.includes('?') ? '&' : '?';
  const rows: T[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const res = await request<{ data: T[]; meta?: { page?: number; pageSize?: number; total?: number } }>(
      `${pathPrefix}${sep}page=${page}&pageSize=200`,
      { signal },
    );
    const batch = Array.isArray(res?.data) ? res.data : [];
    rows.push(...batch);
    const total = res?.meta?.total;
    if (total != null ? rows.length >= total : batch.length < 200) break;
    if (batch.length === 0) break;
  }
  return rows;
}

export async function listAllEmployees(signal?: AbortSignal): Promise<EmployeeProfile[]> {
  return fetchAllPages<EmployeeProfile>('/employees?sortBy=fullName&sortOrder=asc', signal);
}

export async function getOrganisationChart(signal?: AbortSignal): Promise<OrgChartNode[]> {
  const res = await request<{ data: OrgChartNode[] }>('/organisation/chart', { signal });
  return Array.isArray(res?.data) ? res.data : [];
}

export async function listReportingTimings(
  params: { employeeId?: string; effectiveOn?: string } = {},
  signal?: AbortSignal,
): Promise<ReportingTimingRecord[]> {
  const qs = new URLSearchParams({ page: '1', pageSize: '200' });
  if (params.employeeId) qs.set('employeeId', params.employeeId);
  if (params.effectiveOn) qs.set('effectiveOn', params.effectiveOn.slice(0, 10));
  const res = await request<{ data: ReportingTimingRecord[] }>(`/reporting-timings?${qs.toString()}`, { signal });
  return Array.isArray(res?.data) ? res.data : [];
}

// ─── Enrichment & Display Helpers ────────────────────────────────────────────

const AVATAR_PALETTE = [
  '#1B5E3F',
  '#F29D1B',
  '#6B5BD6',
  '#2F5D8A',
  '#E0574F',
  '#0F766E',
  '#C2410C',
  '#2563EB',
  '#B45309',
  '#9D174D',
];

function hashSeed(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = ((hash << 5) - hash + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function avatarColorForEmployee(employee: Pick<EmployeeProfile, 'id' | 'workEmail' | 'fullName'>): string {
  const seed = employee.id || employee.workEmail || employee.fullName || 'grid';
  return AVATAR_PALETTE[hashSeed(seed) % AVATAR_PALETTE.length];
}

export function todayInOrgTimezone(timezone = 'Asia/Kolkata'): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone || 'Asia/Kolkata' }).format(new Date());
  } catch {
    return istTodayString();
  }
}

export function formatClockInTimezone(iso?: string | null, timezone = 'Asia/Kolkata'): string {
  if (!iso) return '';
  if (/^\d{2}:\d{2}$/.test(iso.trim())) {
    const [hStr, mStr] = iso.trim().split(':');
    const h = Number(hStr);
    const m = Number(mStr);
    const ampm = h >= 12 ? 'pm' : 'am';
    const hh = h % 12 || 12;
    return `${hh}:${String(m).padStart(2, '0')} ${ampm}`;
  }
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: timezone || 'Asia/Kolkata',
    })
      .format(dt)
      .toLowerCase();
  } catch {
    return '';
  }
}

export type AttendanceDisplayInfo = {
  key: 'present' | 'late' | 'leave' | 'absent' | 'off' | 'holiday' | 'future' | 'inactive' | 'active' | 'unknown';
  label: string;
  tone: TagTone;
  subLabel: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  lateMinutes: number;
};

export function resolveAttendanceDisplay(
  employee: Partial<EmployeeProfile> | null | undefined,
  row: AttendanceRecordRow | null | undefined,
  timezone = 'Asia/Kolkata',
): AttendanceDisplayInfo {
  if (employee?.active === false) {
    return { key: 'inactive', label: 'Inactive', tone: 'gry', subLabel: '', checkInAt: null, checkOutAt: null, lateMinutes: 0 };
  }
  if (!row || !row.status) {
    if (employee?.isUserOnly) {
      return { key: 'active', label: 'Active', tone: 'grn', subLabel: 'Account only', checkInAt: null, checkOutAt: null, lateMinutes: 0 };
    }
    return { key: 'unknown', label: 'No log', tone: 'gry', subLabel: '', checkInAt: null, checkOutAt: null, lateMinutes: 0 };
  }
  const status = String(row.status).toLowerCase().replace(/[\s-]+/g, '_');
  const checkInStr = formatClockInTimezone(row.checkInAt, timezone);
  const lateMinutes = Number(row.lateMinutes || 0);
  if (status === 'present' || status === 'checked_in') {
    return {
      key: 'present',
      label: 'Present',
      tone: 'grn',
      subLabel: checkInStr ? `in ${checkInStr}` : '',
      checkInAt: row.checkInAt || null,
      checkOutAt: row.checkOutAt || null,
      lateMinutes: 0,
    };
  }
  if (status === 'late') {
    return {
      key: 'late',
      label: lateMinutes > 0 ? `Late · ${lateMinutes}m` : 'Late',
      tone: 'gld',
      subLabel: checkInStr ? `in ${checkInStr}` : '',
      checkInAt: row.checkInAt || null,
      checkOutAt: row.checkOutAt || null,
      lateMinutes,
    };
  }
  if (status === 'leave' || status === 'on_leave') {
    return { key: 'leave', label: 'On leave', tone: 'blue', subLabel: '', checkInAt: null, checkOutAt: null, lateMinutes: 0 };
  }
  if (status === 'absent') {
    return { key: 'absent', label: 'Absent', tone: 'ter', subLabel: '', checkInAt: null, checkOutAt: null, lateMinutes: 0 };
  }
  if (status === 'off' || status === 'week_off') {
    return { key: 'off', label: 'Week off', tone: 'gry', subLabel: '', checkInAt: null, checkOutAt: null, lateMinutes: 0 };
  }
  if (status === 'holiday') {
    return { key: 'holiday', label: 'Holiday', tone: 'blue', subLabel: '', checkInAt: null, checkOutAt: null, lateMinutes: 0 };
  }
  if (status === 'future') {
    return { key: 'future', label: 'Scheduled', tone: 'gry', subLabel: '', checkInAt: null, checkOutAt: null, lateMinutes: 0 };
  }
  return {
    key: 'unknown',
    label: status.charAt(0).toUpperCase() + status.slice(1),
    tone: 'gry',
    subLabel: checkInStr ? `in ${checkInStr}` : '',
    checkInAt: row.checkInAt || null,
    checkOutAt: row.checkOutAt || null,
    lateMinutes,
  };
}

export type ResolvedRole = {
  id: string;
  code: string;
  name: string;
  bucket: 'Admin' | 'Manager' | 'Member' | 'Other';
  tone: TagTone;
};

export function resolveEmployeeRole(employee: Partial<EmployeeProfile>, roles: RoleRecord[] = []): ResolvedRole {
  const role = roles.find(r => r.id === employee.roleId) ||
    roles.find(r => [r.code, r.name].some(v => v && employee.roleCode && v.toLowerCase() === employee.roleCode.toLowerCase()));
  const code = String(role?.code || role?.name || employee.roleCode || 'Member').trim();
  const name = String(role?.name || role?.code || employee.roleCode || 'Member').trim();
  const lower = code.toLowerCase();
  if (lower === 'admin') return { id: role?.id || employee.roleId || '', code, name, bucket: 'Admin', tone: 'gld' };
  if (lower === 'manager') return { id: role?.id || employee.roleId || '', code, name, bucket: 'Manager', tone: 'blue' };
  if (lower === 'member') return { id: role?.id || employee.roleId || '', code, name, bucket: 'Member', tone: 'grn' };
  return { id: role?.id || employee.roleId || '', code, name, bucket: 'Other', tone: 'gry' };
}

export type DirectoryEmployeeEntry = {
  id: string;
  employee: EmployeeProfile;
  fullName: string;
  avatarColor: string;
  role: ResolvedRole;
  designation: string;
  departmentName: string;
  officeId: string;
  officeName: string;
  baseLocation: string;
  whereText: string;
  managerId: string | null;
  managerName: string;
  directReportsCount: number;
  attendance: AttendanceDisplayInfo;
  attendanceRow: AttendanceRecordRow | null;
  timing: ReportingTimingRecord | null;
  hasPendingLeave: boolean;
  searchableText: string;
};

export function enrichDirectoryEmployees(params: {
  employees: EmployeeProfile[];
  roles?: RoleRecord[];
  offices?: OfficeRecord[];
  departments?: MasterRecord[];
  designations?: MasterRecord[];
  states?: MasterRecord[];
  attendance?: AttendanceRecordRow[];
  timings?: ReportingTimingRecord[];
  leaveRequests?: ServerLeaveRequest[];
  orgChart?: OrgChartNode[];
  timezone?: string;
}): DirectoryEmployeeEntry[] {
  const {
    employees,
    roles = [],
    offices = [],
    departments = [],
    designations = [],
    states = [],
    attendance = [],
    timings = [],
    leaveRequests = [],
    orgChart = [],
    timezone = 'Asia/Kolkata',
  } = params;

  const deduped = new Map<string, EmployeeProfile>();
  for (const emp of employees) {
    if (emp?.id) deduped.set(String(emp.id), emp);
  }
  const empById = deduped;
  const officeById = new Map(offices.map(o => [o.id, o]));
  const deptById = new Map(departments.map(d => [d.id, d]));
  const desigById = new Map(designations.map(d => [d.id, d]));
  const stateById = new Map(states.map(s => [s.id, s]));
  const attByEmp = new Map(attendance.map(a => [String(a.employeeId), a]));
  const timingByEmp = new Map(timings.map(t => [String(t.employeeId), t]));
  const chartNodeById = new Map(orgChart.map(c => [c.id, c]));

  const directReportCounts = new Map<string, number>();
  for (const emp of deduped.values()) {
    const mgrId = emp.reportingManagerId || chartNodeById.get(emp.id)?.reportingManagerId;
    if (mgrId) directReportCounts.set(mgrId, (directReportCounts.get(mgrId) || 0) + 1);
  }

  const pendingLeaveEmpIds = new Set(
    leaveRequests
      .filter(l => ['pending', 'appealed'].includes(String(l.status || '').toLowerCase()))
      .map(l => String(l.employeeId)),
  );

  return [...deduped.values()]
    .map(emp => {
      const fullName = String(emp.fullName || emp.name || emp.workEmail || 'Team member').trim();
      const role = resolveEmployeeRole(emp, roles);
      const office = emp.officeId ? officeById.get(emp.officeId) : undefined;
      const officeName = office?.name || emp.officeName || '—';
      const stateObj = stateById.get(emp.stateId || office?.stateId || '');
      const stateName = emp.stateName || office?.stateName || stateObj?.name || '';
      const city = emp.city || emp.baseLocation || office?.city || '';
      const baseLocation = [city, stateName]
        .filter((v, idx, arr) => v && arr.indexOf(v) === idx)
        .join(', ');
      const departmentName =
        emp.departmentName || (emp.departmentId ? deptById.get(emp.departmentId)?.name || '' : '');
      const designation =
        emp.designation ||
        (emp.designationId ? desigById.get(emp.designationId)?.name || '' : '') ||
        departmentName ||
        role.name;
      const managerId = emp.reportingManagerId || chartNodeById.get(emp.id)?.reportingManagerId || null;
      const managerName =
        (managerId && (empById.get(managerId)?.fullName || chartNodeById.get(managerId)?.name)) || '—';

      const whereText = /field|site/i.test(designation)
        ? `Field${city ? ` · ${String(city).split(',')[0]}` : officeName !== '—' ? ` · ${officeName}` : ''}`
        : officeName !== '—'
        ? officeName
        : baseLocation || '—';

      const attendanceRow = attByEmp.get(String(emp.id)) || null;
      const attDisplay = resolveAttendanceDisplay(emp, attendanceRow, timezone);

      const searchableText = [
        fullName,
        designation,
        departmentName,
        emp.workEmail,
        emp.email,
        emp.phone,
        officeName,
        baseLocation,
        role.name,
        managerName === '—' ? '' : managerName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return {
        id: String(emp.id),
        employee: emp,
        fullName,
        avatarColor: avatarColorForEmployee(emp),
        role,
        designation,
        departmentName,
        officeId: String(emp.officeId || ''),
        officeName,
        baseLocation,
        whereText,
        managerId,
        managerName,
        directReportsCount: directReportCounts.get(String(emp.id)) || 0,
        attendance: attDisplay,
        attendanceRow,
        timing: timingByEmp.get(String(emp.id)) || null,
        hasPendingLeave: pendingLeaveEmpIds.has(String(emp.id)),
        searchableText,
      };
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'en', { sensitivity: 'base' }));
}

export type PeopleAttendanceKpis = {
  checkedIn: number;
  late: number;
  leave: number;
  absent: number;
  total: number;
};

export function computePeopleAttendanceKpis(
  entries: DirectoryEmployeeEntry[],
  summary?: AttendanceSummary | null,
): PeopleAttendanceKpis {
  if (entries.length === 0 && summary) {
    const present = Number(summary.present || 0);
    const late = Number(summary.late || 0);
    return {
      checkedIn: present + late,
      late,
      leave: Number(summary.leave || 0),
      absent: Number(summary.absent || 0),
      total: Number(summary.total || 0),
    };
  }
  let checkedIn = 0;
  let late = 0;
  let leave = 0;
  let absent = 0;
  for (const e of entries) {
    if (e.attendance.key === 'present' || e.attendance.key === 'late') checkedIn++;
    if (e.attendance.key === 'late') late++;
    if (e.attendance.key === 'leave') leave++;
    if (e.attendance.key === 'absent') absent++;
  }
  return { checkedIn, late, leave, absent, total: entries.length };
}

export type PeopleAttFilter = '' | 'in' | 'late' | 'leave' | 'absent';
export type PeopleRoleFilter = 'All' | 'Admin' | 'Manager' | 'Member';
export type PeopleSortKey = 'name' | 'status' | 'checkin' | 'office';

const STATUS_SORT_RANK: Record<AttendanceDisplayInfo['key'], number> = {
  present: 0,
  late: 1,
  leave: 2,
  active: 3,
  off: 4,
  holiday: 4,
  future: 4,
  absent: 5,
  unknown: 6,
  inactive: 7,
};

function parseCheckInTimestamp(iso?: string | null): number | null {
  if (!iso) return null;
  const trimmed = iso.trim();
  if (/^\d{2}:\d{2}$/.test(trimmed)) {
    const [h, m] = trimmed.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  }
  const ts = Date.parse(trimmed);
  return Number.isFinite(ts) ? ts : null;
}

export function sortDirectoryEntries(
  entries: DirectoryEmployeeEntry[],
  sortBy: PeopleSortKey = 'name',
  sortDir: 'asc' | 'desc' = 'asc',
): DirectoryEmployeeEntry[] {
  const mult = sortDir === 'desc' ? -1 : 1;
  return [...entries].sort((a, b) => {
    if (sortBy === 'status') {
      const ra = STATUS_SORT_RANK[a.attendance.key] ?? 99;
      const rb = STATUS_SORT_RANK[b.attendance.key] ?? 99;
      if (ra !== rb) return (ra - rb) * mult;
      return a.fullName.localeCompare(b.fullName, 'en', { sensitivity: 'base' });
    }
    if (sortBy === 'checkin') {
      const ta = parseCheckInTimestamp(a.attendance.checkInAt);
      const tb = parseCheckInTimestamp(b.attendance.checkInAt);
      if (ta == null && tb == null) return a.fullName.localeCompare(b.fullName, 'en', { sensitivity: 'base' });
      if (ta == null) return 1;
      if (tb == null) return -1;
      if (ta !== tb) return (ta - tb) * mult;
      return a.fullName.localeCompare(b.fullName, 'en', { sensitivity: 'base' });
    }
    if (sortBy === 'office') {
      const oa = a.officeName && a.officeName !== '—' ? a.officeName : a.whereText;
      const ob = b.officeName && b.officeName !== '—' ? b.officeName : b.whereText;
      const cmp = oa.localeCompare(ob, 'en', { sensitivity: 'base' });
      if (cmp !== 0) return cmp * mult;
      return a.fullName.localeCompare(b.fullName, 'en', { sensitivity: 'base' });
    }
    return a.fullName.localeCompare(b.fullName, 'en', { sensitivity: 'base' }) * mult;
  });
}

export function filterDirectoryEntries(
  entries: DirectoryEmployeeEntry[],
  opts: {
    tab: 'dir' | 'att' | 'org';
    query?: string;
    roleFilter?: PeopleRoleFilter;
    officeId?: string;
    attFilter?: PeopleAttFilter;
    sortBy?: PeopleSortKey;
    sortDir?: 'asc' | 'desc';
  },
): DirectoryEmployeeEntry[] {
  const q = String(opts.query || '').trim().toLowerCase();
  const roleFilter = opts.roleFilter || 'All';
  const officeId = opts.officeId || 'All';
  const attFilter = opts.attFilter || '';

  const filtered = entries.filter(entry => {
    if (q && !entry.searchableText.includes(q)) return false;
    if (roleFilter !== 'All' && entry.role.bucket !== roleFilter) return false;
    if (officeId !== 'All' && entry.officeId !== officeId) return false;
    if (opts.tab === 'att' && attFilter) {
      if (attFilter === 'in') return entry.attendance.key === 'present' || entry.attendance.key === 'late';
      return entry.attendance.key === attFilter;
    }
    return true;
  });

  return opts.sortBy ? sortDirectoryEntries(filtered, opts.sortBy, opts.sortDir) : filtered;
}

export type PeopleDirectoryBundle = {
  todayDate: string;
  timezone: string;
  entries: DirectoryEmployeeEntry[];
  offices: OfficeRecord[];
  roles: RoleRecord[];
  departments: MasterRecord[];
  designations: MasterRecord[];
  orgChart: OrgChartNode[];
  summary: AttendanceSummary | null;
  kpis: PeopleAttendanceKpis;
  warnings: string[];
};

export async function fetchPeopleDirectoryBundle(
  signal?: AbortSignal,
): Promise<PeopleDirectoryBundle> {
  const warnings: string[] = [];
  const safe = async <T,>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await fn();
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 403)) {
        warnings.push(label);
      }
      return fallback;
    }
  };

  const [orgRes, employees, roles, offices, departments, designations, states, orgChart] =
    await Promise.all([
      safe('org', () => request<{ data: { timezone?: string } }>('/settings/organisation', { signal }), { data: {} }),
      listAllEmployees(signal),
      safe('roles', () => fetchAllPages<RoleRecord>('/roles', signal), [] as RoleRecord[]),
      safe('offices', () => fetchAllPages<OfficeRecord>('/offices', signal), [] as OfficeRecord[]),
      safe('departments', () => getMasterRecords('departments', '', 1, signal).then(r => r.data), [] as MasterRecord[]),
      safe('designations', () => getMasterRecords('designations', '', 1, signal).then(r => r.data), [] as MasterRecord[]),
      safe('states', () => getMasterRecords('states', '', 1, signal).then(r => r.data), [] as MasterRecord[]),
      safe('orgChart', () => getOrganisationChart(signal), [] as OrgChartNode[]),
    ]);

  const timezone = orgRes?.data?.timezone || offices[0]?.timezone || 'Asia/Kolkata';
  const todayDate = todayInOrgTimezone(timezone);

  const [attRes, summaryRes, timings, leaves] = await Promise.all([
    safe('attendance', () => listAttendance({ date: todayDate }, signal).then(r => r.data || []), [] as AttendanceRecordRow[]),
    safe('attendanceSummary', () => getAttendanceSummary({ date: todayDate }, signal).then(r => r.data || null), null),
    safe('timings', () => listReportingTimings({ effectiveOn: todayDate }, signal), [] as ReportingTimingRecord[]),
    safe('leaves', () => listLeaveRequests({}, signal), [] as ServerLeaveRequest[]),
  ]);

  const entries = enrichDirectoryEmployees({
    employees,
    roles,
    offices,
    departments,
    designations,
    states,
    attendance: attRes,
    timings,
    leaveRequests: leaves,
    orgChart,
    timezone,
  });

  return {
    todayDate,
    timezone,
    entries,
    offices,
    roles,
    departments,
    designations,
    orgChart,
    summary: summaryRes,
    kpis: computePeopleAttendanceKpis(entries, summaryRes),
    warnings,
  };
}

// ─── Person Profile + Grid Score / LQI Assessment ────────────────────────────

export type DomainFetchStatus = 'ok' | 'restricted' | 'error';

export type GridScorePillar = {
  key: 'pipeline' | 'discipline' | 'field' | 'attendance';
  label: string;
  score: number;
  maxScore: number;
  rawSummary: string;
  restricted?: boolean;
};

export type PersonAssessment = {
  leads: {
    status: DomainFetchStatus;
    ownedCount: number;
    openCount: number;
    wonCount: number;
    lostCount: number;
    proposalsCount: number;
    followUpsOverdueCount: number;
    avgLqi: number | null;
    lqiBand: 'High' | 'Medium' | 'Low' | null;
    bandCounts: { high: number; medium: number; low: number; unscored: number };
    wonLpgKgPerMonth: number;
    openAnnualSavings: number;
    items: ServerLead[];
  };
  tasks: {
    status: DomainFetchStatus;
    total: number;
    open: number;
    done: number;
    overdue: number;
    items: ServerTask[];
  };
  visits: {
    status: DomainFetchStatus;
    total: number;
    completed: number;
    active: number;
    insideRadius: number;
    insideRadiusPct: number | null;
    totalMinutes: number;
    items: ServerFieldVisit[];
  };
  attendance: {
    status: DomainFetchStatus;
    daysEvaluated: number;
    presentDays: number;
    lateDays: number;
    leaveDays: number;
    absentDays: number;
    offDays: number;
    scheduledDays: number;
    attendancePct: number | null;
    punctualityPct: number | null;
    history: AttendanceRecordRow[];
  };
  gridScore: {
    score: number | null;
    maxScore: number;
    band: 'Excellent' | 'Strong' | 'Developing' | 'Needs Attention' | null;
    pillars: GridScorePillar[];
    serverReportScore: number | null;
  };
};

export function leadSegmentForLead(
  lead: Pick<ServerLead, 'leadTypeId'>,
  leadTypes: LeadOption[] = [],
): 'ind' | 'retail' | 'teaas' {
  const lt = leadTypes.find(t => t.id === lead.leadTypeId);
  const hint = `${lt?.code || ''} ${lt?.name || ''}`.toLowerCase();
  if (hint.includes('retail')) return 'retail';
  if (hint.includes('teaas') || hint.includes('saas')) return 'teaas';
  return 'ind';
}

export function leadDetailRouteForSegment(seg: 'ind' | 'retail' | 'teaas') {
  if (seg === 'retail') return '/(app)/leads/retail/[id]' as const;
  if (seg === 'teaas') return '/(app)/leads/teaas/[id]' as const;
  return '/(app)/leads/industrial/[id]' as const;
}

export function lqiBandForScore(score: number): 'High' | 'Medium' | 'Low' {
  if (score >= 70) return 'High';
  if (score >= 45) return 'Medium';
  return 'Low';
}

export function gridScoreBand(score: number): 'Excellent' | 'Strong' | 'Developing' | 'Needs Attention' {
  if (score >= 80) return 'Excellent';
  if (score >= 65) return 'Strong';
  if (score >= 45) return 'Developing';
  return 'Needs Attention';
}

export function computePersonAssessment(params: {
  employeeIds: string[];
  leads: ServerLead[];
  leadsStatus?: DomainFetchStatus;
  tasks: ServerTask[];
  tasksStatus?: DomainFetchStatus;
  visits: ServerFieldVisit[];
  visitsStatus?: DomainFetchStatus;
  proposals?: ServerProposalRecord[];
  attendanceHistory?: AttendanceRecordRow[];
  attendanceStatus?: DomainFetchStatus;
  leadOptions?: LeadOptions | null;
  todayDate: string;
  serverReportScore?: number | null;
}): PersonAssessment {
  const idSet = new Set(params.employeeIds.filter(Boolean).map(String));
  const leadsStatus = params.leadsStatus ?? 'ok';
  const tasksStatus = params.tasksStatus ?? 'ok';
  const visitsStatus = params.visitsStatus ?? 'ok';
  const attendanceStatus = params.attendanceStatus ?? 'ok';
  const today = params.todayDate.slice(0, 10);
  const stages = params.leadOptions?.['lead-stages'] || [];
  const stageMap = new Map(stages.map(s => [s.id, s]));

  // 1. Reconciled Leads + LQI
  const ownedLeadMap = new Map<string, ServerLead>();
  for (const l of params.leads) {
    if (!l?.id) continue;
    if (!l.ownerId || idSet.has(String(l.ownerId))) {
      ownedLeadMap.set(l.id, l);
    }
  }
  const ownedLeads = [...ownedLeadMap.values()];

  let wonCount = 0;
  let lostCount = 0;
  let openCount = 0;
  let followUpsOverdueCount = 0;
  let wonLpgKgPerMonth = 0;
  let openAnnualSavings = 0;
  let scoreSum = 0;
  let scoredCount = 0;
  const bandCounts = { high: 0, medium: 0, low: 0, unscored: 0 };

  for (const lead of ownedLeads) {
    const st = lead.stageId ? stageMap.get(lead.stageId) : undefined;
    const outcome = String((st as { terminalOutcome?: string } | undefined)?.terminalOutcome || st?.code || st?.name || '').toLowerCase();
    const isWon = outcome === 'won';
    const isLost = outcome === 'lost';
    const closedInfo = params.leadOptions
      ? isClosedStage(params.leadOptions, lead.stageId)
      : { closed: isWon || isLost, won: isWon };

    if (isWon || closedInfo.won) {
      wonCount++;
      wonLpgKgPerMonth += Number(lead.calculation?.lpgKgPerMonth || 0) || 0;
    } else if (isLost) {
      lostCount++;
    } else if (!closedInfo.closed) {
      openCount++;
      const fu = lead.followUpDate?.slice(0, 10);
      if (fu && fu < today) followUpsOverdueCount++;
      const mSav = Number(lead.calculation?.monthlySavings || 0);
      const aSav = Number(lead.calculation?.annualSavings || 0);
      openAnnualSavings += Number.isFinite(aSav) && aSav > 0 ? aSav : Number.isFinite(mSav) ? mSav * 12 : 0;
    }

    const rawScore = lead.score ?? lead.calculation?.score;
    const numScore = rawScore !== null && rawScore !== undefined ? Number(rawScore) : NaN;
    if (Number.isFinite(numScore)) {
      scoreSum += numScore;
      scoredCount++;
      const band = lqiBandForScore(numScore);
      if (band === 'High') bandCounts.high++;
      else if (band === 'Medium') bandCounts.medium++;
      else bandCounts.low++;
    } else {
      bandCounts.unscored++;
    }
  }

  const avgLqi = scoredCount > 0 ? Math.round((scoreSum / scoredCount) * 10) / 10 : null;
  const lqiBand = avgLqi != null ? lqiBandForScore(avgLqi) : null;

  const proposalsCount = (params.proposals || []).filter(
    p => !p.ownerId || idSet.has(String(p.ownerId)),
  ).length;

  // 2. Reconciled Tasks
  const personTaskMap = new Map<string, ServerTask>();
  for (const t of params.tasks) {
    if (!t?.id) continue;
    const empField = (t as { employeeId?: string | null }).employeeId;
    const assigned =
      (Array.isArray(t.assigneeIds) && t.assigneeIds.some(a => idSet.has(String(a)))) ||
      (t.ownerId && idSet.has(String(t.ownerId))) ||
      (empField && idSet.has(String(empField)));
    if (assigned) personTaskMap.set(t.id, t);
  }
  const personTasks = [...personTaskMap.values()];
  let tasksDone = 0;
  let tasksOpen = 0;
  let tasksOverdue = 0;
  for (const t of personTasks) {
    const st = String(t.status || '').toLowerCase();
    const isDone = st === 'done' || st === 'completed' || st === 'closed';
    if (isDone) {
      tasksDone++;
    } else {
      tasksOpen++;
      const due = t.dueDate?.slice(0, 10);
      if (due && due < today) tasksOverdue++;
    }
  }

  // 3. Reconciled Visits
  const visitMap = new Map<string, ServerFieldVisit>();
  for (const v of params.visits) {
    if (!v?.id) continue;
    if (!v.employeeId || idSet.has(String(v.employeeId))) {
      visitMap.set(v.id, v);
    }
  }
  const personVisits = [...visitMap.values()].sort((a, b) =>
    String(b.checkInAt || '').localeCompare(String(a.checkInAt || '')),
  );
  let visitsCompleted = 0;
  let visitsActive = 0;
  let visitsInsideRadius = 0;
  let totalMinutes = 0;
  for (const v of personVisits) {
    const isDone = String(v.status || '').toLowerCase() === 'completed' || Boolean(v.checkOutAt);
    if (isDone) visitsCompleted++;
    else visitsActive++;
    if (v.insideRadius === true) visitsInsideRadius++;
    if (v.checkInAt && v.checkOutAt) {
      const diff = (Date.parse(v.checkOutAt) - Date.parse(v.checkInAt)) / 60000;
      if (Number.isFinite(diff) && diff > 0) totalMinutes += Math.round(diff);
    }
  }
  const insideRadiusPct = personVisits.length > 0 ? Math.round((visitsInsideRadius / personVisits.length) * 100) : null;

  // 4. Recent Attendance History
  const attByDate = new Map<string, AttendanceRecordRow>();
  for (const row of params.attendanceHistory || []) {
    if (row?.date) attByDate.set(row.date.slice(0, 10), row);
  }
  const history = [...attByDate.values()].sort((a, b) => b.date.localeCompare(a.date));
  let presentDays = 0;
  let lateDays = 0;
  let leaveDays = 0;
  let absentDays = 0;
  let offDays = 0;
  for (const r of history) {
    const st = String(r.status || '').toLowerCase();
    if (st === 'present') presentDays++;
    else if (st === 'late') {
      presentDays++;
      lateDays++;
    } else if (st === 'leave') leaveDays++;
    else if (st === 'absent') absentDays++;
    else if (st === 'off' || st === 'holiday') offDays++;
  }
  const scheduledDays = presentDays + leaveDays + absentDays;
  const attendancePct = scheduledDays > 0 ? Math.round((presentDays / scheduledDays) * 100) : null;
  const punctualityPct = presentDays > 0 ? Math.round(((presentDays - lateDays) / presentDays) * 100) : null;

  // 5. Transparent 4-Pillar Grid Score (0-100)
  const pipelineScore =
    leadsStatus === 'ok'
      ? Math.min(
          25,
          (avgLqi != null ? Math.round((Math.min(100, Math.max(0, avgLqi)) / 100) * 15) : 0) +
            Math.min(5, ownedLeads.length) +
            Math.min(5, Math.round(wonCount * 2.5)),
        )
      : 0;

  const hasAssignedWork = personTasks.length > 0 || openCount > 0;
  const disciplineScore =
    tasksStatus === 'ok'
      ? Math.min(
          25,
          (personTasks.length > 0 ? Math.round((tasksDone / personTasks.length) * 15) : 0) +
            (hasAssignedWork ? Math.max(0, 10 - (tasksOverdue + followUpsOverdueCount) * 2) : 0),
        )
      : 0;

  const fieldScore =
    visitsStatus === 'ok'
      ? Math.min(
          25,
          Math.min(15, Math.round((Math.min(personVisits.length, 10) / 10) * 15)) +
            (insideRadiusPct != null ? Math.round((insideRadiusPct / 100) * 10) : 0),
        )
      : 0;

  const attScore =
    attendanceStatus === 'ok'
      ? Math.min(
          25,
          (attendancePct != null ? Math.round((attendancePct / 100) * 15) : 0) +
            (punctualityPct != null ? Math.round((punctualityPct / 100) * 10) : 0),
        )
      : 0;

  const pillars: GridScorePillar[] = [
    {
      key: 'pipeline',
      label: 'Pipeline & LQI',
      score: pipelineScore,
      maxScore: 25,
      restricted: leadsStatus === 'restricted',
      rawSummary:
        leadsStatus === 'restricted'
          ? 'Restricted by role'
          : avgLqi != null
          ? `Avg LQI ${avgLqi} · ${ownedLeads.length} leads · ${wonCount} won`
          : `${ownedLeads.length} leads · ${wonCount} won`,
    },
    {
      key: 'discipline',
      label: 'Task & follow-up discipline',
      score: disciplineScore,
      maxScore: 25,
      restricted: tasksStatus === 'restricted',
      rawSummary:
        tasksStatus === 'restricted'
          ? 'Restricted by role'
          : `${tasksDone}/${personTasks.length} tasks done · ${tasksOverdue} overdue · ${followUpsOverdueCount} FU late`,
    },
    {
      key: 'field',
      label: 'Field visits & GPS pin',
      score: fieldScore,
      maxScore: 25,
      restricted: visitsStatus === 'restricted',
      rawSummary:
        visitsStatus === 'restricted'
          ? 'Restricted by role'
          : personVisits.length > 0
          ? `${personVisits.length} visits · ${visitsInsideRadius}/${personVisits.length} inside pin`
          : '0 visits logged',
    },
    {
      key: 'attendance',
      label: 'Attendance & punctuality',
      score: attScore,
      maxScore: 25,
      restricted: attendanceStatus === 'restricted',
      rawSummary:
        attendanceStatus === 'restricted'
          ? 'Restricted by role'
          : scheduledDays > 0
          ? `${presentDays}/${scheduledDays} days present · ${lateDays} late`
          : 'No scheduled workdays yet',
    },
  ];

  const anyReadable =
    leadsStatus === 'ok' || tasksStatus === 'ok' || visitsStatus === 'ok' || attendanceStatus === 'ok';
  const totalGridScore = anyReadable ? Math.min(100, Math.max(0, pipelineScore + disciplineScore + fieldScore + attScore)) : null;

  return {
    leads: {
      status: leadsStatus,
      ownedCount: ownedLeads.length,
      openCount,
      wonCount,
      lostCount,
      proposalsCount,
      followUpsOverdueCount,
      avgLqi,
      lqiBand,
      bandCounts,
      wonLpgKgPerMonth,
      openAnnualSavings,
      items: ownedLeads,
    },
    tasks: {
      status: tasksStatus,
      total: personTasks.length,
      open: tasksOpen,
      done: tasksDone,
      overdue: tasksOverdue,
      items: personTasks,
    },
    visits: {
      status: visitsStatus,
      total: personVisits.length,
      completed: visitsCompleted,
      active: visitsActive,
      insideRadius: visitsInsideRadius,
      insideRadiusPct,
      totalMinutes,
      items: personVisits,
    },
    attendance: {
      status: attendanceStatus,
      daysEvaluated: history.length,
      presentDays,
      lateDays,
      leaveDays,
      absentDays,
      offDays,
      scheduledDays,
      attendancePct,
      punctualityPct,
      history,
    },
    gridScore: {
      score: totalGridScore,
      maxScore: 100,
      band: totalGridScore != null ? gridScoreBand(totalGridScore) : null,
      pillars,
      serverReportScore: params.serverReportScore ?? null,
    },
  };
}

export type PersonProfileBundle = {
  employee: EmployeeProfile;
  entry: DirectoryEmployeeEntry;
  todayDate: string;
  timezone: string;
  directReports: DirectoryEmployeeEntry[];
  todayAttendance: AttendanceRecordRow | null;
  timing: ReportingTimingRecord | null;
  leaveBalances: ServerLeaveBalance[];
  leaveBalancesStatus: DomainFetchStatus;
  leaveRequests: ServerLeaveRequest[];
  leaveTypes: MasterRecord[];
  leadOptions: LeadOptions | null;
  assessment: PersonAssessment;
  warnings: string[];
};

export async function fetchPersonProfileBundle(
  targetEmployeeId: string,
  opts: { signal?: AbortSignal; viewerUserId?: string } = {},
): Promise<PersonProfileBundle> {
  const { signal } = opts;
  const warnings: string[] = [];

  const classify = <T,>(
    result: PromiseSettledResult<T>,
    label: string,
    fallback: T,
  ): { value: T; status: DomainFetchStatus } => {
    if (result.status === 'fulfilled') return { value: result.value, status: 'ok' };
    const err = result.reason;
    if (err instanceof ApiError && err.status === 403) return { value: fallback, status: 'restricted' };
    warnings.push(label);
    return { value: fallback, status: 'error' };
  };

  const [dirBundle, profileRes, directProfileRes] = await Promise.all([
    fetchPeopleDirectoryBundle(signal),
    getEmployeeProfile(targetEmployeeId, signal).catch(() => null),
    request<{ data: EmployeeProfile }>(`/employees/${encodeURIComponent(targetEmployeeId)}`, { signal }).catch(() => null),
  ]);

  const matchedEntry = dirBundle.entries.find(
    e => e.id === targetEmployeeId || e.employee.userId === targetEmployeeId,
  );
  const employee: EmployeeProfile = {
    ...(matchedEntry?.employee || {}),
    ...(directProfileRes?.data || {}),
    ...(profileRes?.data || {}),
    id: profileRes?.data?.id || directProfileRes?.data?.id || matchedEntry?.id || targetEmployeeId,
  };

  const resolvedId = employee.id;
  const todayDate = dirBundle.todayDate;

  // Fetch recent 12 days of attendance in parallel batches (matching engine.ts single-date endpoint)
  const recentDates = Array.from({ length: 12 }, (_, i) => shiftIsoDate(todayDate, -i));
  const fetchAttendanceHistory = async (): Promise<AttendanceRecordRow[]> => {
    const firstBatch = await Promise.all(
      recentDates.slice(0, 6).map(d =>
        listAttendance({ date: d, employeeId: resolvedId }, signal)
          .then(r => (r.data || []).map(row => ({ ...row, date: row.date || d })))
          .catch(err => {
            if (err instanceof ApiError && err.status === 403) throw err;
            return [] as AttendanceRecordRow[];
          }),
      ),
    );
    const secondBatch = await Promise.all(
      recentDates.slice(6).map(d =>
        listAttendance({ date: d, employeeId: resolvedId }, signal)
          .then(r => (r.data || []).map(row => ({ ...row, date: row.date || d })))
          .catch(() => [] as AttendanceRecordRow[]),
      ),
    );
    return [...firstBatch.flat(), ...secondBatch.flat()].filter(
      r => String(r.employeeId) === String(resolvedId),
    );
  };

  const [
    leadsSettled,
    tasksSettled,
    visitsSettled,
    proposalsSettled,
    attHistorySettled,
    timingsSettled,
    balancesSettled,
    leavesSettled,
    leaveTypesSettled,
    leadOptionsSettled,
    report4Settled,
  ] = await Promise.allSettled([
    listAllSegmentLeads('', signal).then(r => r.data),
    listAllTasks({}, signal).then(r => r.data),
    listVisits({ employeeId: resolvedId, pageSize: 200 }, signal).then(r => r.data || []),
    request<{ data: ServerProposalRecord[] }>(
      `/proposals?ownerId=${encodeURIComponent(resolvedId)}&page=1&pageSize=200`,
      { signal },
    ).then(r => r.data || []),
    fetchAttendanceHistory(),
    listReportingTimings({ employeeId: resolvedId, effectiveOn: todayDate }, signal),
    request<{ data: ServerLeaveBalance[] }>(
      `/employees/${encodeURIComponent(resolvedId)}/leave-balances?asOfDate=${encodeURIComponent(todayDate.slice(0, 10))}`,
      { signal },
    ).then(r => (Array.isArray(r?.data) ? r.data : [])),
    listLeaveRequests({ employeeId: resolvedId }, signal),
    getMasterRecords('leave-types', '', 1, signal).then(r => r.data),
    request<{ data: LeadOptions }>('/leads/form-options', { signal }).then(r => r.data),
    request<{ data: { data?: Array<Record<string, unknown>> } }>('/reports/4/run', {
      method: 'POST',
      body: JSON.stringify({
        period: 'custom',
        fromDate: shiftIsoDate(todayDate, -180),
        toDate: todayDate,
        asOfDate: todayDate,
      }),
      signal,
    }).catch(() => null),
  ]);

  // Fallback to owner-filtered leads query if global leads returned empty/restricted
  let leadsRes = classify(leadsSettled, 'leads', [] as ServerLead[]);
  if (leadsRes.status !== 'ok') {
    try {
      const ownedRes = await listLeads('', '', 1, signal, { pageSize: 200, ownerId: resolvedId });
      leadsRes = { value: ownedRes.data || [], status: 'ok' };
    } catch {
      // keep initial status
    }
  }

  const tasksRes = classify(tasksSettled, 'tasks', [] as ServerTask[]);
  const visitsRes = classify(visitsSettled, 'visits', [] as ServerFieldVisit[]);
  const proposalsRes = classify(proposalsSettled, 'proposals', [] as ServerProposalRecord[]);
  const attHistoryRes = classify(attHistorySettled, 'attendance', [] as AttendanceRecordRow[]);
  const timingsRes = classify(timingsSettled, 'timings', [] as ReportingTimingRecord[]);
  const balancesRes = classify(balancesSettled, 'balances', [] as ServerLeaveBalance[]);
  const leavesRes = classify(leavesSettled, 'leaves', [] as ServerLeaveRequest[]);
  const leaveTypesRes = classify(leaveTypesSettled, 'leaveTypes', [] as MasterRecord[]);
  const leadOptionsRes = classify(leadOptionsSettled, 'leadOptions', null as LeadOptions | null);

  let serverReportScore: number | null = null;
  if (report4Settled.status === 'fulfilled' && report4Settled.value?.data?.data) {
    const fullNameLower = String(employee.fullName || '').trim().toLowerCase();
    const row = report4Settled.value.data.data.find(
      r => String(r.p || '').trim().toLowerCase() === fullNameLower,
    );
    if (row && Number.isFinite(Number(row.score))) {
      serverReportScore = Math.round(Number(row.score) * 10) / 10;
    }
  }

  const todayAttendance =
    attHistoryRes.value.find(r => r.date.slice(0, 10) === todayDate) ||
    matchedEntry?.attendanceRow ||
    null;

  const entry =
    matchedEntry ||
    enrichDirectoryEmployees({
      employees: [employee],
      roles: dirBundle.roles,
      offices: dirBundle.offices,
      departments: dirBundle.departments,
      designations: dirBundle.designations,
      attendance: todayAttendance ? [todayAttendance] : [],
      timings: timingsRes.value,
      leaveRequests: leavesRes.value,
      orgChart: dirBundle.orgChart,
      timezone: dirBundle.timezone,
    })[0];

  const directReports = dirBundle.entries.filter(e => e.managerId === resolvedId);

  const assessment = computePersonAssessment({
    employeeIds: [resolvedId, employee.employeeId || '', employee.userId || ''],
    leads: leadsRes.value,
    leadsStatus: leadsRes.status,
    tasks: tasksRes.value,
    tasksStatus: tasksRes.status,
    visits: visitsRes.value,
    visitsStatus: visitsRes.status,
    proposals: proposalsRes.value,
    attendanceHistory: attHistoryRes.value,
    attendanceStatus: attHistoryRes.status,
    leadOptions: leadOptionsRes.value,
    todayDate,
    serverReportScore,
  });

  return {
    employee,
    entry,
    todayDate,
    timezone: dirBundle.timezone,
    directReports,
    todayAttendance,
    timing: timingsRes.value.find(t => t.employeeId === resolvedId) || matchedEntry?.timing || null,
    leaveBalances: balancesRes.value,
    leaveBalancesStatus: balancesRes.status,
    leaveRequests: leavesRes.value,
    leaveTypes: leaveTypesRes.value,
    leadOptions: leadOptionsRes.value,
    assessment,
    warnings,
  };
}
