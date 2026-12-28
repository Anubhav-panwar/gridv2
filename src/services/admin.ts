import { request } from '../lib/api';
import type { ModulePermission } from './auth';

// ─── Access Levels & Role Permissions ─────────────────────────────────────────

export type AccessLevelKey =
  | 'none'
  | 'own_read'
  | 'own_edit'
  | 'team_edit'
  | 'all_read'
  | 'all_full';

export type AccessLevelDef = {
  key: AccessLevelKey;
  label: string;
  short: string;
  scope: 'none' | 'own' | 'team' | 'all';
  actions: string[];
};

/** Six standard Grid access levels per page/module matching Web & Mobile Role Matrix. */
export const SIX_ACCESS_LEVELS: AccessLevelDef[] = [
  { key: 'none', label: 'No access', short: 'None', scope: 'none', actions: [] },
  { key: 'own_read', label: 'Own · View', short: 'Own V', scope: 'own', actions: ['read'] },
  { key: 'own_edit', label: 'Own · Edit', short: 'Own E', scope: 'own', actions: ['read', 'write'] },
  {
    key: 'team_edit',
    label: 'Team · Edit + Approve',
    short: 'Team',
    scope: 'team',
    actions: ['read', 'write', 'approve', 'export'],
  },
  {
    key: 'all_read',
    label: 'All · View + Export',
    short: 'All V',
    scope: 'all',
    actions: ['read', 'export'],
  },
  {
    key: 'all_full',
    label: 'All · Full access',
    short: 'Full',
    scope: 'all',
    actions: ['read', 'write', 'approve', 'export', 'delete', 'restore', 'purge'],
  },
];

export function grantForAccessLevel(
  moduleCode: string,
  levelKey: AccessLevelKey,
  supportedActions?: string[],
): ModulePermission {
  const def = SIX_ACCESS_LEVELS.find(l => l.key === levelKey) || SIX_ACCESS_LEVELS[0];
  const actions = supportedActions?.length
    ? def.actions.filter(a => supportedActions.includes(a))
    : [...def.actions];
  return {
    moduleCode,
    scope: def.scope,
    actions,
  };
}

export function classifyGrantLevel(grant?: ModulePermission | null): AccessLevelKey {
  if (!grant || grant.scope === 'none' || !grant.actions?.length) return 'none';
  const hasWrite = grant.actions.includes('write');
  const hasDeleteOrApprove =
    grant.actions.includes('delete') ||
    grant.actions.includes('restore') ||
    grant.actions.includes('purge') ||
    grant.actions.includes('approve');
  if (grant.scope === 'all') {
    return hasWrite || hasDeleteOrApprove ? 'all_full' : 'all_read';
  }
  if (grant.scope === 'team') return 'team_edit';
  return hasWrite ? 'own_edit' : 'own_read';
}

export type ServerRole = {
  id: string;
  code?: string | null;
  name: string;
  description?: string | null;
  baseRoleId?: string | null;
  isSystem?: boolean;
  permissions?: ModulePermission[];
  version: number;
};

export type PermissionCatalog = {
  modules: string[];
  actions: string[];
  scopes: string[];
};

export type ServerUserRow = {
  id: string;
  employeeId?: string | null;
  employeeCode?: string | null;
  fullName: string;
  email: string;
  workEmail?: string;
  phone?: string | null;
  roleId?: string | null;
  roleCode?: string | null;
  roleName?: string | null;
  officeId?: string | null;
  officeName?: string | null;
  reportingManagerId?: string | null;
  designation?: string | null;
  active?: boolean;
  accountActive?: boolean;
  accountStatus?: string;
  isUserOnly?: boolean;
  version?: number;
};

export async function listRoles(signal?: AbortSignal): Promise<ServerRole[]> {
  const res = await request<{ data: ServerRole[] }>('/roles?page=1&pageSize=100', { signal });
  return Array.isArray(res?.data) ? res.data : [];
}

