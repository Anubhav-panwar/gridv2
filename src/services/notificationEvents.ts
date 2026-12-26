import * as SecureStore from 'expo-secure-store';
import type { AuthUser } from '../auth/store';
import { showLocalNotification, wasPushRecentlyReceived } from '../lib/notificationsBridge';
import { createReminder } from './collaboration';
import type { FieldSummaryRow } from './fieldActivity';
import type { ServerLeaveRequest, ServerLeaveType } from './leaves';
import {
  getNotificationSettings,
  isEventChannelEnabled,
  isWithinQuietHours,
  normalizeNotificationSettings,
  type NormalizedNotificationSettings,
  type NotificationEventCategory,
  type NotificationEventKey,
  type NotificationRecord,
  type NotificationSettings,
} from './notifications';

export type EventEmployee = {
  id: string;
  userId?: string | null;
  fullName: string;
  reportingManagerId?: string | null;
  roleCode?: string | null;
  active?: boolean;
};

export type TodayNotificationSource = {
  date?: string;
  dueTasks?: Array<{
    id: string;
    title: string;
    dueDate?: string;
    status?: string;
    ownerId?: string;
    assigneeIds?: string[];
  }>;
  myTasks?: Array<{
    id: string;
    title: string;
    dueDate?: string;
    status?: string;
    ownerId?: string;
    assigneeIds?: string[];
  }>;
  dueFollowups?: Array<{
    id: string;
    companyName: string;
    followUpDate?: string;
    ownerId?: string;
  }>;
  myFollowups?: Array<{
    id: string;
    companyName: string;
    followUpDate?: string;
    ownerId?: string;
  }>;
  lateAttendance?: Array<{
    employee?: {
      id: string;
      fullName?: string;
      reportingManagerId?: string | null;
    };
    result?: {
      employeeId?: string;
      date?: string;
      status?: string;
      lateMinutes?: number;
      checkInAt?: string | null;
    };
  }>;
  pendingLeaves?: Array<
    Partial<ServerLeaveRequest> & {
      id: string;
      employeeId: string;
      leaveTypeId: string;
      fromDate: string;
      toDate: string;
      days: number;
      status: string;
    }
  >;
  appeals?: Array<
    Partial<ServerLeaveRequest> & {
      id: string;
      employeeId: string;
      leaveTypeId: string;
      fromDate: string;
      toDate: string;
      days: number;
      status: string;
    }
  >;
  announcements?: Array<{
    id: string;
    title: string;
    content?: string;
    status?: string;
    createdBy?: string | null;
    publishedAt?: string | null;
  }>;
  employees?: EventEmployee[];
  leaveTypes?: ServerLeaveType[];
};

export type DerivedInboxNotification = {
  id: string;
  dedupKey: string;
  eventKey: NotificationEventKey;
  category: NotificationEventCategory;
  title: string;
  message: string;
  date?: string;
  urgent?: boolean;
  readAt: string | null;
  entityType: 'tasks' | 'leads' | 'leave-requests' | 'field' | 'announcements';
  entityId: string;
  leadSegment?: string;
};

const DISPATCH_LEDGER_PREFIX = 'grid.notif.dispatch.v1.';
const PUSHED_LOCAL_PREFIX = 'grid.notif.pushed.v1.';
const READ_DERIVED_PREFIX = 'grid.notif.read.v1.';

const MAX_STORED_KEYS = 250;

