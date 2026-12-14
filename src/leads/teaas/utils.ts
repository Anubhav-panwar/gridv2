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
  // Create-form validators
  validateCompanyName,
  validatePositiveNumber,
  validateContactEmail,
} from '../industrial/utils';

// ─── TEaaS create-form static options ─────────────────────────────────────

export const EQ_TYPES = [
  'Boiler',
  'Thermic fluid heater',
  'Hot water generator',
  'Hot air generator',
  'Others',
] as const;

/** The only equipment type that uses steam (kg/hr). All others use kcal/hr. */
export const BOILER_TYPE = 'Boiler';

export const TEAAS_SOURCES = [
  'Tender / award list',
  'Referral',
  'Cold outreach',
  'Website / inbound',
  'Other',
] as const;

export const BIO_TYPES = [
  'Rice husk',
  'Wood chips',
  'Briquettes',
  'Pellets',
  'Other biomass',
] as const;

/** Tenure picker options (label shown to user, value = months as string). */
export const TENURE_OPTIONS = [
  { label: '5 years (60 months)',   value: '60'  },
  { label: '7 years (84 months)',   value: '84'  },
  { label: '10 years (120 months)', value: '120' },
  { label: '15 years (180 months)', value: '180' },
] as const;

/**
 * Parse an optional numeric string for the TEaaS payload.
 * Returns undefined for empty, non-numeric, or negative inputs so NaN never
 * reaches the API (backend @IsNumber() rejects NaN with 400).
 */
export function safeNum(s: string): number | undefined {
  if (!s.trim()) return undefined;
  const n = parseFloat(s);
  if (isNaN(n) || n < 0) return undefined;
  return n;
}

/**
 * Returns true when both hrsPerDay and dpm are valid for inclusion in the
 * equipment payload (mirrors the web form's filter).
 */
export function isEquipLineValid(hrsPerDay: string, dpm: string): boolean {
  const hrs = parseFloat(hrsPerDay);
  const days = parseInt(dpm, 10);
  return (
    !isNaN(hrs) && hrs >= 0 && hrs <= 24 &&
    !isNaN(days) && days >= 1 && days <= 31
  );
}

/**
 * Validates a single equipment row for the create form.
 *
 * Returns '' when:
 *   - the row is completely empty/default (silent exclusion is correct), OR
 *   - all required fields are valid (row will be included in the payload).
 *
 * Returns an error string when the row has some user-entered data but
 * hrsPerDay or dpm are invalid — the caller should block submission and
 * display the error inline.
 *
 * "Empty/default" is defined as: no capacity entered, no hrsPerDay entered,
 * and dpm still at the default value of '26'.
 */
export function validateEquipRow(eq: {
  type: string;
  steam: string;
  kcal: string;
  hrsPerDay: string;
  dpm: string;
}): string {
  const isBoiler = eq.type === BOILER_TYPE;
  const capacity = isBoiler ? eq.steam : eq.kcal;
  const hasCapacity = capacity.trim() !== '';
  const hasHrs = eq.hrsPerDay.trim() !== '';
  const dpmChanged = eq.dpm !== '26';

  // Completely empty / default row — will be excluded silently, no error needed
  if (!hasCapacity && !hasHrs && !dpmChanged) return '';

  // Row has some user-entered data: validate the required fields
  if (!hasHrs) return 'Operating hrs/day is required (0–24)';
  const hrs = parseFloat(eq.hrsPerDay);
  if (isNaN(hrs) || hrs < 0 || hrs > 24) return 'Operating hrs/day must be 0–24';

  const days = parseInt(eq.dpm, 10);
  if (isNaN(days) || days < 1 || days > 31) return 'Days/month must be 1–31';

  return '';
}

// ─── TEaaS-specific stage labels (WON → "Active") ─────────────────────────

export const TEAAS_STAGE_LABEL: Record<LeadStage, string> = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  QUALIFIED: 'Qualified',
  SITE_SURVEY: 'Site Survey',
  PROPOSAL_SENT: 'Proposal Sent',
  NEGOTIATION: 'Negotiation',
  ON_HOLD: 'On Hold',
  WON: 'Active',   // TEaaS override — matches backend TEAAS_STAGE_LABEL
  LOST: 'Lost',
};

export function teaasStageLabel(stage: string): string {
  return TEAAS_STAGE_LABEL[stage as LeadStage] ?? stage;
}

export const TEAAS_STAGE_FILTER_OPTIONS: Array<{ label: string; value: LeadStage | '' }> = [
  { label: 'All', value: '' },
  { label: 'New', value: 'NEW' },
  { label: 'Contacted', value: 'CONTACTED' },
  { label: 'Qualified', value: 'QUALIFIED' },
  { label: 'Survey', value: 'SITE_SURVEY' },
  { label: 'Proposal', value: 'PROPOSAL_SENT' },
  { label: 'Negotiation', value: 'NEGOTIATION' },
  { label: 'On Hold', value: 'ON_HOLD' },
  { label: 'Active', value: 'WON' },   // TEaaS-specific label
  { label: 'Lost', value: 'LOST' },
];

// ─── TEaaS-specific formatters ────────────────────────────────────────────

/** Format gcalPerMonth string as "X.XX GCal/mo". */
export function formatGcal(value: string | null): string {
  if (value == null || value === '') return '—';
  const n = parseFloat(value);
  if (isNaN(n) || n <= 0) return '—';
  return `${n.toFixed(2)} GCal/mo`;
}

/** Format steam tonnes per month string. */
export function formatSteamTonnes(value: string | null | undefined): string {
  if (value == null || value === '') return '—';
  const n = parseFloat(value);
  if (isNaN(n) || n <= 0) return '—';
  return `${n.toFixed(2)} T/mo`;
}

/** Format tariff value as ₹/unit label. */
export function formatTariff(value: string | null, unit: string): string {
  if (value == null || value === '') return '—';
  const n = parseFloat(value);
  if (isNaN(n) || n <= 0) return '—';
  return `₹ ${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/${unit}`;
}

/** Format a Decimal currency value as ₹ X.XX/mo. */
export function formatBillMonth(value: string | null): string {
  if (value == null || value === '') return '—';
  const n = parseFloat(value);
  if (isNaN(n) || n <= 0) return '—';
  if (n >= 1_00_000) return `₹ ${(n / 1_00_000).toFixed(2)} L/mo`;
  return `₹ ${Math.round(n).toLocaleString('en-IN')}/mo`;
}

/** Format saving per month as ₹ X L/mo label (same scale as industrial formatSaving). */
export function formatSavingMonth(value: string | null): string {
  if (value == null || value === '') return '—';
  const n = parseFloat(value);
  if (isNaN(n) || n <= 0) return '—';
  if (n >= 1_00_000) return `₹ ${(n / 1_00_000).toFixed(2)} L/mo`;
  return `₹ ${Math.round(n).toLocaleString('en-IN')}/mo`;
}

/** Format equipment count. */
export function formatEquipmentCount(count: number): string {
  if (count === 0) return '—';
  return `${count} unit${count !== 1 ? 's' : ''}`;
}