export async function createRole(input: {
  name: string;
  description?: string;
  baseRoleId?: string;
}): Promise<ServerRole> {
  const res = await request<{ data: ServerRole }>('/roles', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.data;
}

export async function renameRole(
  id: string,
  version: number,
  input: { name: string; description?: string },
): Promise<ServerRole> {
  const res = await request<{ data: ServerRole }>(`/roles/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ ...input, version }),
  });
  return res.data;
}

export async function getPermissionCatalog(signal?: AbortSignal): Promise<PermissionCatalog> {
  const res = await request<{ data: PermissionCatalog }>('/permissions/catalog', { signal });
  return res?.data || { modules: [], actions: [], scopes: ['own', 'team', 'all'] };
}

export async function getRolePermissions(roleId: string, signal?: AbortSignal): Promise<ModulePermission[]> {
  const res = await request<{ data: ModulePermission[] }>(
    `/roles/${encodeURIComponent(roleId)}/permissions`,
    { signal },
  );
  return Array.isArray(res?.data) ? res.data : [];
}

export async function saveRolePermissions(
  roleId: string,
  version: number,
  permissions: ModulePermission[],
): Promise<ServerRole> {
  const clean = permissions
    .filter(p => p.scope !== 'none' && Array.isArray(p.actions) && p.actions.length > 0)
    .map(p => ({
      moduleCode: p.moduleCode,
      scope: p.scope as 'own' | 'team' | 'all',
      actions: Array.from(new Set(p.actions)),
    }));
  const res = await request<{ data: ServerRole }>(
    `/roles/${encodeURIComponent(roleId)}/permissions`,
    {
      method: 'PUT',
      body: JSON.stringify({ permissions: clean, version }),
    },
  );
  return res.data;
}

export async function listUsers(signal?: AbortSignal): Promise<ServerUserRow[]> {
  const res = await request<{ data: ServerUserRow[] }>('/users?page=1&pageSize=200', { signal });
  return Array.isArray(res?.data) ? res.data : [];
}

export async function createEmployeeUser(input: {
  fullName: string;
  workEmail: string;
  phone?: string;
  roleId: string;
  officeId?: string;
  reportingManagerId?: string;
  departmentId?: string;
  designationId?: string;
  employmentTypeId?: string;
  employeeCode?: string;
  password?: string;
}): Promise<ServerUserRow> {
  const payload: Record<string, unknown> = {
    fullName: input.fullName.trim(),
    workEmail: input.workEmail.trim().toLowerCase(),
    roleId: input.roleId,
  };
  if (input.phone?.trim()) payload.phone = input.phone.trim();
  if (input.officeId) payload.officeId = input.officeId;
  if (input.reportingManagerId) payload.reportingManagerId = input.reportingManagerId;
  if (input.departmentId) payload.departmentId = input.departmentId;
  if (input.designationId) payload.designationId = input.designationId;
  if (input.employmentTypeId) payload.employmentTypeId = input.employmentTypeId;
  if (input.employeeCode?.trim()) payload.employeeCode = input.employeeCode.trim();
  if (input.password) payload.password = input.password;
  const res = await request<{ data: ServerUserRow }>('/employees', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function updateEmployeeProfile(
  employeeId: string,
  version: number,
  changes: Record<string, unknown>,
) {
  const res = await request<{ data: ServerUserRow }>(
    `/employees/${encodeURIComponent(employeeId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ ...changes, version }),
    },
  );
  return res.data;
}

