import type { LeadStage, LeadPriority } from './types';

// ─── Stage labels ─────────────────────────────────────────────────────────

export const STAGE_LABEL: Record<LeadStage, string> = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  QUALIFIED: 'Qualified',
  SITE_SURVEY: 'Site Survey',
  PROPOSAL_SENT: 'Proposal Sent',
  NEGOTIATION: 'Negotiation',
  ON_HOLD: 'On Hold',
  WON: 'Won',
  LOST: 'Lost',
};

export function stageLabel(stage: string): string {
  return STAGE_LABEL[stage as LeadStage] ?? stage;
}

// Stage badge: { bg, text, border }
type BadgeStyle = { bg: string; text: string; border: string };

export function stageBadgeStyle(stage: string): BadgeStyle {
  switch (stage as LeadStage) {
    case 'NEW':           return { bg: '#EFF6FF', text: '#1D4ED8', border: '#BFDBFE' };
    case 'CONTACTED':     return { bg: '#F0FDFA', text: '#0F766E', border: '#99F6E4' };
    case 'QUALIFIED':     return { bg: '#F0FDF4', text: '#166534', border: '#86EFAC' };
    case 'SITE_SURVEY':   return { bg: '#EEF2FF', text: '#4338CA', border: '#C7D2FE' };
    case 'PROPOSAL_SENT': return { bg: '#FDF4FF', text: '#7E22CE', border: '#E9D5FF' };
    case 'NEGOTIATION':   return { bg: '#FFFBEB', text: '#92400E', border: '#FDE68A' };
    case 'ON_HOLD':       return { bg: '#F9FAFB', text: '#6B7280', border: '#E5E7EB' };
    case 'WON':           return { bg: '#DCFCE7', text: '#14532D', border: '#86EFAC' };
    case 'LOST':          return { bg: '#FEF2F2', text: '#991B1B', border: '#FCA5A5' };
    default:              return { bg: '#F9FAFB', text: '#6B7280', border: '#E5E7EB' };
  }
}

// Active / won / lost
export function isActiveStage(stage: string): boolean {
  return stage !== 'WON' && stage !== 'LOST' && stage !== 'ON_HOLD';
}

// ─── Priority badge ───────────────────────────────────────────────────────

export function priorityBadgeStyle(priority: string | null): BadgeStyle {
  switch (priority as LeadPriority) {
    case 'HIGH':   return { bg: '#FEF2F2', text: '#991B1B', border: '#FCA5A5' };
    case 'MEDIUM': return { bg: '#FFFBEB', text: '#92400E', border: '#FDE68A' };
    case 'LOW':    return { bg: '#F3F4F6', text: '#6B7280', border: '#E5E7EB' };
    default:       return { bg: '#F3F4F6', text: '#6B7280', border: '#E5E7EB' };
  }
}

export function priorityLabel(priority: string | null): string {
  if (priority === 'HIGH') return 'High';
  if (priority === 'MEDIUM') return 'Medium';
  if (priority === 'LOW') return 'Low';
  return '—';
}

// ─── Score bar color ──────────────────────────────────────────────────────

export function scoreBarColor(score: number | null): string {
  if (score == null) return '#D1D5DB';
  if (score >= 70) return '#16A34A';
  if (score >= 45) return '#D97706';
  return '#DC2626';
}

// ─── Saving / quantity formatting ─────────────────────────────────────────

/** Format savingPerMonth Decimal string as ₹ label. */
export function formatSaving(value: string | number | null): string {
  if (value == null || value === '') return '—';
  const n = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(n) || n <= 0) return '—';
  if (n >= 1_00_000) return `₹ ${(n / 1_00_000).toFixed(2)} L/mo`;
  return `₹ ${Math.round(n).toLocaleString('en-IN')}/mo`;
}

/** Format fuel kg per month. */
export function formatKgMonth(value: string | number | null): string {
  if (value == null || value === '') return '—';
  const n = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(n) || n <= 0) return '—';
  if (n >= 1000) return `${(n / 1000).toFixed(1)} t/mo`;
  return `${Math.round(n)} kg/mo`;
}

