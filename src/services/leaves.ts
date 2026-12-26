import { ApiError, request } from '../lib/api';
import type { AuthUser } from '../auth/store';
import { istTodayString } from '../checkins/utils';
import { createReminder } from './collaboration';
import { getMasterRecords, type MasterRecord } from './masters';
import { getFile, getFilePreviewSource, uploadUploadedFile, type ServerFile } from './files';
import type { CommentItem } from '../v101/types';

// ─── Types ────────────────────────────────────────────────────────────────────

export type ServerLeaveJourneyItem = {
  action: string;
  by: string;
  at: string;
  reason?: string;
  note?: string;
};

export type ServerLeaveRequest = {
  id: string;
  code?: string | null;
  employeeId: string;
  ownerId?: string | null;
  leaveTypeId: string;
  fromDate: string;
  toDate: string;
  halfDay?: boolean | null;
  halfDaySession?: string | null;
  days: number;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Appealed' | 'Re-approved' | 'Cancelled' | string;
  rejectedDate?: string | null;
  appealUsed?: boolean | null;
  appealCount?: number | null;
  appealReason?: string | null;
  attachmentIds?: string[] | null;
  approvedBy?: string | null;
  approvedName?: string | null;
  approvedAt?: string | null;
  cancelledBy?: string | null;
  cancelledAt?: string | null;
  journey?: ServerLeaveJourneyItem[] | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  version: number;
};

export type ServerLeaveBalance = {
  leaveTypeId: string;
  entitlement: number;
  carryForward: number;
  credit: number;
  used: number;
  remaining: number;
};

export type ServerCompOffClaim = {
  id: string;
  code?: string | null;
  employeeId: string;
  ownerId?: string | null;
  workedDate: string;
  hoursWorked?: number | string | null;
  creditDays?: number | string | null;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected' | string;
  attachmentIds?: string[] | null;
  notes?: string | null;
  createdAt?: string | null;
  version: number;
};

export type ServerLeaveType = MasterRecord & {
  id: string;
  code?: string | null;
  name?: string;
  balanceTracked?: boolean;
  active?: boolean;
};

export type ServerHoliday = {
  id: string;
  date: string;
  name: string;
  officeIds?: string[];
  optional?: boolean;
};

export type ServerLeavePolicy = {
  id?: string;
  leaveTypeId: string;
  annualEntitlement?: number;
  accrualMethod?: string;
  carryForwardLimit?: number;
  effectiveFrom?: string;
  appealEnabled?: boolean;
  appealDays?: number;
  maxAppeals?: number;
};

export type LeaveEmployeeLookup = {
  id: string;
  userId?: string | null;
  fullName: string;
  workEmail?: string;
  roleCode?: string | null;
  officeId?: string | null;
  reportingManagerId?: string | null;
  active?: boolean;
};

export type LeaveLookups = {
  leaveTypes: ServerLeaveType[];
  employees: LeaveEmployeeLookup[];
  holidays: ServerHoliday[];
  policies: ServerLeavePolicy[];
  leaveTypesDiagnostic?: string;
};

export type AppealEligibility = {
  canAppeal: boolean;
  deadline?: string;
  reason?: string;
};

export type NormalizedJourneyStep = {
  key: string;
  action: 'applied' | 'approved' | 'rejected' | 'appeal' | 'reapproved' | 'kept' | 'cancelled';
  label: string;
  byName: string;
  at: string;
  note?: string;
  attachmentIds?: string[];
};

// ─── Date & Policy Helpers ────────────────────────────────────────────────────