export async function updateEmployeeStatus(
  employeeId: string,
  active: boolean,
  version: number,
  reason?: string,
) {
  const res = await request<{ data: ServerUserRow }>(
    `/employees/${encodeURIComponent(employeeId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ active, version, ...(reason ? { reason } : {}) }),
    },
  );
  return res.data;
}

export async function updateEmployeeAccess(
  employeeId: string,
  body: { active?: boolean; roleId: string; reportingManagerId?: string | null; version: number },
) {
  const payload: Record<string, unknown> = {
    roleId: body.roleId,
    version: Number(body.version) || 1,
  };
  if (body.active !== undefined) payload.active = body.active;
  if (body.reportingManagerId !== undefined) payload.reportingManagerId = body.reportingManagerId;
  const res = await request<{ data: unknown }>(
    `/employees/${encodeURIComponent(employeeId)}/access`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function inviteEmployee(employeeId: string) {
  return request<{ data: unknown }>(`/employees/${encodeURIComponent(employeeId)}/invite`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function revokeEmployeeSessions(employeeId: string) {
  return request<{ data: unknown }>(
    `/employees/${encodeURIComponent(employeeId)}/revoke-sessions`,
    {
      method: 'POST',
      body: JSON.stringify({ reason: 'Revoked by administrator from mobile Permissions screen' }),
    },
  );
}

// ─── Offices ──────────────────────────────────────────────────────────────────

export const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'UTC',
];

export type ServerOffice = {
  id: string;
  name: string;
  address?: string | null;
  city?: string | null;
  stateId?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  geofenceRadiusMetres?: number | string | null;
  allowOutsideCheckIn?: boolean;
  timezone?: string | null;
  active?: boolean;
  version: number;
};

export function validateOfficeDraft(draft: {
  name?: string;
  geofenceRadiusMetres?: string | number;
  latitude?: string | number | null;
  longitude?: string | number | null;
}): string | null {
  if (!String(draft.name || '').trim()) return 'Office name is required.';
  if (draft.geofenceRadiusMetres !== undefined && draft.geofenceRadiusMetres !== '') {
    const r = Number(draft.geofenceRadiusMetres);
    if (!Number.isFinite(r) || r < 20 || r > 50000) {
      return 'Geofence radius must be between 20 and 50,000 metres.';
    }
  }
  const hasLat = draft.latitude !== undefined && draft.latitude !== null && String(draft.latitude).trim() !== '';
  const hasLng = draft.longitude !== undefined && draft.longitude !== null && String(draft.longitude).trim() !== '';
  if (hasLat !== hasLng) return 'Enter both latitude and longitude, or leave both blank.';
  if (hasLat && (!Number.isFinite(Number(draft.latitude)) || !Number.isFinite(Number(draft.longitude)))) {
    return 'Latitude and longitude must be valid numbers.';
  }
  return null;
}

export async function listOfficesAdmin(signal?: AbortSignal): Promise<ServerOffice[]> {
  const res = await request<{ data: ServerOffice[] }>('/offices?page=1&pageSize=200', { signal });
  return Array.isArray(res?.data) ? res.data : [];
}

export async function createOffice(input: {
  name: string;
  address?: string;
  city?: string;
  stateId?: string;
  latitude?: string;
  longitude?: string;
  geofenceRadiusMetres?: string;
  allowOutsideCheckIn?: boolean;
  timezone?: string;
  active?: boolean;
}): Promise<ServerOffice> {
  const payload: Record<string, unknown> = { name: input.name.trim() };
  if (input.address?.trim()) payload.address = input.address.trim();
  if (input.city?.trim()) payload.city = input.city.trim();
  if (input.stateId) payload.stateId = input.stateId;
  if (input.latitude?.trim()) payload.latitude = input.latitude.trim();
  if (input.longitude?.trim()) payload.longitude = input.longitude.trim();
  if (input.geofenceRadiusMetres?.trim()) {
    payload.geofenceRadiusMetres = input.geofenceRadiusMetres.trim();
  }
  if (input.allowOutsideCheckIn !== undefined) payload.allowOutsideCheckIn = input.allowOutsideCheckIn;
  if (input.timezone?.trim()) payload.timezone = input.timezone.trim();
  if (input.active !== undefined) payload.active = input.active;
  const res = await request<{ data: ServerOffice }>('/offices', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function updateOffice(
  id: string,
  version: number,
  changes: Record<string, unknown>,
): Promise<ServerOffice> {
  const res = await request<{ data: ServerOffice }>(`/offices/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ ...changes, version }),
  });
  return res.data;
}

export async function deleteOffice(id: string, version: number) {
  return request<{ data: unknown }>(
    `/offices/${encodeURIComponent(id)}?version=${encodeURIComponent(String(version))}`,
    { method: 'DELETE' },
  );
}

// ─── Reporting Timings ────────────────────────────────────────────────────────

export type ServerReportingTimingRow = {
  employeeId: string;
  employeeName: string;
  employeeVersion?: number;
  active?: boolean;
  roleId?: string | null;
  roleName?: string | null;
  roleCode?: string | null;
  officeId?: string | null;
  officeName?: string | null;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  workingDays: number[];
  effectiveFrom?: string;
  sourceVersion?: number;
  version?: number;
};

