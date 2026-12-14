import type { LeadStage } from '../industrial/types';

// Re-export shared helpers from industrial utils
export {
  stageBadgeStyle,
  priorityBadgeStyle,
  priorityLabel,
  scoreBarColor,
  formatSaving,
  formatDate,
  formatDateTime,
  followUpLabel,
  isOverdue,
  validateNoteBody,
  validateStageNote,
  // Create-form validators (shared with industrial)
  validateCompanyName,
  validatePositiveNumber,
  validateContactEmail,
} from '../industrial/utils';

// ─── Retail create-form static options ───────────────────────────────────

/**
 * Parse an optional price/discount string for the cylinder line payload.
 * Returns undefined for empty, non-numeric, or negative values so NaN never
 * reaches the API (backend @IsNumber() rejects NaN with a confusing 400).
 */
export function safeNum(s: string): number | undefined {
  if (!s.trim()) return undefined;
  const n = parseFloat(s);
  if (isNaN(n) || n < 0) return undefined;
  return n;
}

export const CYLINDER_TYPES = ['17 kg','19 kg','21 kg','33 kg','35 kg','47.5 kg'] as const;
export const BRANDS = ['HP','Indane','Bharat','Super Gas','Total','Go Gas','Pure','Others'] as const;
export const BUSINESS_TYPES = [
  'Hotel','Restaurant','Dhaba','Tiffin centre','Bakery','Sweet shop',
  'Hostel','Hospital','Industrial canteen','Caterer','Other',
] as const;

// ─── Retail-specific stage labels (WON → "Supplying") ────────────────────

export const RETAIL_STAGE_LABEL: Record<LeadStage, string> = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  QUALIFIED: 'Qualified',
  SITE_SURVEY: 'Site Survey',
  PROPOSAL_SENT: 'Proposal Sent',
  NEGOTIATION: 'Negotiation',
  ON_HOLD: 'On Hold',
  WON: 'Supplying',   // Retail override — matches backend RETAIL_STAGE_LABEL
  LOST: 'Lost',
};

export function retailStageLabel(stage: string): string {
  return RETAIL_STAGE_LABEL[stage as LeadStage] ?? stage;
}

export const RETAIL_STAGE_FILTER_OPTIONS: Array<{ label: string; value: LeadStage | '' }> = [
  { label: 'All', value: '' },
  { label: 'New', value: 'NEW' },
  { label: 'Contacted', value: 'CONTACTED' },
  { label: 'Qualified', value: 'QUALIFIED' },
  { label: 'Survey', value: 'SITE_SURVEY' },
  { label: 'Proposal', value: 'PROPOSAL_SENT' },
  { label: 'Negotiation', value: 'NEGOTIATION' },
  { label: 'On Hold', value: 'ON_HOLD' },
  { label: 'Supplying', value: 'WON' },   // Retail-specific label
  { label: 'Lost', value: 'LOST' },
];

// ─── Retail-specific formatters ───────────────────────────────────────────

/** Format cylindersPerMonth plain number. */
export function formatCylinders(qty: number | null): string {
  if (qty == null || qty <= 0) return '—';
  return `${qty} cyl/mo`;
}

/** Format a Decimal cylinder quantity string as a plain number. */
export function formatCylinderQty(value: string | null): string {
  if (value == null || value === '') return '—';
  const n = parseFloat(value);
  if (isNaN(n)) return '—';
  return n % 1 === 0 ? n.toFixed(0) : n.toFixed(2);
}

/** Format a Decimal price value as ₹ amount (no /mo suffix). */
export function formatPrice(value: string | null): string {
  if (value == null || value === '') return '—';
  const n = parseFloat(value);
  if (isNaN(n)) return '—';
  return `₹ ${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Format dealValuePerYear string as ₹ /yr label. */
export function formatDealValueYear(value: string | null): string {
  if (value == null || value === '') return '—';
  const n = parseFloat(value);
  if (isNaN(n) || n <= 0) return '—';
  if (n >= 1_00_000) return `₹ ${(n / 1_00_000).toFixed(2)} L/yr`;
  return `₹ ${Math.round(n).toLocaleString('en-IN')}/yr`;
}

/** Format marginPerMonth Admin-only field. */
export function formatMarginMonth(value: string | null | undefined): string {
  if (value == null || value === '') return '—';
  const n = parseFloat(value);
  if (isNaN(n) || n <= 0) return '—';
  if (n >= 1_00_000) return `₹ ${(n / 1_00_000).toFixed(2)} L/mo`;
  return `₹ ${Math.round(n).toLocaleString('en-IN')}/mo`;
}