export function addIsoDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/** Client-side preview of working days matching backend `workingDays()` logic. */
export function estimateWorkingDays(
  fromDate: string,
  toDate: string,
  halfDay = false,
  holidays: ServerHoliday[] = [],
  officeId?: string | null,
  workingDaysOfWeek: number[] = [1, 2, 3, 4, 5, 6],
): number {
  const from = fromDate.slice(0, 10);
  const to = toDate.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || to < from) return 0;
  const startMs = Date.parse(`${from}T12:00:00Z`);
  const endMs = Date.parse(`${to}T12:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || (endMs - startMs) / 86400000 > 366) return 0;

  let count = 0;
  for (let d = from; d <= to; d = addIsoDays(d, 1)) {
    const wd = new Date(`${d}T12:00:00Z`).getUTCDay();
    const isHoliday = holidays.some(
      h => h.date?.slice(0, 10) === d && (!h.officeIds?.length || (officeId && h.officeIds.includes(officeId))),
    );
    if (workingDaysOfWeek.includes(wd) && !isHoliday) {
      count += 1;
    }
  }
  if (halfDay) {
    if (from !== to) return 0;
    return count > 0 ? 0.5 : 0;
  }
  return count;
}

/** Mirrors backend `workflow.service.ts` lines 102-104 appeal rules cleanly. */
export function getLeaveAppealEligibility(
  leave: ServerLeaveRequest,
  currentEmployeeId: string | null | undefined,
  todayIso = istTodayString(),
  policy?: ServerLeavePolicy,
): AppealEligibility {
  if (!currentEmployeeId || leave.employeeId !== currentEmployeeId) {
    return { canAppeal: false, reason: 'Only the applicant can appeal this leave.' };
  }
  if (leave.status !== 'Rejected') {
    return { canAppeal: false };
  }
  if (policy?.appealEnabled === false) {
    return { canAppeal: false, reason: 'Appeals are disabled for this leave type.' };
  }
  const maxAppeals = Number(policy?.maxAppeals ?? 1);
  const usedCount = Number(leave.appealCount ?? (leave.appealUsed ? 1 : 0));
  if (usedCount >= maxAppeals) {
    return { canAppeal: false, reason: 'Appeal limit reached (1 appeal per rejected request).' };
  }
  const appealWindowDays = Number(policy?.appealDays ?? 7);
  const baseRejected = (leave.rejectedDate || leave.updatedAt || todayIso).slice(0, 10);
  const deadline = addIsoDays(baseRejected, appealWindowDays);
  if (todayIso > deadline) {
    return { canAppeal: false, deadline, reason: `The ${appealWindowDays}-day appeal window closed on ${deadline}.` };
  }
  return { canAppeal: true, deadline };
}

export function resolveEmployeeName(
  idOrName: string | null | undefined,
  employees: LeaveEmployeeLookup[],
  fallback = 'Team member',
): string {
  if (!idOrName) return fallback;
  const match = employees.find(e => e.id === idOrName || e.userId === idOrName);
  return match?.fullName || idOrName;
}

export function resolveApproverRecipients(
  applicantEmployeeId: string,
  employees: LeaveEmployeeLookup[],
): string[] {
  const applicant = employees.find(e => e.id === applicantEmployeeId || e.userId === applicantEmployeeId);
  const ids = new Set<string>();
  if (applicant?.reportingManagerId) {
    ids.add(applicant.reportingManagerId);
  }
  for (const e of employees) {
    if (e.active !== false && String(e.roleCode || '').toLowerCase() === 'admin' && e.id !== applicantEmployeeId) {
      ids.add(e.id);
    }
  }
  return [...ids];
}

export function buildApprovalJourney(
  leave: ServerLeaveRequest,
  employees: LeaveEmployeeLookup[],
): NormalizedJourneyStep[] {
  const steps: NormalizedJourneyStep[] = [
    {
      key: `applied-${leave.id}`,
      action: 'applied',
      label: 'Applied',
      byName: resolveEmployeeName(leave.employeeId, employees, 'Applicant'),
      at: (leave.createdAt || leave.fromDate).slice(0, 16).replace('T', ' '),
      note: leave.reason,
      attachmentIds: leave.appealUsed ? undefined : leave.attachmentIds || undefined,
    },
  ];

  const journey = Array.isArray(leave.journey) ? leave.journey : [];
  let sawAppeal = false;

  journey.forEach((j, idx) => {
    const act = String(j.action || '').toLowerCase();
    let mapped: NormalizedJourneyStep['action'] = 'approved';
    let label = j.action;
    if (act === 'approve') {
      mapped = 'approved';
      label = 'Approved';
    } else if (act === 'reject') {
      mapped = 'rejected';
      label = 'Rejected';
    } else if (act === 'appeal') {
      mapped = 'appeal';
      label = 'Appeal submitted';
      sawAppeal = true;
    } else if (act === 'reapprove') {
      mapped = 'reapproved';
      label = 'Re-approved after appeal';
    } else if (act === 'keep-rejection') {
      mapped = 'kept';
      label = 'Appeal reviewed · kept rejected';
    } else if (act === 'cancel') {
      mapped = 'cancelled';
      label = 'Cancelled';
    }

    steps.push({
      key: `j-${idx}-${act}`,
      action: mapped,
      label,
      byName: resolveEmployeeName(j.by, employees, 'Approver'),
      at: String(j.at || '').slice(0, 16).replace('T', ' '),
      note: j.reason || j.note || undefined,
    });
  });

  // Backend `leaveAction(appeal)` stores `appealReason` & `attachmentIds` on the record directly
  if ((leave.appealUsed || leave.status === 'Appealed' || leave.appealReason) && !sawAppeal) {
    const insertAt = Math.min(steps.length, 2);
    steps.splice(insertAt, 0, {
      key: `appeal-${leave.id}`,
      action: 'appeal',
      label: 'Appeal submitted',
      byName: resolveEmployeeName(leave.employeeId, employees, 'Applicant'),
      at: (leave.updatedAt || leave.rejectedDate || '').slice(0, 16).replace('T', ' '),
      note: leave.appealReason || undefined,
      attachmentIds: leave.attachmentIds || undefined,
    });
  }

  return steps;
}

// ─── API Endpoints ────────────────────────────────────────────────────────────

async function fetchAllPages<T>(pathPrefix: string, signal?: AbortSignal): Promise<T[]> {
  const first = await request<{ data: T[]; meta?: { page: number; pageSize: number; total: number } }>(
    `${pathPrefix}${pathPrefix.includes('?') ? '&' : '?'}page=1&pageSize=200`,
    { signal },
  );
  const rows = Array.isArray(first?.data) ? [...first.data] : [];
  const total = first?.meta?.total ?? rows.length;
  const pageSize = first?.meta?.pageSize || 200;
  let page = 2;
  while (rows.length < total && page <= 10) {
    const next = await request<{ data: T[] }>(
      `${pathPrefix}${pathPrefix.includes('?') ? '&' : '?'}page=${page}&pageSize=${pageSize}`,
      { signal },
    );
    if (!Array.isArray(next?.data) || !next.data.length) break;
    rows.push(...next.data);
    page++;
  }
  return rows;
}

function errStatusLabel(err: unknown): string {
  if (err instanceof ApiError) return `${err.status} (${err.message})`;
  return err instanceof Error ? err.message : 'failed';
}

export async function getLeaveLookups(
  signal?: AbortSignal,
  employeeId?: string | null,
): Promise<LeaveLookups> {
  let mastersNote = '';
  let todayNote = '';

  const [typesRes, empRes, holidaysRes, policiesRes] = await Promise.all([
    getMasterRecords('leave-types', '', 1, signal, 200).catch(err => {
      mastersNote = errStatusLabel(err);
      return { data: [] as MasterRecord[] };
    }),
    fetchAllPages<LeaveEmployeeLookup>('/employees', signal).catch(() => [] as LeaveEmployeeLookup[]),
    fetchAllPages<ServerHoliday>('/holidays', signal).catch(() => [] as ServerHoliday[]),
    request<{ data: ServerLeavePolicy[] }>('/settings/leave-policy', { signal }).catch(() => ({ data: [] as ServerLeavePolicy[] })),
  ]);

  let leaveTypes = (typesRes?.data || []) as ServerLeaveType[];
  let employees = empRes;
  if (!mastersNote) mastersNote = `${leaveTypes.length} active`;

  // Non-Admin roles (e.g. Member/Manager without `masters:read`) receive 403 on `/masters/leave-types`;
  // `/today` already includes active `leaveTypes` and `employees` for every signed-in user with `today:read`.
  if (leaveTypes.length === 0 || employees.length === 0) {
    const todayRes = await request<{
      data?: { leaveTypes?: ServerLeaveType[]; employees?: LeaveEmployeeLookup[] };
    }>('/today', { signal }).catch(err => {
      todayNote = errStatusLabel(err);
      return null;
    });
    if (todayRes) {
      const todayTypes = Array.isArray(todayRes?.data?.leaveTypes) ? todayRes.data.leaveTypes : [];
      if (!todayNote) todayNote = `${todayTypes.length} active`;
      if (leaveTypes.length === 0 && todayTypes.length > 0) {
        leaveTypes = todayTypes;
      }
      if (employees.length === 0 && Array.isArray(todayRes?.data?.employees)) {
        employees = todayRes.data.employees;
      }
    }
  }

  // Last-resort fallback for custom roles without `masters:read` OR `today:read`:
  // `/leave/balances` returns one entry per active `master:leave-types` under `leave:read`.
  if (leaveTypes.length === 0) {
    const balances = await getLeaveBalances(employeeId, undefined, signal).catch(() => []);
    if (balances.length > 0) {
      leaveTypes = balances.map((b, idx) => ({
        id: b.leaveTypeId,
        code: `LT-${idx + 1}`,
        name: (b as unknown as { leaveTypeName?: string; name?: string }).leaveTypeName ||
          (b as unknown as { name?: string }).name ||
          `Leave type ${idx + 1}`,
        balanceTracked: true,
        active: true,
      }));
    }
  }

  const leaveTypesDiagnostic =
    leaveTypes.length === 0
      ? [
          mastersNote ? `Masters: ${mastersNote}` : '',
          todayNote ? `Today: ${todayNote}` : '',
        ]
          .filter(Boolean)
          .join(' · ')
      : undefined;

  return {
    leaveTypes,
    employees,
    holidays: holidaysRes,
    policies: Array.isArray(policiesRes?.data) ? policiesRes.data : [],
    leaveTypesDiagnostic,
  };
}

export async function listLeaveRequests(
  filters: { employeeId?: string; status?: string } = {},
  signal?: AbortSignal,
): Promise<ServerLeaveRequest[]> {
  const qs = new URLSearchParams();
  if (filters.employeeId) qs.set('employeeId', filters.employeeId);
  if (filters.status && filters.status !== 'All') qs.set('status', filters.status);
  const queryStr = qs.toString();
  const rows = await fetchAllPages<ServerLeaveRequest>(
    `/leave/requests${queryStr ? `?${queryStr}` : ''}`,
    signal,
  );
  return rows.sort((a, b) =>
    String(b.createdAt || b.fromDate).localeCompare(String(a.createdAt || a.fromDate)),
  );
}

export async function getLeaveRequest(id: string, signal?: AbortSignal): Promise<ServerLeaveRequest> {
  const res = await request<{ data: ServerLeaveRequest }>(`/leave/requests/${encodeURIComponent(id)}`, { signal });
  return res.data;
}

export async function getLeaveBalances(
  employeeId?: string | null,
  asOfDate?: string,
  signal?: AbortSignal,
): Promise<ServerLeaveBalance[]> {
  const qs = new URLSearchParams();
  if (employeeId) qs.set('employeeId', employeeId);
  if (asOfDate) qs.set('year', asOfDate.slice(0, 4));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  try {
    const res = await request<{ data: ServerLeaveBalance[] }>(`/leave/balances${suffix}`, { signal });
    if (Array.isArray(res?.data)) return res.data;
  } catch {
    // Fall back to /employees/:id/leave-balances if employeeId is known
  }
  if (employeeId) {
    const asOfSuffix = asOfDate ? `?asOfDate=${encodeURIComponent(asOfDate.slice(0, 10))}` : '';
    const res = await request<{ data: ServerLeaveBalance[] }>(
      `/employees/${encodeURIComponent(employeeId)}/leave-balances${asOfSuffix}`,
      { signal },
    );
    return Array.isArray(res?.data) ? res.data : [];
  }
  return [];
}

export async function createLeaveRequest(input: {
  employeeId?: string;
  leaveTypeId: string;
  fromDate: string;
  toDate: string;
  halfDay?: boolean;
  halfDaySession?: string;
  reason: string;
  attachmentIds?: string[];
}): Promise<ServerLeaveRequest> {
  const body: Record<string, unknown> = {
    leaveTypeId: input.leaveTypeId,
    fromDate: input.fromDate.slice(0, 10),
    toDate: input.toDate.slice(0, 10),
    reason: input.reason.trim(),
  };
  if (input.employeeId) body.employeeId = input.employeeId;
  if (input.halfDay !== undefined) body.halfDay = Boolean(input.halfDay);
  if (input.halfDay && input.halfDaySession) body.halfDaySession = input.halfDaySession;
  if (input.attachmentIds?.length) body.attachmentIds = input.attachmentIds;

  const res = await request<{ data: ServerLeaveRequest }>('/leave/requests', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return res.data;
}

export async function updateLeaveRequest(
  id: string,
  input: {
    leaveTypeId?: string;
    fromDate?: string;
    toDate?: string;
    halfDay?: boolean;
    halfDaySession?: string;
    reason?: string;
    version: number;
  },
): Promise<ServerLeaveRequest> {
  const body: Record<string, unknown> = { version: input.version };
  if (input.leaveTypeId) body.leaveTypeId = input.leaveTypeId;
  if (input.fromDate) body.fromDate = input.fromDate.slice(0, 10);
  if (input.toDate) body.toDate = input.toDate.slice(0, 10);
  if (input.halfDay !== undefined) body.halfDay = input.halfDay;
  if (input.halfDaySession !== undefined) body.halfDaySession = input.halfDaySession;
  if (input.reason !== undefined) body.reason = input.reason.trim();

  const res = await request<{ data: ServerLeaveRequest }>(`/leave/requests/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
  return res.data;
}