export type ReportingTimingHistoryEntry = {
  id: string;
  createdAt?: string;
  actorName?: string;
  actorId?: string;
  changes?: {
    employeeId?: string;
    startTime?: string;
    endTime?: string;
    graceMinutes?: number;
    effectiveFrom?: string;
  };
};

export function toMinutesHHMM(hm: string): number {
  const [h, m] = String(hm || '09:30').split(':').map(Number);
  return (Number.isFinite(h) ? h : 9) * 60 + (Number.isFinite(m) ? m : 30);
}

export function formatMinutesAsHHMM(mins: number): string {
  const normalized = ((mins % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeLateCutoff(startTime: string, graceMinutes: number): string {
  return formatMinutesAsHHMM(toMinutesHHMM(startTime) + Math.max(0, Number(graceMinutes || 0)));
}

export function formatShiftDuration(startTime: string, endTime: string): string {
  let diff = toMinutesHHMM(endTime) - toMinutesHHMM(startTime);
  if (diff <= 0) diff += 1440;
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export async function listReportingTimings(
  params: { effectiveOn?: string; officeId?: string; employeeId?: string } = {},
  signal?: AbortSignal,
): Promise<{ rows: ServerReportingTimingRow[]; organizationDate?: string; timezone?: string }> {
  const qs = new URLSearchParams({ page: '1', pageSize: '200' });
  if (params.effectiveOn) qs.set('effectiveOn', params.effectiveOn);
  if (params.officeId) qs.set('officeId', params.officeId);
  if (params.employeeId) qs.set('employeeId', params.employeeId);
  const res = await request<{
    data: ServerReportingTimingRow[];
    meta?: { organizationDate?: string; timezone?: string };
  }>(`/reporting-timings?${qs.toString()}`, { signal });
  return {
    rows: Array.isArray(res?.data) ? res.data : [],
    organizationDate: res?.meta?.organizationDate,
    timezone: res?.meta?.timezone,
  };
}

export async function updateReportingTimingsBulk(
  effectiveFrom: string,
  updates: Array<{
    employeeId: string;
    version: number;
    changes: {
      startTime: string;
      endTime: string;
      graceMinutes: number;
      workingDays?: number[];
    };
  }>,
) {
  return request<{ data: unknown }>('/reporting-timings', {
    method: 'PUT',
    body: JSON.stringify({ effectiveFrom, updates }),
  });
}

export async function listReportingTimingHistory(signal?: AbortSignal): Promise<ReportingTimingHistoryEntry[]> {
  const res = await request<{ data: ReportingTimingHistoryEntry[] }>(
    '/reporting-timings/history?page=1&pageSize=100',
    { signal },
  );
  return Array.isArray(res?.data) ? res.data : [];
}

// ─── Organisation, Field Policy, Channels, Leave Policy & Numbering Settings ──

export type OrganisationSettings = {
  id?: string;
  name?: string;
  timezone?: string;
  version?: number;
  [k: string]: unknown;
};

export type SignInSettings = {
  signInWith?: string;
  authMode?: string;
  zohoConfigured?: boolean;
  allowedDomains?: string[];
  webIdleMinutes?: number;
};

export type FieldPolicySettings = {
  id?: string;
  siteRadiusMetres?: number;
  unplannedStopMinutes?: number;
  stopNotificationMinutes?: number;
  missingSignalMinutes?: number;
  locationIntervalMinutes?: number;
  version?: number;
};

export type ChannelsSettings = {
  id?: string;
  emailEnabled?: boolean;
  whatsappEnabled?: boolean;
  smsEnabled?: boolean;
  pushEnabled?: boolean;
  configured?: { Email?: boolean; WhatsApp?: boolean };
  version?: number;
  [k: string]: unknown;
};

export type LeavePolicyRecord = {
  id: string;
  leaveTypeId: string;
  leaveTypeName?: string;
  annualQuotaDays?: number | string;
  carryForwardLimit?: number | string;
  effectiveFrom?: string;
  active?: boolean;
  version?: number;
  [k: string]: unknown;
};

export async function getOrganisationSettings(signal?: AbortSignal): Promise<OrganisationSettings> {
  const res = await request<{ data: OrganisationSettings }>('/settings/organisation', { signal });
  return res?.data || {};
}

export async function patchOrganisationSettings(
  body: Record<string, unknown>,
): Promise<OrganisationSettings> {
  const res = await request<{ data: OrganisationSettings }>('/settings/organisation', {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
  return res?.data || {};
}

export async function getSignInSettings(signal?: AbortSignal): Promise<SignInSettings> {
  const res = await request<{ data: SignInSettings }>('/settings/signin', { signal });
  return res?.data || {};
}

export async function updateSignInSettings(input: {
  allowedDomains: string[];
  webIdleMinutes: number;
}): Promise<SignInSettings> {
  const res = await request<{ data: SignInSettings }>('/settings/signin', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
  return res?.data || {};
}

export async function getFieldPolicySettings(signal?: AbortSignal): Promise<FieldPolicySettings> {
  const res = await request<{ data: FieldPolicySettings }>('/settings/field-policy', { signal });
  return res?.data || {};
}

export async function updateFieldPolicySettings(body: Record<string, unknown>) {
  const res = await request<{ data: FieldPolicySettings }>('/settings/field-policy', {
    method: 'PUT',
    body: JSON.stringify(body),
  });
  return res?.data || {};
}

export async function getChannelsSettings(signal?: AbortSignal): Promise<ChannelsSettings> {
  const res = await request<{ data: ChannelsSettings }>('/settings/channels', { signal });
  return res?.data || {};
}

export async function patchChannelsSettings(body: Record<string, unknown>) {
  const res = await request<{ data: ChannelsSettings }>('/settings/channels', {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
  return res?.data || {};
}

export async function getNotificationSettings(signal?: AbortSignal): Promise<Record<string, unknown>> {
  const res = await request<{ data: Record<string, unknown> }>('/settings/notifications', { signal });
  return res?.data || {};
}

export async function updateNotificationSettings(body: Record<string, unknown>) {
  const res = await request<{ data: Record<string, unknown> }>('/settings/notifications', {
    method: 'PUT',
    body: JSON.stringify(body),
  });
  return res?.data || {};
}

export async function testChannelDelivery(channel: 'Email' | 'WhatsApp', recipient: string) {
  return request<{ data: unknown }>(`/settings/channels/${encodeURIComponent(channel)}/test`, {
    method: 'POST',
    body: JSON.stringify({ recipient: recipient.trim() }),
  });
}

export async function listLeavePolicies(signal?: AbortSignal): Promise<LeavePolicyRecord[]> {
  const res = await request<{ data: LeavePolicyRecord[] }>('/settings/leave-policy', { signal });
  return Array.isArray(res?.data) ? res.data : [];
}

export async function updateLeavePolicy(
  leaveTypeId: string,
  body: {
    annualEntitlement?: number;
    annualQuotaDays?: number;
    accrualMethod?: string;
    carryForwardLimit?: number;
    effectiveFrom: string;
    version?: number;
  },
) {
  const annualEntitlement = body.annualEntitlement ?? body.annualQuotaDays ?? 0;
  const payload: Record<string, unknown> = {
    annualEntitlement,
    accrualMethod: body.accrualMethod || 'yearly',
    effectiveFrom: body.effectiveFrom,
  };
  if (body.carryForwardLimit !== undefined) payload.carryForwardLimit = body.carryForwardLimit;
  if (body.version != null) payload.version = body.version;
  const res = await request<{ data: LeavePolicyRecord }>(
    `/settings/leave-policy/${encodeURIComponent(leaveTypeId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
  );
  return res?.data;
}

export async function getNumberingSetting(documentType: string, signal?: AbortSignal) {
  const res = await request<{ data: Array<Record<string, unknown>> | Record<string, unknown> }>(
    '/settings/numbering',
    { signal },
  );
  const rows = Array.isArray(res?.data) ? res.data : [];
  return (
    rows.find(
      r => String(r.documentType || r.code || '').toLowerCase() === documentType.toLowerCase(),
    ) || {}
  );
}

export async function updateNumberingSetting(documentType: string, body: Record<string, unknown>) {
  const res = await request<{ data: Record<string, unknown> }>(
    `/settings/numbering/${encodeURIComponent(documentType)}`,
    {
      method: 'PUT',
      body: JSON.stringify(body),
    },
  );
  return res?.data || {};
}

export async function listSettingsHistory(signal?: AbortSignal) {
  const res = await request<{ data: SystemActivityEvent[] }>('/settings/history?page=1&pageSize=100', {
    signal,
  });
  return Array.isArray(res?.data) ? res.data : [];
}

// ─── System Activity (Audit Log) ──────────────────────────────────────────────

export type SystemActivityEvent = {
  id: string;
  actorId?: string | null;
  actorName?: string | null;
  moduleCode?: string | null;
  actionCode?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  changes?: unknown;
  createdAt?: string | null;
};

const SENSITIVE_KEY_RE =
  /password|token|secret|credential|ciphertext|storagename|csrf|hash|private|apikey|api_key|bank|netoff|margin/i;

export function sanitizeActivityChanges(value: unknown, depth = 0): unknown {
  if (value == null || depth > 3) return undefined;
  if (Array.isArray(value)) {
    return value
      .slice(0, 10)
      .map(item => sanitizeActivityChanges(item, depth + 1))
      .filter(v => v !== undefined);
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) continue;
      const cleaned = sanitizeActivityChanges(v, depth + 1);
      if (cleaned !== undefined) out[k] = cleaned;
    }
    return out;
  }
  return value;
}

export function formatActivityModuleLabel(moduleCode?: string | null): string {
  const map: Record<string, string> = {
    leads: 'Leads',
    visits: 'Visits',
    field: 'Field Activity',
    tasks: 'Tasks',
    employees: 'People',
    attendance: 'Attendance',
    vendors: 'Vendors',
    proposals: 'Proposals',
    inventory: 'Inventory',
    settings: 'Settings',
    roles: 'Roles',
    auth: 'Auth',
    masters: 'Masters',
    'priority-rules': 'Priority',
    'price-bases': 'Price Basis',
    'follow-up-rules': 'Follow-up Rules',
    'reporting-timings': 'Reporting Timings',
    offices: 'Offices',
    leave: 'Leave',
    announcements: 'Announcements',
    trash: 'Trash',
  };
  const key = String(moduleCode || '').toLowerCase();
  return map[key] || (moduleCode ? String(moduleCode).replace(/[-_]/g, ' ') : 'System');
}

export async function listSystemActivity(
  query: {
    page?: number;
    pageSize?: number;
    search?: string;
    fromDate?: string;
    toDate?: string;
    officeId?: string;
    actorId?: string;
    moduleCode?: string;
    actionCode?: string;
    sortOrder?: 'asc' | 'desc';
  } = {},
  signal?: AbortSignal,
): Promise<{ data: SystemActivityEvent[]; meta: { page: number; pageSize: number; total: number } }> {
  const params = new URLSearchParams();
  params.set('page', String(query.page ?? 1));
  params.set('pageSize', String(query.pageSize ?? 50));
  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.fromDate?.trim()) params.set('fromDate', query.fromDate.trim());
  if (query.toDate?.trim()) params.set('toDate', query.toDate.trim());
  if (query.officeId) params.set('officeId', query.officeId);
  if (query.actorId) params.set('actorId', query.actorId);
  if (query.moduleCode) params.set('moduleCode', query.moduleCode);
  if (query.actionCode) params.set('actionCode', query.actionCode);
  if (query.sortOrder) params.set('sortOrder', query.sortOrder);
  return request<{ data: SystemActivityEvent[]; meta: { page: number; pageSize: number; total: number } }>(
    `/activity?${params.toString()}`,
    { signal },
  );
}

export async function exportSystemActivity(
  format: 'csv' | 'xlsx' | 'pdf',
  filters: Record<string, string | undefined> = {},
) {
  return request<{ data: { resultFileId?: string; id?: string } }>('/activity/export', {
    method: 'POST',
    body: JSON.stringify({
      format,
      filters: Object.fromEntries(Object.entries(filters).filter(([, v]) => !!v)),
      sortOrder: 'desc',
    }),
  });
}
