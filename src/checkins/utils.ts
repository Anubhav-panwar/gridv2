import type { VisitOutcome, PlannedVisitStatus, AttendanceRecord } from './types';

// ─── IST date helpers ──────────────────────────────────────────────────────

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Returns today's date in IST as "YYYY-MM-DD", matching backend `istWorkDate()`.
 * Used to build attendance history query params.
 */
export function istTodayString(now = new Date()): string {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns today's IST workDate as a full ISO string in UTC, matching
 * backend `istWorkDate()`: "YYYY-MM-DDT00:00:00.000Z" where YYYY-MM-DD is IST today.
 */
export function istWorkDateUTC(now = new Date()): string {
  return `${istTodayString(now)}T00:00:00.000Z`;
}

// ─── Time formatting ───────────────────────────────────────────────────────

/** "10:30 AM" from ISO string. */
export function formatTime(isoString: string): string {
  return new Date(isoString)
    .toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
    .toUpperCase();
}

/** "11 Dec 2026" from ISO string. */
export function formatDate(isoString: string): string {
  return new Date(isoString).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

/** Duration in minutes between two ISO strings. */
export function durationMinutes(from: string, to: string): number {
  return Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000);
}

/** "1 h 25 min" or "45 min" from minutes. */
export function formatDuration(minutes: number): string {
  if (minutes < 1) return '< 1 min';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

// ─── Visit outcome labels ──────────────────────────────────────────────────

const OUTCOME_LABELS: Record<VisitOutcome, string> = {
  TECHNICAL_AGREEMENT: 'Technical Agreement',
  READY_FOR_PROPOSAL: 'Ready for Proposal',
  NEUTRAL: 'Neutral',
  CUSTOMER_UNAVAILABLE: 'Customer Unavailable',
  NEGATIVE: 'Negative',
  OTHER: 'Other',
};

export function outcomeLabel(outcome: VisitOutcome): string {
  return OUTCOME_LABELS[outcome] ?? outcome;
}

export function outcomeShort(outcome: VisitOutcome): string {
  if (outcome === 'TECHNICAL_AGREEMENT') return 'Tech. Agreement';
  if (outcome === 'READY_FOR_PROPOSAL') return 'Ready for Proposal';
  if (outcome === 'CUSTOMER_UNAVAILABLE') return 'Unavailable';
  return outcomeLabel(outcome);
}

// ─── Planned visit status labels ───────────────────────────────────────────

const PLANNED_STATUS_LABELS: Record<PlannedVisitStatus, string> = {
  PLANNED: 'Planned',
  IN_PROGRESS: 'In Progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

export function plannedStatusLabel(status: PlannedVisitStatus): string {
  return PLANNED_STATUS_LABELS[status] ?? status;
}

// ─── Attendance helpers ────────────────────────────────────────────────────

const ATTENDANCE_STATUS_LABELS: Record<string, string> = {
  PRESENT: 'Present',
  LATE: 'Late',
  ABSENT: 'Absent',
  HALF_DAY: 'Half Day',
};

export function attendanceStatusLabel(status: string): string {
  return ATTENDANCE_STATUS_LABELS[status] ?? status;
}

/** Returns true if the user has checked in today (attendance record with checkInAt). */
export function isCheckedIn(record: AttendanceRecord | null): boolean {
  return record !== null && record.checkInAt !== null;
}

/** Returns true if the user has checked out today. */
export function isCheckedOut(record: AttendanceRecord | null): boolean {
  return record !== null && record.checkOutAt !== null;
}

// ─── Validation ───────────────────────────────────────────────────────────

export function validateNextStep(value: string): string | null {
  const v = value.trim();
  if (!v) return 'Next step is required.';
  if (v.length < 3) return 'Next step must be at least 3 characters.';
  if (v.length > 500) return 'Next step must be under 500 characters.';
  return null;
}

export function validateFollowUpDate(value: string): string | null {
  if (!value.trim()) return null;
  const v = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return 'Use YYYY-MM-DD format.';
  const [yStr, mStr, dStr] = v.split('-');
  const y = parseInt(yStr, 10), m = parseInt(mStr, 10), d = parseInt(dStr, 10);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (parsed.getUTCFullYear() !== y || parsed.getUTCMonth() + 1 !== m || parsed.getUTCDate() !== d) {
    return 'Invalid date.';
  }
  return null;
}

export function validateLeadSearch(value: string): string | null {
  if (!value.trim()) return 'Enter a company name to search.';
  if (value.trim().length < 2) return 'Enter at least 2 characters.';
  return null;
}

// ─── Lead type label ──────────────────────────────────────────────────────

export function leadTypeLabel(leadType: string): string {
  if (leadType === 'INDUSTRIAL') return 'Industrial';
  if (leadType === 'RETAIL') return 'Retail';
  if (leadType === 'TEAAS') return 'TEaaS';
  return leadType;
}