export async function cancelLeaveRequest(
  id: string,
  version: number,
  reason?: string,
): Promise<ServerLeaveRequest> {
  const body: Record<string, unknown> = { version };
  if (reason?.trim()) body.reason = reason.trim();
  const res = await request<{ data: ServerLeaveRequest }>(`/leave/requests/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return res.data;
}

export async function approveLeaveRequest(
  id: string,
  version: number,
  note?: string,
): Promise<ServerLeaveRequest> {
  const body: Record<string, unknown> = { version };
  if (note?.trim()) body.note = note.trim();
  const res = await request<{ data: ServerLeaveRequest }>(`/leave/requests/${encodeURIComponent(id)}/approve`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return res.data;
}

export async function rejectLeaveRequest(
  id: string,
  version: number,
  reason: string,
): Promise<ServerLeaveRequest> {
  const res = await request<{ data: ServerLeaveRequest }>(`/leave/requests/${encodeURIComponent(id)}/reject`, {
    method: 'POST',
    body: JSON.stringify({ version, reason: reason.trim() }),
  });
  return res.data;
}

export async function appealLeaveRequest(
  id: string,
  version: number,
  reason: string,
  attachmentIds?: string[],
): Promise<ServerLeaveRequest> {
  const body: Record<string, unknown> = { version, reason: reason.trim() };
  if (attachmentIds?.length) body.attachmentIds = attachmentIds;
  const res = await request<{ data: ServerLeaveRequest }>(`/leave/requests/${encodeURIComponent(id)}/appeal`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return res.data;
}

export async function reapproveLeaveRequest(
  id: string,
  version: number,
  note?: string,
): Promise<ServerLeaveRequest> {
  const body: Record<string, unknown> = { version };
  if (note?.trim()) body.note = note.trim();
  const res = await request<{ data: ServerLeaveRequest }>(`/leave/requests/${encodeURIComponent(id)}/reapprove`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return res.data;
}

export async function keepLeaveRejection(
  id: string,
  version: number,
  reason?: string,
): Promise<ServerLeaveRequest> {
  const body: Record<string, unknown> = { version };
  if (reason?.trim()) body.reason = reason.trim();
  const res = await request<{ data: ServerLeaveRequest }>(`/leave/requests/${encodeURIComponent(id)}/keep-rejection`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return res.data;
}

// ─── Comp-Off Claims ──────────────────────────────────────────────────────────

export async function listCompOffClaims(signal?: AbortSignal): Promise<ServerCompOffClaim[]> {
  const rows = await fetchAllPages<ServerCompOffClaim>('/comp-off/claims', signal);
  return rows.sort((a, b) =>
    String(b.workedDate || b.createdAt).localeCompare(String(a.workedDate || a.createdAt)),
  );
}

export async function createCompOffClaim(input: {
  workedDate: string;
  hoursWorked?: number;
  reason: string;
  attachmentIds?: string[];
}): Promise<ServerCompOffClaim> {
  const body: Record<string, unknown> = {
    workedDate: input.workedDate.slice(0, 10),
    reason: input.reason.trim(),
  };
  if (input.hoursWorked !== undefined && Number.isFinite(input.hoursWorked)) {
    body.hoursWorked = input.hoursWorked;
  }
  if (input.attachmentIds?.length) {
    body.attachmentIds = input.attachmentIds;
  }
  const res = await request<{ data: ServerCompOffClaim }>('/comp-off/claims', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return res.data;
}

export async function approveCompOffClaim(
  id: string,
  version: number,
  creditDays: number,
  notes?: string,
): Promise<ServerCompOffClaim> {
  const body: Record<string, unknown> = { version, creditDays: String(creditDays) };
  if (notes?.trim()) body.notes = notes.trim();
  const res = await request<{ data: ServerCompOffClaim }>(`/comp-off/claims/${encodeURIComponent(id)}/approve`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return res.data;
}

export async function rejectCompOffClaim(
  id: string,
  version: number,
  reason: string,
): Promise<ServerCompOffClaim> {
  const res = await request<{ data: ServerCompOffClaim }>(`/comp-off/claims/${encodeURIComponent(id)}/reject`, {
    method: 'POST',
    body: JSON.stringify({ version, reason: reason.trim() }),
  });
  return res.data;
}

// ─── Notification Reminder Integration ────────────────────────────────────────

/**
 * Sends a best-effort immediate App notification via backend `/reminders`
 * (`JobsService` creates persistent `/notifications` + Expo Push messages).
 * Silently ignores role/offline errors so leave mutations never block.
 */
export async function notifyLeaveWorkflowEvent(params: {
  leave: ServerLeaveRequest;
  event: 'applied' | 'approved' | 'rejected' | 'appealed' | 'reapproved' | 'kept' | 'cancelled';
  actorName: string;
  leaveTypeName: string;
  employees: LeaveEmployeeLookup[];
  note?: string;
}): Promise<boolean> {
  const { leave, event, actorName, leaveTypeName, employees, note } = params;
  const isSubmission = event === 'applied' || event === 'appealed' || event === 'cancelled';
  const recipientIds = isSubmission
    ? resolveApproverRecipients(leave.employeeId, employees)
    : [leave.employeeId].filter(Boolean);

  if (!recipientIds.length) return false;

  const range =
    leave.toDate && leave.toDate !== leave.fromDate
      ? `${leave.fromDate} to ${leave.toDate}`
      : leave.fromDate;
  const applicantName = resolveEmployeeName(leave.employeeId, employees, 'Team member');

  let message = '';
  switch (event) {
    case 'applied':
      message = `${applicantName} requested ${leave.days}d ${leaveTypeName} (${range}): ${leave.reason}`;
      break;
    case 'appealed':
      message = `${applicantName} appealed rejected ${leaveTypeName} (${range}): ${leave.appealReason || note || leave.reason}`;
      break;
    case 'approved':
      message = `${actorName} approved your ${leaveTypeName} (${range})${note ? ` · ${note}` : ''}`;
      break;
    case 'rejected':
      message = `${actorName} rejected your ${leaveTypeName} (${range}): ${note || leave.reason}. You may appeal within 7 days.`;
      break;
    case 'reapproved':
      message = `${actorName} re-approved your ${leaveTypeName} (${range})${note ? ` · ${note}` : ''}`;
      break;
    case 'kept':
      message = `${actorName} kept rejection on your ${leaveTypeName} (${range})${note ? `: ${note}` : ''}`;
      break;
    case 'cancelled':
      message = `${applicantName} cancelled ${leaveTypeName} (${range})`;
      break;
  }

  try {
    await createReminder({
      entityType: 'leave-requests',
      entityId: leave.id,
      recipientIds,
      channels: ['App'],
      message,
      scheduleType: 'now',
    });
    return true;
  } catch {
    return false;
  }
}

// ─── File Upload & Comments Mappers ───────────────────────────────────────────

export async function uploadLeaveProofFile(input: {
  uri: string;
  name: string;
  mimeType?: string;
  purpose: 'leave-request' | 'leave-appeal' | 'comp-off';
  entityId?: string;
}): Promise<ServerFile> {
  const res = await uploadUploadedFile({
    uri: input.uri,
    name: input.name,
    mimeType: input.mimeType,
    purpose: input.purpose,
    ...(input.entityId ? { entityType: 'leave-requests', entityId: input.entityId } : {}),
  });
  return res.data;
}

export async function fetchLeaveFileMetadata(fileIds: string[], signal?: AbortSignal): Promise<ServerFile[]> {
  if (!fileIds.length) return [];
  const results = await Promise.all(
    fileIds.map(id =>
      getFile(id, signal)
        .then(r => r.data)
        .catch(() => ({ id, originalName: `Attachment ${id.slice(0, 6)}` } as ServerFile)),
    ),
  );
  return results;
}

export { getFilePreviewSource };

/** Build synthesized fallback notification cards for leave workflow if backend /notifications hasn't mirrored yet. */
export function buildLeaveWorkflowNotifications(params: {
  leaves: ServerLeaveRequest[];
  existingNotifications: Array<{ id: string; entityId?: string; entityType?: string; message?: string }>;
  user: AuthUser | null;
  isManager: boolean;
  leaveTypes: ServerLeaveType[];
  employees: LeaveEmployeeLookup[];
}): Array<{
  id: string;
  leaveId: string;
  title: string;
  message: string;
  icon: 'calendar' | 'check' | 'x' | 'refresh-cw';
  tone: 'pending' | 'approved' | 'rejected' | 'appeal';
  date: string;
}> {
  const { leaves, existingNotifications, user, isManager, leaveTypes, employees } = params;
  const myEmpId = user?.employeeId || '';
  const typeName = (id: string) => leaveTypes.find(t => t.id === id)?.name || 'Leave';
  const notifiedIds = new Set(
    existingNotifications
      .filter(n => n.entityType === 'leave-requests' || n.entityType === 'leave')
      .map(n => `${n.entityId}:${n.message || ''}`),
  );

  const hasExact = (leaveId: string, stWord: string) =>
    [...notifiedIds].some(k => k.startsWith(`${leaveId}:`) && k.toLowerCase().includes(stWord.toLowerCase()));

  const items: Array<{
    id: string;
    leaveId: string;
    title: string;
    message: string;
    icon: 'calendar' | 'check' | 'x' | 'refresh-cw';
    tone: 'pending' | 'approved' | 'rejected' | 'appeal';
    date: string;
  }> = [];

  for (const l of leaves) {
    const ty = typeName(l.leaveTypeId);
    const range = l.toDate !== l.fromDate ? `${l.fromDate} – ${l.toDate}` : l.fromDate;
    const who = resolveEmployeeName(l.employeeId, employees, 'Team member');

    if (isManager && l.employeeId !== myEmpId) {
      if (l.status === 'Pending' && !hasExact(l.id, 'requested')) {
        items.push({
          id: `lv-mgr-p-${l.id}`,
          leaveId: l.id,
          title: `${who} requested ${l.days}d ${ty}`,
          message: `${range} · ${l.reason}`,
          icon: 'calendar',
          tone: 'pending',
          date: (l.createdAt || l.fromDate).slice(0, 10),
        });
      } else if (l.status === 'Appealed' && !hasExact(l.id, 'appealed')) {
        items.push({
          id: `lv-mgr-a-${l.id}`,
          leaveId: l.id,
          title: `${who} appealed a rejected ${ty}`,
          message: `${range} · ${l.appealReason || l.reason}`,
          icon: 'refresh-cw',
          tone: 'appeal',
          date: (l.updatedAt || l.fromDate).slice(0, 10),
        });
      }
    }

    if (myEmpId && l.employeeId === myEmpId) {
      const approver = l.approvedName || resolveEmployeeName(l.approvedBy, employees, 'Manager');
      if ((l.status === 'Approved' || l.status === 'Re-approved') && !hasExact(l.id, l.status.toLowerCase())) {
        items.push({
          id: `lv-own-${l.id}-ok`,
          leaveId: l.id,
          title: `${approver} ${l.status === 'Re-approved' ? 're-approved' : 'approved'} your ${ty}`,
          message: `${range} · ${l.days} d`,
          icon: 'check',
          tone: 'approved',
          date: (l.approvedAt || l.updatedAt || l.fromDate).slice(0, 10),
        });
      } else if (l.status === 'Rejected' && !hasExact(l.id, 'rejected')) {
        const lastRej = [...(l.journey || [])].reverse().find(j => j.action === 'reject' || j.action === 'keep-rejection');
        const canAppeal = getLeaveAppealEligibility(l, myEmpId).canAppeal;
        items.push({
          id: `lv-own-${l.id}-rej`,
          leaveId: l.id,
          title: `${approver} rejected your ${ty}`,
          message: `${range}${lastRej?.reason ? ` · "${lastRej.reason}"` : ''}${canAppeal ? ' · Tap to appeal' : ''}`,
          icon: 'x',
          tone: 'rejected',
          date: (l.rejectedDate || l.updatedAt || l.fromDate).slice(0, 10),
        });
      }
    }
  }

  return items;
}

export type RawServerLeaveComment = {
  id: string;
  parentCommentId?: string | null;
  text?: string;
  attachmentIds?: string[];
  internal?: boolean;
  createdBy?: string;
  ownerId?: string;
  createdAt?: string;
  reactions?: Array<{ code: string; createdBy?: string }>;
};

export function mapServerCommentsToV101(
  rawComments: RawServerLeaveComment[],
  employees: LeaveEmployeeLookup[],
): CommentItem[] {
  const toItem = (c: RawServerLeaveComment): CommentItem => {
    const author =
      employees.find(e => e.userId === c.createdBy || e.id === c.createdBy || e.id === c.ownerId)?.fullName ||
      'Team member';
    const re: Record<string, string[]> = {};
    for (const r of c.reactions || []) {
      if (!r.code) continue;
      re[r.code] = [...(re[r.code] || []), r.createdBy || 'user'];
    }
    return {
      id: c.id,
      by: author,
      at: (c.createdAt || '').slice(0, 16).replace('T', ' '),
      text: c.text || '',
      files: c.attachmentIds,
      internal: c.internal,
      re,
    };
  };

  const repliesByParent = new Map<string, CommentItem[]>();
  const topLevel: RawServerLeaveComment[] = [];
  for (const c of rawComments) {
    if (c.parentCommentId) {
      const list = repliesByParent.get(c.parentCommentId) || [];
      list.push(toItem(c));
      repliesByParent.set(c.parentCommentId, list);
    } else {
      topLevel.push(c);
    }
  }

  return topLevel.map(c => {
    const item = toItem(c);
    const replies = repliesByParent.get(c.id);
    return replies?.length ? { ...item, rp: replies } : item;
  });
}
