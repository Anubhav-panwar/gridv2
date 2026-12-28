import { request } from '../lib/api';
import type { AuthUser } from '../auth/store';
import type { NotificationRecord } from './notifications';

export type DashboardRangeKey = 'today' | 'yesterday' | 'lastweek' | '3' | '6' | '12';

export const DASHBOARD_RANGES: Array<[DashboardRangeKey, string]> = [
  ['today', 'Today'],
  ['yesterday', 'Yesterday'],
  ['lastweek', 'Last week'],
  ['3', '3 mo'],
  ['6', '6 mo'],
  ['12', '12 mo'],
];

export type TrendMetric = {
  value: number;
  previous: number;
  percent: number | null;
};

export type TeamEngineerMetric = {
  id: string;
  name: string;
  state: string;
  leads: number;
  proposals: number;
  won: number;
  winRate: number;
  visits: number;
};

export type DashboardPayload = {
  date: string;
  period: {
    range: string;
    from: string;
    to: string;
    previousFrom: string;
    previousTo: string;
  };
  sales: {
    leadsCreated: TrendMetric;
    proposalsSent: TrendMetric;
    won: TrendMetric;
    annualSaving: TrendMetric;
  };
  leadSeries: Array<{
    key: string;
    label: string;
    created: number;
    won: number;
    proposals: number;
    saving: number;
  }>;
  pipelineByStage: Array<{ id: string; name: string; count: number }>;
  operations: {
    tasksOverdue: { count: number; owners: string[] };
    followUpsOverdue: { count: number; owners: string[] };
    attendance: { checkedIn: number; total: number; late: number; onLeave: number; absent: number };
    approvals: { total: number; leave: number; appeals: number; compOff: number; items: number; inventory: number };
  };
  taskStatuses: Array<{ key: string; label: string; count: number; overdue: number }>;
  upcomingLeaves: Array<{
    id: string;
    employee: string;
    leaveType: string;
    fromDate: string;
    toDate: string;
    days: number;
    outToday: boolean;
  }>;
  team: TeamEngineerMetric[];
  openLeadCount: number;
  taskCount: number;
};

export type ServerEmployee = {
  id: string;
  fullName: string;
  workEmail?: string;
  officeId?: string;
  roleId?: string;
  designationId?: string;
  reportingManagerId?: string;
  active?: boolean;
};

export type ServerOffice = {
  id: string;
  name: string;
};

export type ServerAttendanceResult = {
  employeeId: string;
  date: string;
  status: 'present' | 'late' | 'leave' | 'absent' | 'off' | 'holiday' | 'future';
  lateMinutes?: number;
  earlyLeave?: boolean;
  earlyLeaveMinutes?: number;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  schedule?: { startTime: string; endTime: string; graceMinutes: number };
};

export type ServerAttendancePair = {
  employee: ServerEmployee;
  result: ServerAttendanceResult;
};

export type ServerTodayTask = {
  id: string;
  code?: string;
  title: string;
  status: string;
  priorityId?: string;
  priorityBand?: string;
  dueDate?: string;
  leadId?: string;
  followUpOf?: string;
  ownerId?: string;
  assigneeIds?: string[];
  createdBy?: string;
  createdAt?: string;
  version: number;
};

export type ServerTodayLead = {
  id: string;
  code?: string;
  companyName: string;
  leadTypeId?: string;
  stageId?: string;
  ownerId?: string;
  city?: string;
  followUpDate?: string;
};

export type ServerLeaveRequest = {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  fromDate: string;
  toDate: string;
  days: number;
  reason?: string;
  appealReason?: string;
  status: string;
  rejectedDate?: string;
};

export type ServerAnnouncement = {
  id: string;
  title: string;
  content?: string;
  status?: string;
  createdBy?: string;
  publishAt?: string;
  scheduledAt?: string;
  createdAt?: string;
};

export type ServerItemRequest = {
  id: string;
  code?: string;
  name: string;
  purchaseCost?: string | number;
  status: string;
  ownerId?: string;
};