async function readLedger(prefix: string, scopeId?: string | null): Promise<Record<string, string>> {
  if (!scopeId) return {};
  try {
    const raw = await SecureStore.getItemAsync(`${prefix}${scopeId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

async function writeLedger(
  prefix: string,
  scopeId: string | null | undefined,
  next: Record<string, string>,
): Promise<void> {
  if (!scopeId) return;
  const entries = Object.entries(next);
  const trimmed =
    entries.length > MAX_STORED_KEYS
      ? Object.fromEntries(entries.slice(entries.length - MAX_STORED_KEYS))
      : next;
  try {
    await SecureStore.setItemAsync(`${prefix}${scopeId}`, JSON.stringify(trimmed));
  } catch {
    // Best-effort SecureStore persistence
  }
}

async function claimOnce(
  prefix: string,
  scopeId: string | null | undefined,
  dedupKey: string,
): Promise<boolean> {
  if (!scopeId || !dedupKey) return true;
  const cur = await readLedger(prefix, scopeId);
  if (cur[dedupKey]) return false;
  cur[dedupKey] = new Date().toISOString();
  await writeLedger(prefix, scopeId, cur);
  return true;
}

export async function loadDerivedReadMap(userId?: string | null): Promise<Record<string, string>> {
  return readLedger(READ_DERIVED_PREFIX, userId);
}

export async function markDerivedNotificationRead(
  userId: string | null | undefined,
  dedupKey: string,
): Promise<Record<string, string>> {
  const cur = await readLedger(READ_DERIVED_PREFIX, userId);
  if (!cur[dedupKey]) {
    cur[dedupKey] = new Date().toISOString();
    await writeLedger(READ_DERIVED_PREFIX, userId, cur);
  }
  return cur;
}

export async function markAllDerivedNotificationsRead(
  userId: string | null | undefined,
  dedupKeys: string[],
): Promise<Record<string, string>> {
  const cur = await readLedger(READ_DERIVED_PREFIX, userId);
  const now = new Date().toISOString();
  let changed = false;
  for (const key of dedupKeys) {
    if (key && !cur[key]) {
      cur[key] = now;
      changed = true;
    }
  }
  if (changed) {
    await writeLedger(READ_DERIVED_PREFIX, userId, cur);
  }
  return cur;
}

let cachedPolicy: { value: NormalizedNotificationSettings; fetchedAt: number } | null = null;

export async function fetchNotificationPolicySafe(force = false): Promise<NormalizedNotificationSettings> {
  const now = Date.now();
  if (!force && cachedPolicy && now - cachedPolicy.fetchedAt < 5 * 60 * 1000) {
    return cachedPolicy.value;
  }
  try {
    const res = await getNotificationSettings();
    const norm = normalizeNotificationSettings(res.data);
    cachedPolicy = { value: norm, fetchedAt: now };
    return norm;
  } catch {
    return cachedPolicy?.value || normalizeNotificationSettings(null);
  }
}

export function clearNotificationEventsCache() {
  cachedPolicy = null;
}

// ─── Recipient Helpers ────────────────────────────────────────────────────────

function nonActorRecipients(
  rawIds: Array<string | null | undefined>,
  actorUserId?: string | null,
  actorEmployeeId?: string | null,
): string[] {
  const exclude = new Set([actorUserId, actorEmployeeId].filter((x): x is string => Boolean(x)));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of rawIds) {
    const id = String(raw || '').trim();
    if (!id || exclude.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export function resolveManagerOrAdminRecipients(
  subjectEmployeeId: string | null | undefined,
  employees: EventEmployee[],
  actorUserId?: string | null,
  actorEmployeeId?: string | null,
): string[] {
  const subj = employees.find(e => e.id === subjectEmployeeId || e.userId === subjectEmployeeId);
  const directMgr = subj?.reportingManagerId ? [subj.reportingManagerId] : [];
  const filteredDirect = nonActorRecipients(directMgr, actorUserId, actorEmployeeId);
  if (filteredDirect.length > 0) return filteredDirect;

  const admins = employees
    .filter(e => e.active !== false && String(e.roleCode || '').toLowerCase() === 'admin')
    .map(e => e.id);
  return nonActorRecipients(admins, actorUserId, actorEmployeeId);
}

/**
 * Extracts mentioned employee IDs cleanly from comment text (`@Full Name` or unique `@FirstName`),
 * matching longest names first and excluding the comment author.
 */
export function extractMentionedEmployees(
  text: string,
  employees: EventEmployee[],
  actorUserId?: string | null,
  actorEmployeeId?: string | null,
): EventEmployee[] {
  const source = String(text || '');
  if (!source.includes('@') || !employees.length) return [];

  const exclude = new Set([actorUserId, actorEmployeeId].filter((x): x is string => Boolean(x)));
  const sorted = [...employees]
    .filter(e => e.active !== false && Boolean(e.fullName?.trim()))
    .sort((a, b) => b.fullName.length - a.fullName.length);

  const matchedIds = new Set<string>();
  const out: EventEmployee[] = [];
  let remaining = source;

  const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  for (const emp of sorted) {
    if (exclude.has(emp.id) || (emp.userId && exclude.has(emp.userId))) continue;
    const full = emp.fullName.trim();
    const reFull = new RegExp(`(^|\\s)@${escapeRe(full)}(?=$|[\\s.,!?;:)\\]])`, 'i');
    if (reFull.test(remaining)) {
      if (!matchedIds.has(emp.id)) {
        matchedIds.add(emp.id);
        out.push(emp);
      }
      remaining = remaining.replace(reFull, '$1 ');
    }
  }

  // Fallback unique first-name match for remaining `@token`
  const firstCounts = new Map<string, number>();
  for (const emp of sorted) {
    const first = emp.fullName.trim().split(/\s+/)[0]?.toLowerCase() || '';
    if (first) firstCounts.set(first, (firstCounts.get(first) || 0) + 1);
  }
  for (const emp of sorted) {
    if (matchedIds.has(emp.id)) continue;
    if (exclude.has(emp.id) || (emp.userId && exclude.has(emp.userId))) continue;
    const first = emp.fullName.trim().split(/\s+/)[0] || '';
    if (first.length < 3 || firstCounts.get(first.toLowerCase()) !== 1) continue;
    const reFirst = new RegExp(`(^|\\s)@${escapeRe(first)}(?=$|[\\s.,!?;:)\\]])`, 'i');
    if (reFirst.test(remaining)) {
      matchedIds.add(emp.id);
      out.push(emp);
    }
  }

  return out;
}

// ─── Active Action Event Dispatchers (Server Push + /notifications via /reminders) ───

async function dispatchAppEvent(params: {
  eventKey: NotificationEventKey;
  dedupKey: string;
  entityType: 'tasks' | 'leads' | 'leave-requests' | 'employees';
  entityId: string;
  recipientIds: string[];
  message: string;
  actorScopeId?: string | null;
  policy?: NotificationSettings | NormalizedNotificationSettings | null;
}): Promise<boolean> {
  if (!params.recipientIds.length || !params.entityId) return false;
  const pol = params.policy || (await fetchNotificationPolicySafe());
  if (!isEventChannelEnabled(pol, params.eventKey, 'App')) return false;

  const claimed = await claimOnce(DISPATCH_LEDGER_PREFIX, params.actorScopeId || 'org', params.dedupKey);
  if (!claimed) return false;

  try {
    await createReminder({
      entityType: params.entityType,
      entityId: params.entityId,
      recipientIds: params.recipientIds,
      channels: ['App'],
      message: params.message,
      scheduleType: 'now',
    });
    return true;
  } catch {
    return false;
  }
}

export async function notifyTaskAssigned(params: {
  taskId: string;
  taskTitle: string;
  dueDate?: string;
  assigneeIds: string[];
  previousAssigneeIds?: string[];
  actorName: string;
  actorUserId?: string | null;
  actorEmployeeId?: string | null;
}): Promise<boolean> {
  const prev = new Set(params.previousAssigneeIds || []);
  const newlyAssigned = params.assigneeIds.filter(id => !prev.has(id));
  const recipients = nonActorRecipients(newlyAssigned, params.actorUserId, params.actorEmployeeId);
  if (!recipients.length) return false;

  const dedupKey = `t_assign:${params.taskId}:${recipients.slice().sort().join(',')}`;
  const dueSuffix = params.dueDate ? ` (due ${params.dueDate})` : '';
  return dispatchAppEvent({
    eventKey: 't_assign',
    dedupKey,
    entityType: 'tasks',
    entityId: params.taskId,
    recipientIds: recipients,
    message: `${params.actorName} assigned task "${params.taskTitle}"${dueSuffix} to you.`,
    actorScopeId: params.actorUserId || params.actorEmployeeId,
  });
}

export async function notifyCommentMentions(params: {
  entityType: 'tasks' | 'leads' | 'leave-requests';
  entityId: string;
  recordTitle: string;
  commentText: string;
  employees: EventEmployee[];
  actorName: string;
  actorUserId?: string | null;
  actorEmployeeId?: string | null;
  commentId?: string;
}): Promise<boolean> {
  const mentioned = extractMentionedEmployees(
    params.commentText,
    params.employees,
    params.actorUserId,
    params.actorEmployeeId,
  );
  if (!mentioned.length) return false;

  const recipientIds = mentioned.map(e => e.id);
  const stamp = params.commentId || params.commentText.trim().slice(0, 48);
  const dedupKey = `t_ment:${params.entityType}:${params.entityId}:${stamp}:${recipientIds.slice().sort().join(',')}`;
  const snippet = params.commentText.replace(/\*\*/g, '').trim().slice(0, 110);
  return dispatchAppEvent({
    eventKey: 't_ment',
    dedupKey,
    entityType: params.entityType,
    entityId: params.entityId,
    recipientIds,
    message: `${params.actorName} mentioned you on "${params.recordTitle}": ${snippet}`,
    actorScopeId: params.actorUserId || params.actorEmployeeId,
  });
}

export async function notifyLeadAssigned(params: {
  leadId: string;
  companyName: string;
  ownerId?: string | null;
  actorName: string;
  actorUserId?: string | null;
  actorEmployeeId?: string | null;
  version?: number;
}): Promise<boolean> {
  const recipients = nonActorRecipients([params.ownerId], params.actorUserId, params.actorEmployeeId);
  if (!recipients.length) return false;
  return dispatchAppEvent({
    eventKey: 'l_assign',
    dedupKey: `l_assign:${params.leadId}:${recipients[0]}:${params.version ?? 1}`,
    entityType: 'leads',
    entityId: params.leadId,
    recipientIds: recipients,
    message: `${params.actorName} assigned lead "${params.companyName}" to you.`,
    actorScopeId: params.actorUserId || params.actorEmployeeId,
  });
}

export async function notifyLeadStageChanged(params: {
  leadId: string;
  companyName: string;
  stageName: string;
  ownerId?: string | null;
  employees: EventEmployee[];
  actorName: string;
  actorUserId?: string | null;
  actorEmployeeId?: string | null;
  version?: number;
}): Promise<boolean> {
  const recipients = resolveManagerOrAdminRecipients(
    params.ownerId,
    params.employees,
    params.actorUserId,
    params.actorEmployeeId,
  );
  if (!recipients.length) return false;
  return dispatchAppEvent({
    eventKey: 'l_stage',
    dedupKey: `l_stage:${params.leadId}:${params.stageName}:${params.version ?? 1}`,
    entityType: 'leads',
    entityId: params.leadId,
    recipientIds: recipients,
    message: `${params.actorName} moved lead "${params.companyName}" to stage ${params.stageName}.`,
    actorScopeId: params.actorUserId || params.actorEmployeeId,
  });
}

export async function notifyLateCheckIn(params: {
  employeeId: string;
  employeeName: string;
  date: string;
  lateMinutes: number;
  employees: EventEmployee[];
  actorUserId?: string | null;
  actorEmployeeId?: string | null;
}): Promise<boolean> {
  if (!params.employeeId || params.lateMinutes <= 0) return false;
  const recipients = resolveManagerOrAdminRecipients(
    params.employeeId,
    params.employees,
    params.actorUserId,
    params.actorEmployeeId,
  );
  if (!recipients.length) return false;
  return dispatchAppEvent({
    eventKey: 'a_late',
    dedupKey: `a_late:${params.employeeId}:${params.date}`,
    entityType: 'employees',
    entityId: params.employeeId,
    recipientIds: recipients,
    message: `Late check-in: ${params.employeeName} checked in ${params.lateMinutes} min late today.`,
    actorScopeId: params.actorUserId || params.actorEmployeeId,
  });
}

// ─── Passive / Role-Scoped Event Derivation & Single-Fire Push ────────────────

function serverNotificationMatches(
  serverNotifs: NotificationRecord[],
  entityTypeCandidates: string[],
  entityId: string,
  keywordPattern?: RegExp,
): boolean {
  const typeSet = new Set(entityTypeCandidates);
  return serverNotifs.some(n => {
    const typeOk = !n.entityType || typeSet.has(n.entityType);
    if (!typeOk) return false;
    if (n.entityId === entityId) {
      return keywordPattern ? keywordPattern.test(`${n.title || ''} ${n.message || ''}`) : true;
    }
    return false;
  });
}

export function deriveMockupInboxEvents(params: {
  user: AuthUser;
  isManager: boolean;
  isAdmin: boolean;
  today?: TodayNotificationSource | null;
  fieldReps?: FieldSummaryRow[];
  leaves?: ServerLeaveRequest[];
  existingNotifications: NotificationRecord[];
  derivedReadMap: Record<string, string>;
  policy?: NormalizedNotificationSettings | NotificationSettings | null;
}): DerivedInboxNotification[] {
  const {
    user,
    isManager,
    isAdmin,
    today,
    fieldReps = [],
    leaves = [],
    existingNotifications,
    derivedReadMap,
  } = params;
  const policy = normalizeNotificationSettings(params.policy as NotificationSettings | null | undefined);
  const myIds = new Set([user.id, user.employeeId].filter((x): x is string => Boolean(x)));
  const myEmpId = user.employeeId || '';
  const employees = today?.employees || [];
  const empById = new Map(employees.map(e => [e.id, e]));
  const todayDate = today?.date || new Date().toISOString().slice(0, 10);

  const out: DerivedInboxNotification[] = [];
  const seenKeys = new Set<string>();

  const pushDerived = (item: Omit<DerivedInboxNotification, 'id' | 'readAt'>) => {
    if (!isEventChannelEnabled(policy, item.eventKey, 'App')) return;
    if (seenKeys.has(item.dedupKey)) return;
    seenKeys.add(item.dedupKey);
    out.push({
      ...item,
      id: `drv:${item.dedupKey}`,
      readAt: derivedReadMap[item.dedupKey] || null,
    });
  };

  // 1) Tasks Due Today (`t_due` -> assignee) & Overdue (`t_over` -> assignee + manager)
  for (const t of today?.myTasks || []) {
    if (!t?.id || t.status === 'done' || !t.dueDate) continue;
    const taskTargetIds = t.assigneeIds?.length ? t.assigneeIds : t.ownerId ? [t.ownerId] : [];
    if (taskTargetIds.length > 0 && !taskTargetIds.some(id => myIds.has(id))) continue;
    if (t.dueDate < todayDate) {
      if (!serverNotificationMatches(existingNotifications, ['tasks'], t.id, /overdue|late/i)) {
        pushDerived({
          dedupKey: `t_over:self:${t.id}:${todayDate}`,
          eventKey: 't_over',
          category: 'Tasks',
          title: 'Task overdue',
          message: `${t.title} was due ${t.dueDate}.`,
          date: t.dueDate,
          urgent: true,
          entityType: 'tasks',
          entityId: t.id,
        });
      }
    } else if (t.dueDate === todayDate) {
      if (!serverNotificationMatches(existingNotifications, ['tasks'], t.id, /due today/i)) {
        pushDerived({
          dedupKey: `t_due:${t.id}:${todayDate}`,
          eventKey: 't_due',
          category: 'Tasks',
          title: 'Task due today',
          message: `${t.title} is due today (${t.dueDate}).`,
          date: todayDate,
          urgent: false,
          entityType: 'tasks',
          entityId: t.id,
        });
      }
    }
  }

  if (isManager) {
    for (const t of today?.dueTasks || []) {
      if (!t?.id || t.status === 'done' || !t.dueDate || t.dueDate >= todayDate) continue;
      const assigneeIds = t.assigneeIds?.length ? t.assigneeIds : t.ownerId ? [t.ownerId] : [];
      // Skip if user is already notified as direct assignee
      if (assigneeIds.some(id => myIds.has(id))) continue;
      const reportsToMe = assigneeIds.some(id => empById.get(id)?.reportingManagerId === myEmpId);
      if (!reportsToMe && !isAdmin) continue;
      const who = assigneeIds.map(id => empById.get(id)?.fullName).filter(Boolean).join(', ') || 'Team';
      if (!serverNotificationMatches(existingNotifications, ['tasks'], t.id, /overdue|late/i)) {
        pushDerived({
          dedupKey: `t_over:mgr:${t.id}:${todayDate}`,
          eventKey: 't_over',
          category: 'Tasks',
          title: `Team task overdue · ${who}`,
          message: `${t.title} was due ${t.dueDate}.`,
          date: t.dueDate,
          urgent: true,
          entityType: 'tasks',
          entityId: t.id,
        });
      }
    }
  }

  // 2) Lead Follow-Up Due (`l_fu` -> lead owner)
  for (const l of today?.myFollowups || []) {
    if (!l?.id || !l.followUpDate || l.followUpDate > todayDate) continue;
    if (l.ownerId && !myIds.has(l.ownerId)) continue;
    if (!serverNotificationMatches(existingNotifications, ['leads'], l.id, /follow[- ]?up/i)) {
      const overdue = l.followUpDate < todayDate;
      pushDerived({
        dedupKey: `l_fu:${l.id}:${todayDate}`,
        eventKey: 'l_fu',
        category: 'Leads',
        title: overdue ? `Follow-up overdue · ${l.companyName}` : `Follow-up due · ${l.companyName}`,
        message: overdue
          ? `Scheduled follow-up (${l.followUpDate}) needs your update.`
          : `Follow-up due today (${l.followUpDate}).`,
        date: l.followUpDate,
        urgent: overdue,
        entityType: 'leads',
        entityId: l.id,
      });
    }
  }

  // 3) Leave Applied / Decision / Appeal (`v_apply`, `v_dec`, `v_app`)
  const leaveSource = leaves.length
    ? leaves
    : [...(today?.pendingLeaves || []), ...(today?.appeals || [])];
  const leaveTypes = today?.leaveTypes || [];
  const typeName = (id: string) => leaveTypes.find(x => x.id === id)?.name || 'Leave';

  for (const l of leaveSource) {
    if (!l?.id) continue;
    const ty = typeName(l.leaveTypeId);
    const range = l.toDate && l.toDate !== l.fromDate ? `${l.fromDate} – ${l.toDate}` : l.fromDate;
    const applicantEmp = empById.get(l.employeeId);
    const who = applicantEmp?.fullName || 'Team member';
    const isDirectApprover = applicantEmp?.reportingManagerId
      ? applicantEmp.reportingManagerId === myEmpId
      : isAdmin;

    if (isManager && l.employeeId !== myEmpId) {
      if (l.status === 'Pending' && (isDirectApprover || isAdmin)) {
        if (!serverNotificationMatches(existingNotifications, ['leave-requests', 'leave'], l.id, /requested/i)) {
          pushDerived({
            dedupKey: `v_apply:${l.id}`,
            eventKey: 'v_apply',
            category: 'Leave',
            title: `${who} requested ${l.days}d ${ty}`,
            message: `${range} · ${l.reason}`,
            date: (l.createdAt || l.fromDate).slice(0, 10),
            entityType: 'leave-requests',
            entityId: l.id,
          });
        }
      } else if (l.status === 'Appealed') {
        if (!serverNotificationMatches(existingNotifications, ['leave-requests', 'leave'], l.id, /appealed/i)) {
          pushDerived({
            dedupKey: `v_app:${l.id}`,
            eventKey: 'v_app',
            category: 'Leave',
            title: `${who} appealed a rejected ${ty}`,
            message: `${range} · ${l.appealReason || l.reason}`,
            date: (l.updatedAt || l.fromDate).slice(0, 10),
            urgent: true,
            entityType: 'leave-requests',
            entityId: l.id,
          });
        }
      }
    }

    if (myEmpId && l.employeeId === myEmpId) {
      const approver = l.approvedName || empById.get(l.approvedBy || '')?.fullName || 'Manager';
      if (
        (l.status === 'Approved' || l.status === 'Re-approved') &&
        !serverNotificationMatches(existingNotifications, ['leave-requests', 'leave'], l.id, /approved|re-approved/i)
      ) {
        pushDerived({
          dedupKey: `v_dec:${l.id}:${l.status}`,
          eventKey: 'v_dec',
          category: 'Leave',
          title: `${approver} ${l.status === 'Re-approved' ? 're-approved' : 'approved'} your ${ty}`,
          message: `${range} · ${l.days}d`,
          date: (l.approvedAt || l.updatedAt || l.fromDate).slice(0, 10),
          entityType: 'leave-requests',
          entityId: l.id,
        });
      } else if (
        l.status === 'Rejected' &&
        !serverNotificationMatches(existingNotifications, ['leave-requests', 'leave'], l.id, /rejected/i)
      ) {
        pushDerived({
          dedupKey: `v_dec:${l.id}:Rejected`,
          eventKey: 'v_dec',
          category: 'Leave',
          title: `${approver} rejected your ${ty}`,
          message: `${range} · Tap to view decision or appeal`,
          date: (l.rejectedDate || l.updatedAt || l.fromDate).slice(0, 10),
          entityType: 'leave-requests',
          entityId: l.id,
        });
      }
    }
  }

  // 4) Attendance & Field (`a_late`, `a_sig`, `a_stop` -> the person's manager)
  if (isManager) {
    for (const item of today?.lateAttendance || []) {
      const empId = item.employee?.id || item.result?.employeeId;
      if (!empId || empId === myEmpId) continue;
      const mgrId = item.employee?.reportingManagerId || empById.get(empId)?.reportingManagerId;
      const forMe = mgrId ? mgrId === myEmpId : isAdmin;
      if (!forMe) continue;
      const dt = item.result?.date || todayDate;
      const empName = item.employee?.fullName || empById.get(empId)?.fullName || 'Team member';
      const lateMin = item.result?.lateMinutes || 0;
      const alreadyNotified = existingNotifications.some(
        n => n.entityId === empId && /late check-?in/i.test(`${n.title || ''} ${n.message || ''}`),
      );
      if (!alreadyNotified) {
        pushDerived({
          dedupKey: `a_late:${empId}:${dt}`,
          eventKey: 'a_late',
          category: 'Attendance & field',
          title: `Late check-in · ${empName}`,
          message: `${empName} checked in ${lateMin > 0 ? `${lateMin} min late` : 'late'} today (${dt}).`,
          date: dt,
          entityType: 'field',
          entityId: empId,
        });
      }
    }

    for (const rep of fieldReps) {
      if (!rep?.employeeId || rep.employeeId === myEmpId) continue;
      const mgrId = rep.managerId || empById.get(rep.employeeId)?.reportingManagerId;
      const forMe = mgrId ? mgrId === myEmpId : isAdmin;
      if (!forMe) continue;

      if (rep.missingSignal) {
        const mins = Math.round(rep.signalAgeMinutes || 30);
        pushDerived({
          dedupKey: `a_sig:${rep.employeeId}:${todayDate}`,
          eventKey: 'a_sig',
          category: 'Attendance & field',
          title: `No location for ${mins} min · ${rep.name}`,
          message: `${rep.name} has no GPS update for ${mins} min while on duty.`,
          date: todayDate,
          urgent: true,
          entityType: 'field',
          entityId: rep.employeeId,
        });
      }

      for (const stop of rep.unplannedStops || []) {
        const mins = Math.round(stop.minutes || 0);
        if (mins < 20) continue;
        const stopTag = String(stop.from || '').slice(0, 16) || todayDate;
        pushDerived({
          dedupKey: `a_stop:${rep.employeeId}:${stopTag}`,
          eventKey: 'a_stop',
          category: 'Attendance & field',
          title: `Unplanned stop (${mins} min) · ${rep.name}`,
          message: `${rep.name} stopped for ${mins} min away from any customer pin.`,
          date: todayDate,
          entityType: 'field',
          entityId: rep.employeeId,
        });
      }
    }
  }

  return out;
}

/**
 * Fires local Push banners (Android/iOS) strictly ONCE per derived notification key
 * unless suppressed by quiet hours (or already pushed remotely / on this device).
 */
export async function fireOnceForDerivedEvents(params: {
  userId: string;
  derived: DerivedInboxNotification[];
  policy?: NotificationSettings | NormalizedNotificationSettings | null;
}): Promise<number> {
  const { userId, derived } = params;
  if (!userId || !derived.length) return 0;

  const pol = normalizeNotificationSettings(params.policy as NotificationSettings | null | undefined);
  const quiet = isWithinQuietHours(pol);
  const pushedMap = await readLedger(PUSHED_LOCAL_PREFIX, userId);
  let sent = 0;

  for (const item of derived) {
    if (item.readAt) continue;
    if (pushedMap[item.dedupKey]) continue;
    if (quiet && !(item.urgent && pol.urgentBypass)) continue;
    if (
      wasPushRecentlyReceived({
        title: item.title,
        body: item.message,
        entityType: item.entityType,
        entityId: item.entityId,
      })
    ) {
      pushedMap[item.dedupKey] = new Date().toISOString();
      continue;
    }

    pushedMap[item.dedupKey] = new Date().toISOString();
    await showLocalNotification({
      title: item.title,
      body: item.message,
      urgent: item.urgent,
      data: {
        entityType: item.entityType,
        entityId: item.entityId,
        eventKey: item.eventKey,
        ...(item.leadSegment ? { segment: item.leadSegment } : {}),
      },
    });
    sent += 1;
  }

  if (sent > 0) {
    await writeLedger(PUSHED_LOCAL_PREFIX, userId, pushedMap);
  }
  return sent;
}
