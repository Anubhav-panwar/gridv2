import type { FollowUpStatusFilter, FollowUpLeadTypeFilter } from './types';

// ─── IST boundary helper ───────────────────────────────────────────────────

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Returns the start of today in IST as a UTC Date, matching the backend's
 * `istDayBounds().from` exactly: UTC midnight of the current IST date minus
 * the IST offset (= UTC 18:30 of the previous calendar day).
 */
export function istStartOfToday(now = new Date()): Date {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const dateUTC = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
  return new Date(dateUTC.getTime() - IST_OFFSET_MS);
}

/**
 * Returns the end of today in IST (= istStartOfToday + 24 h).
 */
export function istEndOfToday(now = new Date()): Date {
  return new Date(istStartOfToday(now).getTime() + 24 * 60 * 60 * 1000);
}

// ─── Due date helpers ──────────────────────────────────────────────────────

/**
 * Returns true when a pending follow-up's dueAt is strictly before the start
 * of today in IST — matching the backend's overdue definition.
 */
export function isFollowUpOverdue(dueAt: string, completedAt: string | null): boolean {
  if (completedAt) return false;
  return new Date(dueAt) < istStartOfToday();
}

/**
 * Returns true when a pending follow-up is due within today's IST window
 * [istStartOfToday, istEndOfToday).
 */
export function isFollowUpDueToday(dueAt: string, completedAt: string | null): boolean {
  if (completedAt) return false;
  const due = new Date(dueAt);
  return due >= istStartOfToday() && due < istEndOfToday();
}

/**
 * Human-readable due label for a follow-up card:
 * "Overdue" | "Due today" | "11 Dec 2026" | "Completed 11 Dec"
 */
export function followUpDueLabel(dueAt: string, completedAt: string | null): string {
  if (completedAt) {
    const d = new Date(completedAt);
    return `Completed ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
  }
  const due = new Date(dueAt);
  const todayStart = istStartOfToday();
  const todayEnd = istEndOfToday();
  if (due < todayStart) return 'Overdue';
  if (due < todayEnd) return 'Due today';
  return due.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Format a full ISO date as "11 Dec 2026". */
export function formatFollowUpDate(isoString: string): string {
  return new Date(isoString).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

// ─── Lead type helpers ─────────────────────────────────────────────────────

/** Returns the accent hex color for each lead type. */
export function leadTypeBadgeColor(leadType: string): string {
  if (leadType === 'INDUSTRIAL') return '#1B5E3F';
  if (leadType === 'RETAIL') return '#7C4D00';
  if (leadType === 'TEAAS') return '#004E8C';
  return '#6B746F';
}

/** Returns the light background hex for each lead type. */
export function leadTypeBadgeBg(leadType: string): string {
  if (leadType === 'INDUSTRIAL') return '#E8F5E9';
  if (leadType === 'RETAIL') return '#FFF3E0';
  if (leadType === 'TEAAS') return '#E3F2FD';
  return '#F3F4F6';
}

/** "INDUSTRIAL" → "Industrial", "RETAIL" → "Retail", "TEAAS" → "TEaaS" */
export function leadTypeLabel(leadType: string): string {
  if (leadType === 'INDUSTRIAL') return 'Industrial';
  if (leadType === 'RETAIL') return 'Retail';
  if (leadType === 'TEAAS') return 'TEaaS';
  return leadType;
}

// ─── Stage label helper ───────────────────────────────────────────────────

const STAGE_LABELS: Record<string, string> = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  QUALIFIED: 'Qualified',
  SURVEY: 'Survey',
  PROPOSAL: 'Proposal',
  NEGOTIATION: 'Negotiation',
  HOLD: 'Hold',
  WON: 'Won',
  LOST: 'Lost',
};

export function stageLabel(stage: string): string {
  return STAGE_LABELS[stage] ?? stage;
}

// ─── Filter label helpers ─────────────────────────────────────────────────

const STATUS_FILTER_LABELS: Record<FollowUpStatusFilter, string> = {
  all: 'All',
  overdue: 'Overdue',
  today: 'Today',
  pending: 'Pending',
  completed: 'Completed',
};

export function statusFilterLabel(filter: FollowUpStatusFilter): string {
  return STATUS_FILTER_LABELS[filter];
}

const LEAD_TYPE_FILTER_LABELS: Record<FollowUpLeadTypeFilter, string> = {
  all: 'All Types',
  INDUSTRIAL: 'Industrial',
  RETAIL: 'Retail',
  TEAAS: 'TEaaS',
};

export function leadTypeFilterLabel(filter: FollowUpLeadTypeFilter): string {
  return LEAD_TYPE_FILTER_LABELS[filter];
}

// ─── API query param helpers ───────────────────────────────────────────────

/** Converts a FollowUpStatusFilter into the backend query param value (or undefined for "all"). */
export function statusFilterToParam(filter: FollowUpStatusFilter): string | undefined {
  if (filter === 'all') return undefined;
  return filter; // 'overdue' | 'today' | 'pending' | 'completed' map 1:1 to backend
}

/** Converts a FollowUpLeadTypeFilter into the backend query param (or undefined for "all"). */
export function leadTypeFilterToParam(filter: FollowUpLeadTypeFilter): string | undefined {
  if (filter === 'all') return undefined;
  return filter;
}