export type ServerInventoryMove = {
  id: string;
  code?: string;
  movementType?: string;
  status: string;
  leadId?: string;
  warehouseId?: string;
  ownerId?: string;
  lines?: Array<{ itemId?: string; quantity?: number }>;
};

export type ServerVisit = {
  id: string;
  leadId: string;
  employeeId: string;
  checkInAt: string;
  checkOutAt?: string | null;
  status?: string;
  insideRadius?: boolean;
  distanceMetres?: number;
};

export type TodayPayload = DashboardPayload & {
  leads: { total: number; open: number };
  tasks: { total: number; due: number; myDue: number };
  dueTasks: ServerTodayTask[];
  myTasks: ServerTodayTask[];
  dueFollowups: ServerTodayLead[];
  myFollowups: ServerTodayLead[];
  announcements: ServerAnnouncement[];
  pendingLeaves: ServerLeaveRequest[];
  appeals: ServerLeaveRequest[];
  lateAttendance: ServerAttendancePair[];
  absences: ServerAttendancePair[];
  attendance: ServerAttendancePair[];
  upcomingAnnouncements: ServerAnnouncement[];
  upcomingHolidays: Array<{ id: string; date: string; name: string }>;
  activeVisits: ServerVisit[];
  employees: ServerEmployee[];
  offices: ServerOffice[];
  leadRows: ServerTodayLead[];
  items: Array<{ id: string; name: string }>;
  leaveTypes: Array<{ id: string; code?: string; name?: string }>;
  priorities: Array<{ id: string; code?: string; name?: string }>;
  pendingItemRequests: ServerItemRequest[];
  inventoryApprovals: ServerInventoryMove[];
};

export function getDashboard(
  range: DashboardRangeKey | 'custom',
  signalOrOpts?: AbortSignal | { stateId?: string; ownerId?: string; officeId?: string; fromDate?: string; toDate?: string; signal?: AbortSignal },
) {
  const opts =
    signalOrOpts && 'stateId' in signalOrOpts ||
    (signalOrOpts && 'ownerId' in signalOrOpts) ||
    (signalOrOpts && 'officeId' in signalOrOpts) ||
    (signalOrOpts && 'fromDate' in signalOrOpts) ||
    (signalOrOpts && 'toDate' in signalOrOpts) ||
    (signalOrOpts && 'signal' in signalOrOpts)
      ? (signalOrOpts as { stateId?: string; ownerId?: string; officeId?: string; fromDate?: string; toDate?: string; signal?: AbortSignal })
      : { signal: signalOrOpts as AbortSignal | undefined };
  const sp = new URLSearchParams({ range: String(range || '6') });
  if (opts.fromDate) sp.set('fromDate', opts.fromDate);
  if (opts.toDate) sp.set('toDate', opts.toDate);
  if (opts.stateId) sp.set('stateId', opts.stateId);
  if (opts.ownerId) sp.set('ownerId', opts.ownerId);
  if (opts.officeId) sp.set('officeId', opts.officeId);
  return request<{ data: DashboardPayload }>(`/dashboard?${sp.toString()}`, { signal: opts.signal });
}

export function getToday(signal?: AbortSignal) {
  return request<{ data: TodayPayload }>('/today', { signal });
}

export function listTodayTasksWindow(signal?: AbortSignal) {
  return request<{ data: ServerTodayTask[]; meta: { page: number; pageSize: number; total: number } }>(
    '/tasks?page=1&pageSize=200&sortBy=dueDate&sortOrder=asc',
    { signal },
  );
}

export function listVisitsByDate(date: string, signal?: AbortSignal) {
  return request<{ data: ServerVisit[]; meta: { page: number; pageSize: number; total: number } }>(
    `/visits?fromDate=${encodeURIComponent(date)}&toDate=${encodeURIComponent(date)}&page=1&pageSize=100`,
    { signal },
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0));
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = parseIsoDate(iso);
  return `${String(d.getUTCDate()).padStart(2, '0')} ${MONTHS[d.getUTCMonth()]}`;
}

