/**
 * Shared mockup-aligned validation helpers across all V101 mobile screens.
 * Mirrors field requirements (`*`) and rules from `Grid V101 - Mobile App.html`.
 */

export function isValidEmail(val: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
}

export function isValidPhone(val: string): boolean {
  const digits = val.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export function isValidGstin(val: string): boolean {
  const clean = val.replace(/[\s\-_]/g, '').toUpperCase();
  return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(clean);
}

export function isValidPan(val: string): boolean {
  return /^[A-Z]{5}[0-9]{4}[A-Z]$/i.test(val.trim());
}

export function isValidHsn(val: string): boolean {
  return /^\d{4}(\d{2})?(\d{2})?$/.test(val.trim());
}

export function isValidIsoDate(val: string): boolean {
  const clean = val.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return false;
  const ms = Date.parse(`${clean}T12:00:00Z`);
  if (!Number.isFinite(ms)) return false;
  return new Date(ms).toISOString().slice(0, 10) === clean;
}

export function validateDateRange(from: string, to: string, maxDays?: number): string | null {
  const f = from.trim();
  const t = to.trim();
  if (!isValidIsoDate(f) || !isValidIsoDate(t)) {
    return 'Enter valid From and To dates as YYYY-MM-DD.';
  }
  if (t < f) {
    return 'To date cannot be earlier than From date.';
  }
  if (maxDays != null) {
    const diff = Math.round((Date.parse(`${t}T12:00:00Z`) - Date.parse(`${f}T12:00:00Z`)) / 86400000);
    if (diff > maxDays) {
      return `Date range must be ${maxDays} days or less.`;
    }
  }
  return null;
}

export function isValidTime24(val: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(val.trim());
}

export function validateTimeRange(start: string, end: string): string | null {
  if (!isValidTime24(start) || !isValidTime24(end)) {
    return 'Use HH:MM 24-hour format, e.g. 09:30 and 18:30.';
  }
  const toMins = (hhmm: string) => {
    const [h, m] = hhmm.trim().split(':').map(Number);
    return h * 60 + m;
  };
  if (toMins(end) <= toMins(start)) {
    return 'End time must be later than Reporting start time.';
  }
  return null;
}

export function validateIndustrialStep1(input: {
  company: string;
  plantSelected: boolean;
  isOtherPlant?: boolean;
  otherPlant?: string;
  requirePhoneOrEmail?: boolean;
  phone?: string;
  email?: string;
  gstin?: string;
}): string | null {
  if (!input.company.trim()) return 'Company name is required.';
  if (!input.plantSelected) return 'Select a Plant type / industry.';
  if (input.isOtherPlant && !input.otherPlant?.trim()) return 'Write the name of the plant type.';
  const ph = (input.phone || '').trim();
  const em = (input.email || '').trim();
  if (input.requirePhoneOrEmail && !ph && !em) {
    return 'Add a mobile number or an email.';
  }
  if (ph && !isValidPhone(ph)) return 'Enter a valid 10-digit mobile number.';
  if (em && !isValidEmail(em)) return 'Enter a valid email address.';
  const gst = (input.gstin || '').trim();
  if (gst && !isValidGstin(gst)) return 'GSTIN must be a valid 15-character code (e.g. 36AABCV1234A1Z5).';
  return null;
}

export function validateIndustrialStep2(input: {
  fuelSelected: boolean;
  isOtherFuel?: boolean;
  otherFuel?: string;
  isOtherEquip?: boolean;
  otherEquip?: string;
  hours?: string;
  workingDays?: string;
  dailyUse?: string;
  monthlyUse?: string;
}): string | null {
  if (!input.fuelSelected) return 'Select the current fuel.';
  if (input.isOtherFuel && !input.otherFuel?.trim()) return 'Write the name of the fuel.';
  if (input.isOtherEquip && !input.otherEquip?.trim()) return 'Write the equipment name.';
  const hRaw = (input.hours || '').trim();
  if (hRaw) {
    const h = Number(hRaw);
    if (!Number.isFinite(h) || h <= 0 || h > 24) {
      return 'Operating hours per day must be between 1 and 24.';
    }
  }
  const wRaw = (input.workingDays || '').trim();
  if (wRaw) {
    const w = Number(wRaw);
    if (!Number.isFinite(w) || w < 1 || w > 31) {
      return 'Working days per month must be between 1 and 31.';
    }
  }
  const dRaw = (input.dailyUse || '').trim();
  const mRaw = (input.monthlyUse || '').trim();
  const d = dRaw ? Number(dRaw) : 0;
  const m = mRaw ? Number(mRaw) : 0;
  if (dRaw && (!Number.isFinite(d) || d <= 0)) return 'Daily consumption must be greater than zero.';
  if (mRaw && (!Number.isFinite(m) || m <= 0)) return 'Monthly consumption must be greater than zero.';
  if (d > 0 && m > 0 && m / d > 31) {
    return `Monthly ÷ daily consumption gives ${(m / d).toFixed(1)} days/month (> 31). Check both numbers.`;
  }
  return null;
}

export function validateProposalStepInput(
  stepIdx: number,
  inp: {
    company: string;
    fuel: string;
    hours: number | string;
    dailyL: number | string;
    monthlyL: number | string;
    cylinders?: string | number;
  },
): string | null {
  if (stepIdx === 0) {
    if (!String(inp.company || '').trim()) return 'Add the company name first.';
    return null;
  }
  if (stepIdx === 2) {
    if (!String(inp.fuel || '').trim()) return 'Choose the fuel the plant runs on today.';
    const h = Number(inp.hours);
    const d = Number(inp.dailyL);
    const m = Number(inp.monthlyL);
    if (!Number.isFinite(h) || h <= 0 || h > 24) {
      return 'Operating hours per day must be between 1 and 24.';
    }
    if (!Number.isFinite(d) || d <= 0) {
      return 'Daily use (litres) must be greater than zero.';
    }
    if (!Number.isFinite(m) || m <= 0) {
      return 'Monthly use (litres) must be greater than zero.';
    }
    const days = m / d;
    if (days > 31) {
      return `Monthly ÷ daily use gives ${days.toFixed(1)} days a month. Check the two figures.`;
    }
  }
  if (stepIdx === 3 && inp.cylinders !== undefined && String(inp.cylinders).trim() !== '') {
    const cyl = Number(inp.cylinders);
    if (!Number.isInteger(cyl) || cyl < 0 || (cyl !== 0 && cyl % 2 !== 0)) {
      return 'Cylinder count override must be 0 or an even whole number (paired manifold).';
    }
  }
  return null;
}

export function validateProposalAllSteps(inp: {
  company: string;
  fuel: string;
  hours: number | string;
  dailyL: number | string;
  monthlyL: number | string;
  cylinders?: string | number;
}): { step: number; message: string } | null {
  const s0 = validateProposalStepInput(0, inp);
  if (s0) return { step: 0, message: s0 };
  const s2 = validateProposalStepInput(2, inp);
  if (s2) return { step: 2, message: s2 };
  const s3 = validateProposalStepInput(3, inp);
  if (s3) return { step: 3, message: s3 };
  return null;
}

export function validateVendorStep1Input(input: {
  name: string;
  hasType?: boolean;
  hasCategory: boolean;
  gstin?: string;
  pan?: string;
  establishedYear?: string;
}): string | null {
  if (!input.name.trim()) return 'Vendor legal name is required.';
  if (input.hasType === false) return 'Select a vendor type.';
  if (!input.hasCategory) return 'Select a Category (BOQ head).';
  const gst = (input.gstin || '').trim();
  if (gst && !isValidGstin(gst)) return 'GSTIN must be a valid 15-character code.';
  const pan = (input.pan || '').trim();
  if (pan && !isValidPan(pan)) return 'PAN must be a valid 10-character code (e.g. AAPFS1234A).';
  const yr = (input.establishedYear || '').trim();
  if (yr && !/^(19|20)\d{2}$/.test(yr)) return 'Enter a 4-digit Year established (e.g. 2011).';
  return null;
}

export function validateVendorStep2Input(input: {
  phone?: string;
  alternatePhone?: string;
  email?: string;
}): string | null {
  const ph = (input.phone || '').trim();
  const alt = (input.alternatePhone || '').trim();
  const em = (input.email || '').trim();
  if (ph && !isValidPhone(ph)) return 'Enter a valid 10-digit primary phone / mobile.';
  if (alt && !isValidPhone(alt)) return 'Enter a valid 10-digit alternate contact number.';
  if (em && !isValidEmail(em)) return 'Enter a valid vendor contact email.';
  return null;
}

export function validateItemRequestInput(input: {
  name: string;
  hasCategory: boolean;
  hasSubcategory: boolean;
  hasUnit: boolean;
  cost: number | string;
  hsn?: string;
}): string | null {
  if (input.name.trim().length < 2) return 'Item name is required (at least 2 characters).';
  if (!input.hasCategory) return 'Pick a category.';
  if (!input.hasSubcategory) return 'Pick a sub-category.';
  if (!input.hasUnit) return 'Pick a unit (UOM).';
  const c = Number(input.cost);
  if (!Number.isFinite(c) || c <= 0) return 'Enter a valid Cost / purchase price greater than zero.';
  const hsn = (input.hsn || '').trim();
  if (hsn && !isValidHsn(hsn)) return 'HSN code must be 4, 6, or 8 digits.';
  return null;
}

export function validateAnnouncementCompose(input: {
  title: string;
  body: string;
  audienceType: 'all' | 'roles' | 'offices' | 'people';
  roleIds: string[];
  officeIds: string[];
  userIds: string[];
  channels: string[];
  mode: 'draft' | 'now' | 'schedule';
  scheduledAt?: string;
}): string | null {
  if (!input.title.trim()) return 'Announcement title is required.';
  if (!input.body.trim()) return 'Announcement message is required.';
  if (input.audienceType === 'roles' && input.roleIds.length === 0) {
    return 'Pick at least one target role.';
  }
  if (input.audienceType === 'offices' && input.officeIds.length === 0) {
    return 'Pick at least one target office.';
  }
  if (input.audienceType === 'people' && input.userIds.length === 0) {
    return 'Select at least one person to send to.';
  }
  if (input.channels.length === 0) {
    return 'Select at least one delivery channel (App, Email, or WhatsApp).';
  }
  if (input.mode === 'schedule') {
    const raw = (input.scheduledAt || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(raw)) {
      return 'Enter schedule date & time as YYYY-MM-DD HH:MM.';
    }
  }
  return null;
}
