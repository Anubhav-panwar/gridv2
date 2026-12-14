/**
 * M06 Check-ins — automated tests
 * Tests cover all utility functions in src/checkins/utils.ts and type constants.
 * Plain ts-jest / node environment — no React Native components rendered.
 */

import {
  istTodayString,
  istWorkDateUTC,
  formatTime,
  formatDate,
  durationMinutes,
  formatDuration,
  outcomeLabel,
  outcomeShort,
  plannedStatusLabel,
  attendanceStatusLabel,
  isCheckedIn,
  isCheckedOut,
  validateNextStep,
  validateFollowUpDate,
  validateLeadSearch,
  leadTypeLabel,
} from '../src/checkins/utils';

import { VISIT_OUTCOMES } from '../src/checkins/types';
import type { AttendanceRecord, VisitOutcome } from '../src/checkins/types';

// ─── IST date helpers ─────────────────────────────────────────────────────────

describe('istTodayString()', () => {
  it('B01 — returns YYYY-MM-DD format for a known UTC time', () => {
    // 2026-12-12T10:00:00Z → IST 15:30 → still 2026-12-12
    expect(istTodayString(new Date('2026-12-12T10:00:00Z'))).toBe('2026-12-12');
  });

  it('B02 — rolls to next IST day before UTC midnight when IST is ahead', () => {
    // 2026-12-12T19:00:00Z → IST 00:30 on 2026-12-13
    expect(istTodayString(new Date('2026-12-12T19:00:00Z'))).toBe('2026-12-13');
  });

  it('B03 — handles exactly IST midnight (UTC 18:30 of previous day)', () => {
    // 2026-12-11T18:30:00Z → IST 2026-12-12T00:00:00
    expect(istTodayString(new Date('2026-12-11T18:30:00Z'))).toBe('2026-12-12');
  });

  it('B04 — one second before IST midnight stays on previous IST day', () => {
    // 2026-12-11T18:29:59Z → IST 2026-12-11T23:59:59
    expect(istTodayString(new Date('2026-12-11T18:29:59Z'))).toBe('2026-12-11');
  });

  it('B05 — returns string matching YYYY-MM-DD pattern', () => {
    expect(istTodayString()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('istWorkDateUTC()', () => {
  it('B06 — returns YYYY-MM-DDT00:00:00.000Z with IST date', () => {
    // 2026-12-12T10:00:00Z → IST date 2026-12-12
    expect(istWorkDateUTC(new Date('2026-12-12T10:00:00Z'))).toBe('2026-12-12T00:00:00.000Z');
  });

  it('B07 — rolls over correctly near IST midnight', () => {
    // 2026-12-12T19:00:00Z → IST date 2026-12-13
    expect(istWorkDateUTC(new Date('2026-12-12T19:00:00Z'))).toBe('2026-12-13T00:00:00.000Z');
  });

  it('B08 — returns string ending in T00:00:00.000Z', () => {
    expect(istWorkDateUTC()).toMatch(/T00:00:00\.000Z$/);
  });
});

// ─── Time / date formatting ────────────────────────────────────────────────────

describe('formatTime()', () => {
  it('B09 — formats ISO string to AM/PM time', () => {
    const result = formatTime('2026-12-12T04:30:00.000Z');
    // Result depends on system locale but must include AM/PM
    expect(result).toMatch(/AM|PM/i);
  });

  it('B10 — returns uppercase string', () => {
    const result = formatTime('2026-12-12T04:30:00.000Z');
    expect(result).toBe(result.toUpperCase());
  });
});

describe('formatDate()', () => {
  it('B11 — formats ISO string to human-readable date', () => {
    const result = formatDate('2026-12-12T00:00:00.000Z');
    expect(result).toContain('2026');
    expect(result).toContain('Dec');
  });
});

describe('durationMinutes()', () => {
  it('B12 — returns 0 for same timestamps', () => {
    const t = '2026-12-12T10:00:00.000Z';
    expect(durationMinutes(t, t)).toBe(0);
  });

  it('B13 — returns 60 for 1-hour gap', () => {
    expect(durationMinutes('2026-12-12T10:00:00.000Z', '2026-12-12T11:00:00.000Z')).toBe(60);
  });

  it('B14 — rounds to nearest minute (45 seconds → 1 min)', () => {
    expect(durationMinutes('2026-12-12T10:00:00.000Z', '2026-12-12T10:00:45.000Z')).toBe(1);
  });

  it('B15 — rounds down (25 seconds → 0 min)', () => {
    expect(durationMinutes('2026-12-12T10:00:00.000Z', '2026-12-12T10:00:25.000Z')).toBe(0);
  });
});

describe('formatDuration()', () => {
  it('B16 — returns "< 1 min" for 0 minutes', () => {
    expect(formatDuration(0)).toBe('< 1 min');
  });

  it('B17 — returns "45 min" for 45 minutes', () => {
    expect(formatDuration(45)).toBe('45 min');
  });

  it('B18 — returns "1 h" for exactly 60 minutes', () => {
    expect(formatDuration(60)).toBe('1 h');
  });

  it('B19 — returns "1 h 25 min" for 85 minutes', () => {
    expect(formatDuration(85)).toBe('1 h 25 min');
  });

  it('B20 — returns "2 h" for 120 minutes', () => {
    expect(formatDuration(120)).toBe('2 h');
  });
});

// ─── Visit outcome labels ─────────────────────────────────────────────────────

describe('outcomeLabel()', () => {
  it('B21 — TECHNICAL_AGREEMENT → "Technical Agreement"', () => {
    expect(outcomeLabel('TECHNICAL_AGREEMENT')).toBe('Technical Agreement');
  });

  it('B22 — READY_FOR_PROPOSAL → "Ready for Proposal"', () => {
    expect(outcomeLabel('READY_FOR_PROPOSAL')).toBe('Ready for Proposal');
  });

  it('B23 — NEUTRAL → "Neutral"', () => {
    expect(outcomeLabel('NEUTRAL')).toBe('Neutral');
  });

  it('B24 — CUSTOMER_UNAVAILABLE → "Customer Unavailable"', () => {
    expect(outcomeLabel('CUSTOMER_UNAVAILABLE')).toBe('Customer Unavailable');
  });

  it('B25 — NEGATIVE → "Negative"', () => {
    expect(outcomeLabel('NEGATIVE')).toBe('Negative');
  });

  it('B26 — OTHER → "Other"', () => {
    expect(outcomeLabel('OTHER')).toBe('Other');
  });
});

describe('outcomeShort()', () => {
  it('B27 — shortens TECHNICAL_AGREEMENT to "Tech. Agreement"', () => {
    expect(outcomeShort('TECHNICAL_AGREEMENT')).toBe('Tech. Agreement');
  });

  it('B28 — shortens CUSTOMER_UNAVAILABLE to "Unavailable"', () => {
    expect(outcomeShort('CUSTOMER_UNAVAILABLE')).toBe('Unavailable');
  });

  it('B29 — leaves NEUTRAL unchanged (uses full label)', () => {
    expect(outcomeShort('NEUTRAL')).toBe('Neutral');
  });
});

// ─── Planned visit status labels ──────────────────────────────────────────────

describe('plannedStatusLabel()', () => {
  it('B30 — PLANNED → "Planned"', () => {
    expect(plannedStatusLabel('PLANNED')).toBe('Planned');
  });

  it('B31 — IN_PROGRESS → "In Progress"', () => {
    expect(plannedStatusLabel('IN_PROGRESS')).toBe('In Progress');
  });

  it('B32 — COMPLETED → "Completed"', () => {
    expect(plannedStatusLabel('COMPLETED')).toBe('Completed');
  });

  it('B33 — CANCELLED → "Cancelled"', () => {
    expect(plannedStatusLabel('CANCELLED')).toBe('Cancelled');
  });
});

// ─── Attendance status labels ─────────────────────────────────────────────────

describe('attendanceStatusLabel()', () => {
  it('B34 — PRESENT → "Present"', () => {
    expect(attendanceStatusLabel('PRESENT')).toBe('Present');
  });

  it('B35 — LATE → "Late"', () => {
    expect(attendanceStatusLabel('LATE')).toBe('Late');
  });

  it('B36 — ABSENT → "Absent"', () => {
    expect(attendanceStatusLabel('ABSENT')).toBe('Absent');
  });

  it('B37 — HALF_DAY → "Half Day"', () => {
    expect(attendanceStatusLabel('HALF_DAY')).toBe('Half Day');
  });

  it('B38 — unknown status passes through', () => {
    expect(attendanceStatusLabel('CUSTOM')).toBe('CUSTOM');
  });
});

// ─── Attendance helpers ───────────────────────────────────────────────────────

function makeAttendance(overrides: Partial<AttendanceRecord> = {}): AttendanceRecord {
  return {
    id: 'att-1',
    workDate: '2026-12-12T00:00:00.000Z',
    status: 'PRESENT',
    checkInAt: null,
    checkOutAt: null,
    checkInNote: null,
    office: null,
    ...overrides,
  };
}

describe('isCheckedIn()', () => {
  it('B39 — returns false for null record', () => {
    expect(isCheckedIn(null)).toBe(false);
  });

  it('B40 — returns false when checkInAt is null', () => {
    expect(isCheckedIn(makeAttendance({ checkInAt: null }))).toBe(false);
  });

  it('B41 — returns true when checkInAt is set', () => {
    expect(isCheckedIn(makeAttendance({ checkInAt: '2026-12-12T04:00:00.000Z' }))).toBe(true);
  });
});

describe('isCheckedOut()', () => {
  it('B42 — returns false for null record', () => {
    expect(isCheckedOut(null)).toBe(false);
  });

  it('B43 — returns false when checkOutAt is null', () => {
    expect(isCheckedOut(makeAttendance({ checkOutAt: null }))).toBe(false);
  });

  it('B44 — returns true when checkOutAt is set', () => {
    expect(isCheckedOut(makeAttendance({ checkOutAt: '2026-12-12T10:00:00.000Z' }))).toBe(true);
  });
});

// ─── Validation ───────────────────────────────────────────────────────────────

describe('validateNextStep()', () => {
  it('B45 — returns error for empty string', () => {
    expect(validateNextStep('')).not.toBeNull();
  });

  it('B46 — returns error for whitespace-only', () => {
    expect(validateNextStep('   ')).not.toBeNull();
  });

  it('B47 — returns error for string shorter than 3 chars', () => {
    expect(validateNextStep('ab')).not.toBeNull();
  });

  it('B48 — returns null for valid 3-char string', () => {
    expect(validateNextStep('abc')).toBeNull();
  });

  it('B49 — returns error for string over 500 chars', () => {
    expect(validateNextStep('a'.repeat(501))).not.toBeNull();
  });

  it('B50 — returns null for 500-char string', () => {
    expect(validateNextStep('a'.repeat(500))).toBeNull();
  });

  it('B51 — trims before validation (3 spaces + text counts)', () => {
    expect(validateNextStep('   abc   ')).toBeNull();
  });
});

describe('validateFollowUpDate()', () => {
  it('B52 — returns null for empty string (optional field)', () => {
    expect(validateFollowUpDate('')).toBeNull();
  });

  it('B53 — returns null for whitespace (optional field)', () => {
    expect(validateFollowUpDate('   ')).toBeNull();
  });

  it('B54 — returns error for wrong format (DD/MM/YYYY)', () => {
    expect(validateFollowUpDate('12/12/2026')).not.toBeNull();
  });

  it('B55 — returns error for invalid ISO date', () => {
    expect(validateFollowUpDate('2026-13-01')).not.toBeNull();
  });

  it('B56 — returns null for valid YYYY-MM-DD date', () => {
    expect(validateFollowUpDate('2026-12-12')).toBeNull();
  });

  it('B57 — returns error for partial date', () => {
    expect(validateFollowUpDate('2026-12')).not.toBeNull();
  });

  it('B75 — returns error for overflow date (Feb 30 rolls to March)', () => {
    expect(validateFollowUpDate('2026-02-30')).not.toBeNull();
  });

  it('B76 — returns error for month 13', () => {
    expect(validateFollowUpDate('2026-13-01')).not.toBeNull();
  });

  it('B77 — returns null for a valid leap-year date (Feb 29 2028)', () => {
    expect(validateFollowUpDate('2028-02-29')).toBeNull();
  });

  it('B78 — returns error for Feb 29 on a non-leap year', () => {
    expect(validateFollowUpDate('2026-02-29')).not.toBeNull();
  });
});

describe('validateLeadSearch()', () => {
  it('B58 — returns error for empty string', () => {
    expect(validateLeadSearch('')).not.toBeNull();
  });

  it('B59 — returns error for single character', () => {
    expect(validateLeadSearch('a')).not.toBeNull();
  });

  it('B60 — returns null for 2-char string', () => {
    expect(validateLeadSearch('ab')).toBeNull();
  });

  it('B61 — returns null for normal query', () => {
    expect(validateLeadSearch('Acme Corp')).toBeNull();
  });
});

// ─── Lead type label ──────────────────────────────────────────────────────────

describe('leadTypeLabel()', () => {
  it('B62 — INDUSTRIAL → "Industrial"', () => {
    expect(leadTypeLabel('INDUSTRIAL')).toBe('Industrial');
  });

  it('B63 — RETAIL → "Retail"', () => {
    expect(leadTypeLabel('RETAIL')).toBe('Retail');
  });

  it('B64 — TEAAS → "TEaaS"', () => {
    expect(leadTypeLabel('TEAAS')).toBe('TEaaS');
  });

  it('B65 — unknown type passes through', () => {
    expect(leadTypeLabel('OTHER')).toBe('OTHER');
  });
});

// ─── VISIT_OUTCOMES constant ──────────────────────────────────────────────────

describe('VISIT_OUTCOMES', () => {
  it('B66 — contains exactly 6 outcomes', () => {
    expect(VISIT_OUTCOMES).toHaveLength(6);
  });

  it('B67 — contains TECHNICAL_AGREEMENT', () => {
    expect(VISIT_OUTCOMES).toContain('TECHNICAL_AGREEMENT');
  });

  it('B68 — contains READY_FOR_PROPOSAL', () => {
    expect(VISIT_OUTCOMES).toContain('READY_FOR_PROPOSAL');
  });

  it('B69 — contains NEUTRAL', () => {
    expect(VISIT_OUTCOMES).toContain('NEUTRAL');
  });

  it('B70 — contains CUSTOMER_UNAVAILABLE', () => {
    expect(VISIT_OUTCOMES).toContain('CUSTOMER_UNAVAILABLE');
  });

  it('B71 — contains NEGATIVE', () => {
    expect(VISIT_OUTCOMES).toContain('NEGATIVE');
  });

  it('B72 — contains OTHER', () => {
    expect(VISIT_OUTCOMES).toContain('OTHER');
  });
});

// ─── IST boundary — attendance history query params ───────────────────────────

describe('istWorkDateUTC() — attendance history query format', () => {
  it('B73 — from and to both use same IST date string as YYYY-MM-DDT00:00:00.000Z', () => {
    const fixedNow = new Date('2026-12-12T08:00:00Z');
    const dateParam = istWorkDateUTC(fixedNow);
    // Both from and to should be the same value
    expect(dateParam).toBe('2026-12-12T00:00:00.000Z');
    // Confirm it can be used as both from= and to= params
    const url = `/field-activity/attendance/history?from=${dateParam}&to=${dateParam}`;
    expect(url).toContain('from=2026-12-12T00:00:00.000Z');
    expect(url).toContain('to=2026-12-12T00:00:00.000Z');
  });

  it('B74 — rolls to next IST day correctly for late-night UTC (19:00 UTC = 00:30 IST next day)', () => {
    const fixedNow = new Date('2026-12-12T19:30:00Z'); // IST: 2026-12-13T01:00:00
    expect(istWorkDateUTC(fixedNow)).toBe('2026-12-13T00:00:00.000Z');
  });
});