export function formatUpperDate(iso: string): string {
  const d = parseIsoDate(iso);
  return `${String(d.getUTCDate()).padStart(2, '0')} ${MONTHS[d.getUTCMonth()].toUpperCase()} ${d.getUTCFullYear()}`;
}

export function formatIsoClock12(isoOrHm?: string | null): string {
  if (!isoOrHm) return '—';
  if (/^\d{2}:\d{2}/.test(isoOrHm)) {
    const [hRaw, m] = isoOrHm.slice(0, 5).split(':').map(Number);
    const ap = hRaw >= 12 ? 'pm' : 'am';
    const h12 = hRaw % 12 || 12;
    return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ap}`;
  }
  const d = new Date(isoOrHm);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return d.toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).toLowerCase();
  } catch {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }).toLowerCase();
  }
}

export function formatIsoHm24(iso?: string | null): string {
  if (!iso) return '09:00';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '09:00';
  try {
    return d.toLocaleTimeString('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}

export function greetingForHour(now = new Date()): string {
  let hour = now.getHours();
  try {
    const ist = now.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false });
    const parsed = Number(ist.slice(0, 2));
    if (Number.isFinite(parsed)) hour = parsed;
  } catch { /* fallback to device hour */ }
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function formatPeriodDescription(period: DashboardPayload['period']): { title: string; vs: string } {
  const from = parseIsoDate(period.from);
  const to = parseIsoDate(period.to);
  const fmt = (d: Date, withYear = false) =>
    `${String(d.getUTCDate()).padStart(2, '0')} ${MONTHS[d.getUTCMonth()]}${withYear ? ` ${d.getUTCFullYear()}` : ''}`;
  const mLab = (d: Date) => `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`;

  if (period.range === 'today') {
    return { title: `Today · ${WEEKDAYS_FULL[from.getUTCDay()].slice(0, 3)} ${fmt(from, true)}`, vs: 'vs yesterday' };
  }
  if (period.range === 'yesterday') {
    return { title: `Yesterday · ${WEEKDAYS_FULL[from.getUTCDay()].slice(0, 3)} ${fmt(from, true)}`, vs: 'vs the day before' };
  }
  if (period.range === 'lastweek') {
    return { title: `Last week · ${fmt(from)} – ${fmt(to, true)}`, vs: 'vs the week before' };
  }
  if (period.range === '3' || period.range === '6' || period.range === '12') {
    return {
      title: `${mLab(from)} – ${mLab(to)} (last ${period.range} full months)`,
      vs: `vs previous ${period.range} months`,
    };
  }
  return { title: `${fmt(from)} – ${fmt(to, true)}`, vs: 'vs earlier period' };
}

export function formatSavingCrore(annualRupees: number): string {
  if (!Number.isFinite(annualRupees) || annualRupees === 0) return '₹0.0 Cr';
  if (Math.abs(annualRupees) >= 1e6) return `₹${(annualRupees / 1e7).toFixed(1)} Cr`;
  return `₹${(annualRupees / 1e5).toFixed(1)} L`;
}

export type TeamSortKey = 'leads' | 'won' | 'name' | 'state';

export function sortTeamEngineers(team: TeamEngineerMetric[], sortBy: TeamSortKey): TeamEngineerMetric[] {
  const copy = [...team];
  copy.sort((a, b) => {
    if (sortBy === 'leads') return b.leads - a.leads || b.won - a.won || a.name.localeCompare(b.name);
    if (sortBy === 'won') return b.won - a.won || b.leads - a.leads || a.name.localeCompare(b.name);
    if (sortBy === 'state') return a.state.localeCompare(b.state) || b.leads - a.leads;
    return a.name.localeCompare(b.name);
  });
  return copy;
}

export type WeekDayItem = {
  dow: string;
  num: number;
  iso: string;
  label: string;
  dot: boolean;
};

export function addDaysIso(iso: string, days: number): string {
  const d = parseIsoDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function buildWeekStrip(
  anchorIso: string,
  tasks: ServerTodayTask[],
  leads: ServerTodayLead[],
): WeekDayItem[] {
  const d = parseIsoDate(anchorIso);
  const mondayOffset = -((d.getUTCDay() + 6) % 7);
  const monday = addDaysIso(anchorIso, mondayOffset);
  return Array.from({ length: 7 }, (_, i) => {
    const iso = addDaysIso(monday, i);
    const dt = parseIsoDate(iso);
    const hasTask = tasks.some(t => t.status !== 'done' && (t.dueDate === iso || (iso === anchorIso && !!t.dueDate && t.dueDate < anchorIso)));
    const hasFu = leads.some(l => l.followUpDate === iso || (iso === anchorIso && !!l.followUpDate && l.followUpDate < anchorIso));
    return {
      dow: WEEKDAYS_SHORT[dt.getUTCDay()],
      num: dt.getUTCDate(),
      iso,
      label: `${WEEKDAYS_FULL[dt.getUTCDay()]}, ${dt.getUTCDate()} ${MONTHS[dt.getUTCMonth()]}`,
      dot: hasTask || hasFu,
    };
  });
}

export function findOwnAttendance(data: TodayPayload, user: AuthUser | null): ServerAttendancePair | undefined {
  if (!user) return undefined;
  return data.attendance.find(
    row =>
      (user.employeeId && row.employee.id === user.employeeId) ||
      (user.email && row.employee.workEmail?.toLowerCase() === user.email.toLowerCase()),
  );
}

export function buildHeroSubtitle(
  data: TodayPayload,
  user: AuthUser | null,
  isAdmin: boolean,
): string {
  const own = findOwnAttendance(data, user);
  if (!own) {
    return `${user?.role.name || 'Team'} · ${data.leads.open} open leads · ${data.tasks.myDue} tasks due`;
  }
  const officeName = data.offices.find(o => o.id === own.employee.officeId)?.name || 'Office';
  const r = own.result;
  let line = '';
  if (r.status === 'leave') {
    line = 'You are on leave today';
  } else if (r.status === 'absent') {
    line = 'You have not checked in today';
  } else if (r.status === 'off') {
    line = 'Week off today';
  } else if (r.status === 'holiday') {
    line = 'Holiday today';
  } else if (r.checkInAt) {
    line = `Checked in ${formatIsoClock12(r.checkInAt)}${
      r.status === 'late' && r.lateMinutes ? ` · ${r.lateMinutes} min late` : ' · on time'
    }${r.checkOutAt ? ` · checked out ${formatIsoClock12(r.checkOutAt)}` : ' · on duty'} · ${officeName}`;
  } else {
    line = officeName;
  }
  if (!isAdmin && r.schedule?.startTime) {
    line += ` · reporting ${formatIsoClock12(r.schedule.startTime)}, grace ${r.schedule.graceMinutes ?? 15} min`;
  }
  return line;
}

export type ServerInboxItem = {
  id: string;
  icon: 'calendar' | 'refresh-cw' | 'clock' | 'alert-circle' | 'bell' | 'volume-2' | 'plus' | 'list';
  actor?: string;
  title: string;
  sub?: string;
  route:
    | { kind: 'leaves'; leaveId?: string }
    | { kind: 'profile'; id: string; name: string }
    | { kind: 'notifications' }
    | { kind: 'announcements'; announcementId?: string }
    | { kind: 'item-requests' }
    | { kind: 'inventory' }
    | { kind: 'task'; id: string }
    | { kind: 'lead'; id: string };
};

export function buildTodayInbox(
  data: TodayPayload,
  notifications: NotificationRecord[],
  user: AuthUser | null,
  isMgr: boolean,
  isAdmin: boolean,
): ServerInboxItem[] {
  const out: ServerInboxItem[] = [];
  const empById = new Map(data.employees.map(e => [e.id, e]));
  const leaveTypeById = new Map(data.leaveTypes.map(lt => [lt.id, lt.name || lt.code || 'leave']));
  const myEmpId = user?.employeeId || '';

  if (isMgr) {
    for (const l of data.pendingLeaves) {
      const who = empById.get(l.employeeId)?.fullName || 'Team member';
      const ty = leaveTypeById.get(l.leaveTypeId) || 'leave';
      const range = l.toDate && l.toDate !== l.fromDate ? `${formatShortDate(l.fromDate)} – ${formatShortDate(l.toDate)}` : formatShortDate(l.fromDate);
      out.push({
        id: `lv-p-${l.id}`,
        icon: 'calendar',
        actor: who,
        title: `asked for ${l.days || 1} day${(l.days || 1) > 1 ? 's' : ''} of ${ty.toLowerCase()} · ${range}`,
        sub: l.reason,
        route: { kind: 'leaves', leaveId: l.id },
      });
    }

    for (const l of data.appeals) {
      const who = empById.get(l.employeeId)?.fullName || 'Team member';
      const ty = leaveTypeById.get(l.leaveTypeId) || 'leave';
      out.push({
        id: `lv-a-${l.id}`,
        icon: 'refresh-cw',
        actor: who,
        title: `appealed a rejected ${ty.toLowerCase()}`,
        sub: l.appealReason || undefined,
        route: { kind: 'leaves', leaveId: l.id },
      });
    }

    for (const pair of data.lateAttendance) {
      if (myEmpId && pair.employee.id === myEmpId) continue;
      out.push({
        id: `att-l-${pair.employee.id}`,
        icon: 'clock',
        actor: pair.employee.fullName,
        title: `checked in late · ${formatIsoClock12(pair.result.checkInAt)}`,
        sub: pair.result.schedule?.startTime
          ? `${pair.result.lateMinutes ?? 0} min after the ${formatIsoClock12(pair.result.schedule.startTime)} reporting time`
          : undefined,
        route: { kind: 'profile', id: pair.employee.id, name: pair.employee.fullName },
      });
    }

    for (const pair of data.absences) {
      if (myEmpId && pair.employee.id === myEmpId) continue;
      out.push({
        id: `att-a-${pair.employee.id}`,
        icon: 'alert-circle',
        actor: pair.employee.fullName,
        title: 'has not checked in today',
        sub: pair.result.schedule?.startTime
          ? `No leave applied · reporting time ${formatIsoClock12(pair.result.schedule.startTime)}`
          : 'No leave applied',
        route: { kind: 'profile', id: pair.employee.id, name: pair.employee.fullName },
      });
    }
  }

  if (isAdmin) {
    for (const req of data.pendingItemRequests) {
      const who = req.ownerId ? empById.get(req.ownerId)?.fullName : undefined;
      out.push({
        id: `ni-${req.id}`,
        icon: 'plus',
        actor: who,
        title: `${who ? 'submitted ' : 'New item pending · '}${req.name}`,
        sub: req.purchaseCost != null ? `cost ₹${Number(req.purchaseCost).toLocaleString('en-IN')}` : undefined,
        route: { kind: 'item-requests' },
      });
    }
  }

  if (isMgr) {
    for (const mv of data.inventoryApprovals) {
      const who = mv.ownerId ? empById.get(mv.ownerId)?.fullName : undefined;
      const lead = mv.leadId ? data.leadRows.find(l => l.id === mv.leadId) : undefined;
      out.push({
        id: `mv-${mv.id}`,
        icon: 'list',
        actor: who,
        title: mv.movementType === 'issue' && lead ? `requests material for ${lead.companyName}` : `recorded ${mv.movementType || 'movement'} · ${mv.code || mv.id.slice(0, 8)}`,
        sub: mv.lines?.length ? `${mv.lines.length} line item${mv.lines.length > 1 ? 's' : ''}` : undefined,
        route: { kind: 'inventory' },
      });
    }
  }

  for (const n of notifications.filter(item => !item.readAt).slice(0, 8)) {
    out.push({
      id: `notif-${n.id}`,
      icon: 'bell',
      title: n.title || 'Notification',
      sub: n.message,
      route: n.entityType === 'tasks' && n.entityId
        ? { kind: 'task', id: n.entityId }
        : n.entityType === 'leads' && n.entityId
        ? { kind: 'lead', id: n.entityId }
        : (n.entityType === 'leave-requests' || n.entityType === 'leave') && n.entityId
        ? { kind: 'leaves', leaveId: n.entityId }
        : n.entityType === 'comp-off-claims'
        ? { kind: 'leaves' }
        : n.entityType === 'announcements'
        ? { kind: 'announcements', announcementId: n.entityId ?? undefined }
        : (() => {
            const titleKey = (n.title ?? '').trim().toLowerCase();
            if (!n.entityType && titleKey) {
              const ann = [...(data.upcomingAnnouncements ?? []), ...(data.announcements ?? [])].find(
                a => a.title?.trim().toLowerCase() === titleKey,
              );
              if (ann) return { kind: 'announcements' as const, announcementId: ann.id };
            }
            return { kind: 'notifications' as const };
          })(),
    });
  }

  const seenAnnIds = new Set<string>();
  const feedAnnouncements = [
    ...(data.upcomingAnnouncements ?? []),
    ...(data.announcements ?? []).filter(a => String(a.status || '').toLowerCase() === 'published'),
  ].filter(ann => {
    if (!ann?.id || seenAnnIds.has(ann.id)) return false;
    seenAnnIds.add(ann.id);
    return true;
  });

  for (const ann of feedAnnouncements.slice(0, 4)) {
    const who = ann.createdBy ? empById.get(ann.createdBy)?.fullName : undefined;
    out.push({
      id: `ann-${ann.id}`,
      icon: 'volume-2',
      actor: who,
      title: `Announcement · ${ann.title}`,
      sub: ann.content?.replace(/\*\*/g, '').slice(0, 110),
      route: { kind: 'announcements', announcementId: ann.id },
    });
  }

  return out;
}

export function groupTeamToday(data: TodayPayload) {
  const lateList: Array<{ id: string; name: string; label: string }> = [];
  const notInList: Array<{ id: string; name: string; label: string }> = [];
  const leaveList: Array<{ id: string; name: string; label: string }> = [];
  const fieldList: Array<{ id: string; name: string; label: string }> = [];
  const officeList: Array<{ id: string; name: string; label: string }> = [];

  const activeFieldIds = new Set(data.activeVisits.map(v => v.employeeId));
  let presentCount = 0;
  let scheduledCount = 0;

  for (const pair of data.attendance) {
    const st = pair.result.status;
    if (['present', 'late', 'leave', 'absent'].includes(st)) scheduledCount++;
    if (st === 'present' || st === 'late') presentCount++;

    const first = pair.employee.fullName.split(' ')[0];
    const inLabel = pair.result.checkInAt ? `${first} ${formatIsoClock12(pair.result.checkInAt)}` : first;
    const item = { id: pair.employee.id, name: pair.employee.fullName, label: inLabel };

    if (st === 'late') lateList.push(item);
    else if (st === 'absent') notInList.push({ id: pair.employee.id, name: pair.employee.fullName, label: first });
    else if (st === 'leave') leaveList.push({ id: pair.employee.id, name: pair.employee.fullName, label: first });
    else if (st === 'present') {
      if (activeFieldIds.has(pair.employee.id)) fieldList.push(item);
      else officeList.push(item);
    }
  }

  return {
    presentCount,
    totalCount: scheduledCount || data.attendance.length,
    groups: [
      { title: `Late · ${lateList.length}`, list: lateList },
      { title: `Not checked in · ${notInList.length}`, list: notInList },
      { title: `On leave · ${leaveList.length}`, list: leaveList },
      { title: `In the field · ${fieldList.length}`, list: fieldList },
      { title: `In office · ${officeList.length}`, list: officeList },
    ],
  };
}