/** Format a Decimal quantity with a unit label. */
export function formatQty(
  value: string | number | null,
  unit: string | null,
): string {
  if (value == null || value === '') return '—';
  const n = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(n)) return '—';
  const display = n % 1 === 0 ? n.toFixed(0) : n.toFixed(2);
  return unit ? `${display} ${unit}` : display;
}

/** Format daily fuel range as "min – max unit/day". */
export function formatDailyRange(
  min: string | null,
  max: string | null,
  unit: string | null,
): string {
  if (!min && !max) return '—';
  const fMin = min ? parseFloat(min) : null;
  const fMax = max ? parseFloat(max) : null;
  if (fMin != null && fMax != null && fMin !== fMax) {
    const u = unit ? ` ${unit}/day` : '/day';
    return `${fMin.toFixed(0)} – ${fMax.toFixed(0)}${u}`;
  }
  const val = fMax ?? fMin;
  return formatQty(val, unit ? `${unit}/day` : null);
}

// ─── Date / time helpers ─────────────────────────────────────────────────

/** "11 Dec 2026" */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "11 Dec 2026, 10:30 AM" */
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  });
}

/** Relative label: "Overdue", "Due today", "11 Dec 2026" */
export function followUpLabel(dueAt: string, completedAt: string | null): string {
  if (completedAt) return `Done ${formatDate(completedAt)}`;
  const now = new Date();
  const due = new Date(dueAt);
  const diff = due.getTime() - now.getTime();
  if (diff < 0) return 'Overdue';
  if (diff < 86_400_000) return 'Due today';
  if (diff < 2 * 86_400_000) return 'Due tomorrow';
  return formatDate(dueAt);
}

export function isOverdue(dueAt: string, completedAt: string | null): boolean {
  return !completedAt && new Date(dueAt) < new Date();
}

// ─── Stage order for pagination-safe filtering ───────────────────────────

export const STAGE_FILTER_OPTIONS: Array<{ label: string; value: LeadStage | '' }> = [
  { label: 'All', value: '' },
  { label: 'New', value: 'NEW' },
  { label: 'Contacted', value: 'CONTACTED' },
  { label: 'Qualified', value: 'QUALIFIED' },
  { label: 'Survey', value: 'SITE_SURVEY' },
  { label: 'Proposal', value: 'PROPOSAL_SENT' },
  { label: 'Negotiation', value: 'NEGOTIATION' },
  { label: 'On Hold', value: 'ON_HOLD' },
  { label: 'Won', value: 'WON' },
  { label: 'Lost', value: 'LOST' },
];

// ─── Note validation ──────────────────────────────────────────────────────

export function validateNoteBody(body: string): string | null {
  const v = body.trim();
  if (!v) return 'Note body is required.';
  if (v.length < 2) return 'Note must be at least 2 characters.';
  if (v.length > 10000) return 'Note must be under 10,000 characters.';
  return null;
}

// ─── Stage change note validation (optional) ─────────────────────────────

export function validateStageNote(body: string): string | null {
  if (!body.trim()) return null;
  if (body.trim().length > 2000) return 'Note must be under 2,000 characters.';
  return null;
}

// ─── Create lead validation ───────────────────────────────────────────────

export function validateCompanyName(value: string): string | null {
  const v = value.trim();
  if (!v) return 'Company name is required.';
  if (v.length > 200) return 'Must be under 200 characters.';
  return null;
}

export function validateHoursPerDay(value: string): string | null {
  if (!value.trim()) return null;
  const n = parseFloat(value);
  if (isNaN(n) || n < 0 || n > 24) return 'Must be between 0 and 24.';
  return null;
}

export function validateWorkingDays(value: string): string | null {
  if (!value.trim()) return null;
  const n = parseInt(value, 10);
  if (isNaN(n) || n < 1 || n > 31) return 'Must be between 1 and 31.';
  return null;
}

export function validatePositiveNumber(value: string): string | null {
  if (!value.trim()) return null;
  const n = parseFloat(value);
  if (isNaN(n) || n < 0) return 'Must be a positive number.';
  return null;
}

export function validateContactEmail(value: string): string | null {
  if (!value.trim()) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return 'Invalid email address.';
  return null;
}
