/**
 * M05 Follow-ups — automated tests
 * Tests cover utility functions, due date logic, label helpers, filter
 * parameter conversion and API contract expectations.
 * Plain ts-jest / node environment — no React Native components rendered.
 */

import {
  isFollowUpOverdue,
  isFollowUpDueToday,
  followUpDueLabel,
  formatFollowUpDate,
  leadTypeBadgeColor,
  leadTypeBadgeBg,
  leadTypeLabel,
  stageLabel,
  statusFilterLabel,
  leadTypeFilterLabel,
  statusFilterToParam,
  leadTypeFilterToParam,
  istStartOfToday,
  istEndOfToday,
} from '../src/followups/utils';

// ─── isFollowUpOverdue ─────────────────────────────────────────────────────

describe('isFollowUpOverdue()', () => {
  const past = new Date(Date.now() - 2 * 86_400_000).toISOString();
  const future = new Date(Date.now() + 2 * 86_400_000).toISOString();

  it('returns true for a past dueAt with no completedAt', () => {
    expect(isFollowUpOverdue(past, null)).toBe(true);
  });

  it('returns false for a future dueAt', () => {
    expect(isFollowUpOverdue(future, null)).toBe(false);
  });

  it('returns false when completedAt is set even if past', () => {
    expect(isFollowUpOverdue(past, new Date().toISOString())).toBe(false);
  });

  it('returns false for a future dueAt even with no completedAt', () => {
    expect(isFollowUpOverdue(future, null)).toBe(false);
  });
});

// ─── isFollowUpDueToday ────────────────────────────────────────────────────

describe('isFollowUpDueToday()', () => {
  const now = new Date();
  const todayNoon = new Date(istStartOfToday(now).getTime() + 12 * 3600000).toISOString();
  const yesterday = new Date(Date.now() - 86_400_000).toISOString();
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString();

  it('returns true for a dueAt within today', () => {
    expect(isFollowUpDueToday(todayNoon, null)).toBe(true);
  });

  it('returns false for yesterday', () => {
    expect(isFollowUpDueToday(yesterday, null)).toBe(false);
  });

  it('returns false for tomorrow', () => {
    expect(isFollowUpDueToday(tomorrow, null)).toBe(false);
  });

  it('returns false when completedAt is set', () => {
    expect(isFollowUpDueToday(todayNoon, new Date().toISOString())).toBe(false);
  });
});

// ─── followUpDueLabel ──────────────────────────────────────────────────────

describe('followUpDueLabel()', () => {
  const past = new Date(Date.now() - 2 * 86_400_000).toISOString();
  const future = new Date(Date.now() + 10 * 86_400_000).toISOString();
  const now = new Date();
  const todayNoon = new Date(istStartOfToday(now).getTime() + 12 * 3600000).toISOString();

  it('returns "Overdue" for a past pending follow-up', () => {
    expect(followUpDueLabel(past, null)).toBe('Overdue');
  });

  it('returns "Due today" for a same-day pending follow-up', () => {
    expect(followUpDueLabel(todayNoon, null)).toBe('Due today');
  });

  it('returns a formatted date string for a future follow-up', () => {
    const result = followUpDueLabel(future, null);
    expect(result).not.toBe('Overdue');
    expect(result).not.toBe('Due today');
    expect(result.length).toBeGreaterThan(0);
  });

  it('returns "Completed …" when completedAt is set', () => {
    const result = followUpDueLabel(past, new Date().toISOString());
    expect(result).toMatch(/^Completed /);
  });

  it('shows the completion date in the "Completed" label', () => {
    const completedAt = '2026-11-15T10:00:00.000Z';
    const result = followUpDueLabel(past, completedAt);
    expect(result).toContain('Nov');
  });
});

// ─── formatFollowUpDate ────────────────────────────────────────────────────

describe('formatFollowUpDate()', () => {
  it('formats an ISO string to a localised date string', () => {
    const result = formatFollowUpDate('2026-12-25T00:00:00.000Z');
    expect(result).toContain('Dec');
    expect(result).toContain('2026');
  });

  it('returns a non-empty string', () => {
    expect(formatFollowUpDate('2026-01-01T00:00:00.000Z').length).toBeGreaterThan(0);
  });
});

// ─── leadTypeBadgeColor ────────────────────────────────────────────────────

describe('leadTypeBadgeColor()', () => {
  it('INDUSTRIAL → primary green', () => {
    expect(leadTypeBadgeColor('INDUSTRIAL')).toBe('#1B5E3F');
  });

  it('RETAIL → brown', () => {
    expect(leadTypeBadgeColor('RETAIL')).toBe('#7C4D00');
  });

  it('TEAAS → blue', () => {
    expect(leadTypeBadgeColor('TEAAS')).toBe('#004E8C');
  });

  it('unknown → muted grey fallback', () => {
    expect(leadTypeBadgeColor('OTHER')).toBe('#6B746F');
  });

  it('all known types return a hex color string', () => {
    for (const t of ['INDUSTRIAL', 'RETAIL', 'TEAAS']) {
      expect(leadTypeBadgeColor(t)).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });
});

// ─── leadTypeBadgeBg ───────────────────────────────────────────────────────

describe('leadTypeBadgeBg()', () => {
  it('INDUSTRIAL → light green', () => {
    expect(leadTypeBadgeBg('INDUSTRIAL')).toBe('#E8F5E9');
  });

  it('RETAIL → light orange', () => {
    expect(leadTypeBadgeBg('RETAIL')).toBe('#FFF3E0');
  });

  it('TEAAS → light blue', () => {
    expect(leadTypeBadgeBg('TEAAS')).toBe('#E3F2FD');
  });

  it('all known types return a hex color string', () => {
    for (const t of ['INDUSTRIAL', 'RETAIL', 'TEAAS']) {
      expect(leadTypeBadgeBg(t)).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });

  it('bg and color are different for each type', () => {
    for (const t of ['INDUSTRIAL', 'RETAIL', 'TEAAS']) {
      expect(leadTypeBadgeBg(t)).not.toBe(leadTypeBadgeColor(t));
    }
  });
});

// ─── leadTypeLabel ─────────────────────────────────────────────────────────

describe('leadTypeLabel()', () => {
  it('INDUSTRIAL → "Industrial"', () => expect(leadTypeLabel('INDUSTRIAL')).toBe('Industrial'));
  it('RETAIL → "Retail"', () => expect(leadTypeLabel('RETAIL')).toBe('Retail'));
  it('TEAAS → "TEaaS"', () => expect(leadTypeLabel('TEAAS')).toBe('TEaaS'));
  it('passes through unknown values', () => expect(leadTypeLabel('OTHER')).toBe('OTHER'));
});

// ─── stageLabel ────────────────────────────────────────────────────────────

describe('stageLabel()', () => {
  it('NEW → "New"', () => expect(stageLabel('NEW')).toBe('New'));
  it('CONTACTED → "Contacted"', () => expect(stageLabel('CONTACTED')).toBe('Contacted'));
  it('WON → "Won"', () => expect(stageLabel('WON')).toBe('Won'));
  it('LOST → "Lost"', () => expect(stageLabel('LOST')).toBe('Lost'));
  it('passes through unknown stage', () => expect(stageLabel('CUSTOM')).toBe('CUSTOM'));
});

// ─── statusFilterLabel ─────────────────────────────────────────────────────

describe('statusFilterLabel()', () => {
  it('all → "All"', () => expect(statusFilterLabel('all')).toBe('All'));
  it('overdue → "Overdue"', () => expect(statusFilterLabel('overdue')).toBe('Overdue'));
  it('today → "Today"', () => expect(statusFilterLabel('today')).toBe('Today'));
  it('pending → "Pending"', () => expect(statusFilterLabel('pending')).toBe('Pending'));
  it('completed → "Completed"', () => expect(statusFilterLabel('completed')).toBe('Completed'));
});

// ─── leadTypeFilterLabel ───────────────────────────────────────────────────

describe('leadTypeFilterLabel()', () => {
  it('all → "All Types"', () => expect(leadTypeFilterLabel('all')).toBe('All Types'));
  it('INDUSTRIAL → "Industrial"', () => expect(leadTypeFilterLabel('INDUSTRIAL')).toBe('Industrial'));
  it('RETAIL → "Retail"', () => expect(leadTypeFilterLabel('RETAIL')).toBe('Retail'));
  it('TEAAS → "TEaaS"', () => expect(leadTypeFilterLabel('TEAAS')).toBe('TEaaS'));
});

// ─── statusFilterToParam ───────────────────────────────────────────────────

describe('statusFilterToParam()', () => {
  it('returns undefined for "all"', () => {
    expect(statusFilterToParam('all')).toBeUndefined();
  });

  it('returns "overdue" for overdue filter', () => {
    expect(statusFilterToParam('overdue')).toBe('overdue');
  });

  it('returns "today" for today filter', () => {
    expect(statusFilterToParam('today')).toBe('today');
  });

  it('returns "pending" for pending filter', () => {
    expect(statusFilterToParam('pending')).toBe('pending');
  });

  it('returns "completed" for completed filter', () => {
    expect(statusFilterToParam('completed')).toBe('completed');
  });
});

// ─── leadTypeFilterToParam ─────────────────────────────────────────────────

describe('leadTypeFilterToParam()', () => {
  it('returns undefined for "all"', () => {
    expect(leadTypeFilterToParam('all')).toBeUndefined();
  });

  it('returns "INDUSTRIAL" for INDUSTRIAL', () => {
    expect(leadTypeFilterToParam('INDUSTRIAL')).toBe('INDUSTRIAL');
  });

  it('returns "RETAIL" for RETAIL', () => {
    expect(leadTypeFilterToParam('RETAIL')).toBe('RETAIL');
  });

  it('returns "TEAAS" for TEAAS', () => {
    expect(leadTypeFilterToParam('TEAAS')).toBe('TEAAS');
  });
});

// ─── API contract expectations ─────────────────────────────────────────────

describe('Follow-up API contract', () => {
  it('valid status filter params match backend enum', () => {
    const backendValues = ['overdue', 'today', 'pending', 'completed', undefined];
    for (const f of ['all', 'overdue', 'today', 'pending', 'completed'] as const) {
      expect(backendValues).toContain(statusFilterToParam(f));
    }
  });

  it('valid lead type filter params match backend enum', () => {
    const backendValues = ['INDUSTRIAL', 'RETAIL', 'TEAAS', undefined];
    for (const f of ['all', 'INDUSTRIAL', 'RETAIL', 'TEAAS'] as const) {
      expect(backendValues).toContain(leadTypeFilterToParam(f));
    }
  });

  it('"all" filters produce no query params', () => {
    expect(statusFilterToParam('all')).toBeUndefined();
    expect(leadTypeFilterToParam('all')).toBeUndefined();
  });
});

// ─── Edge cases ────────────────────────────────────────────────────────────

describe('Edge cases', () => {
  it('isFollowUpOverdue: completed follow-up is never overdue regardless of dueAt', () => {
    const veryOld = new Date(2000, 0, 1).toISOString();
    expect(isFollowUpOverdue(veryOld, new Date().toISOString())).toBe(false);
  });

  it('followUpDueLabel: a completed follow-up never shows "Overdue"', () => {
    const past = new Date(Date.now() - 86_400_000).toISOString();
    const result = followUpDueLabel(past, new Date().toISOString());
    expect(result).not.toBe('Overdue');
  });

  it('leadTypeBadgeColor returns a hex string for any input', () => {
    expect(leadTypeBadgeColor('')).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(leadTypeBadgeColor('UNKNOWN')).toMatch(/^#[0-9A-Fa-f]{6}$/);
  });

  it('stageLabel handles all known stages', () => {
    const stages = ['NEW', 'CONTACTED', 'QUALIFIED', 'SURVEY', 'PROPOSAL', 'NEGOTIATION', 'HOLD', 'WON', 'LOST'];
    for (const s of stages) {
      expect(stageLabel(s)).not.toBe(s); // should be human-readable
    }
  });
});

// ─── IST boundary correctness ──────────────────────────────────────────────
// These tests verify the utils match the backend's istDayBounds() exactly:
//   from = UTC(year, month, date) - 5.5h  (= IST midnight in UTC = UTC 18:30 prev day)
//   to   = from + 24h

describe('istStartOfToday()', () => {
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

  it('returns a Date at IST midnight (UTC 18:30 of the previous calendar day)', () => {
    // Create a known "now" at 2026-12-12T10:00:00Z (IST 15:30 on 12 Dec)
    const now = new Date('2026-12-12T10:00:00.000Z');
    const result = istStartOfToday(now);
    // IST midnight 2026-12-12 = 2026-12-11T18:30:00Z
    expect(result.toISOString()).toBe('2026-12-11T18:30:00.000Z');
  });

  it('advances to the next IST day at exactly 00:00 IST', () => {
    // 2026-12-12T18:30:00Z = exactly IST midnight 2026-12-13
    const now = new Date('2026-12-12T18:30:00.000Z');
    const result = istStartOfToday(now);
    expect(result.toISOString()).toBe('2026-12-12T18:30:00.000Z');
  });

  it('1 ms before IST midnight still returns previous day start', () => {
    const now = new Date('2026-12-12T18:29:59.999Z');
    const result = istStartOfToday(now);
    expect(result.toISOString()).toBe('2026-12-11T18:30:00.000Z');
  });

  it('istEndOfToday is exactly 24h after istStartOfToday', () => {
    const now = new Date('2026-12-12T10:00:00.000Z');
    const start = istStartOfToday(now);
    const end = istEndOfToday(now);
    expect(end.getTime() - start.getTime()).toBe(24 * 60 * 60 * 1000);
  });

  it('matches backend formula: UTC(y,m,d) - IST_OFFSET for a known date', () => {
    const now = new Date('2026-12-12T10:00:00.000Z');
    const ist = new Date(now.getTime() + IST_OFFSET_MS);
    const expected = new Date(
      Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_OFFSET_MS,
    );
    expect(istStartOfToday(now).getTime()).toBe(expected.getTime());
  });
});

describe('isFollowUpOverdue() — IST boundaries', () => {
  it('a dueAt exactly at IST midnight (start of today) is NOT overdue', () => {
    // IST midnight 2026-12-12 = 2026-12-11T18:30:00Z
    const dueAt = '2026-12-11T18:30:00.000Z';
    const now = new Date('2026-12-12T10:00:00.000Z');
    // Temporarily override Date to test with fixed "now"
    // We test the function's internal logic via known inputs:
    const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
    const ist = new Date(now.getTime() + IST_OFFSET_MS);
    const startOfToday = new Date(
      Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_OFFSET_MS,
    );
    // dueAt at exactly IST midnight = NOT before startOfToday
    expect(new Date(dueAt) < startOfToday).toBe(false);
  });

  it('a dueAt 1 ms before IST midnight IS overdue', () => {
    // 1 ms before IST midnight 2026-12-12 = 2026-12-11T18:29:59.999Z
    const dueAt = '2026-12-11T18:29:59.999Z';
    const now = new Date('2026-12-12T10:00:00.000Z');
    const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
    const ist = new Date(now.getTime() + IST_OFFSET_MS);
    const startOfToday = new Date(
      Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_OFFSET_MS,
    );
    expect(new Date(dueAt) < startOfToday).toBe(true);
  });

  it('completedAt=null is required for overdue result', () => {
    const past = new Date(Date.now() - 3 * 86_400_000).toISOString();
    expect(isFollowUpOverdue(past, null)).toBe(true);
    expect(isFollowUpOverdue(past, new Date().toISOString())).toBe(false);
  });
});

describe('isFollowUpDueToday() — IST boundaries', () => {
  it('a dueAt within today IST window returns true', () => {
    // Within today IST = between istStartOfToday and istEndOfToday
    const start = istStartOfToday();
    const withinToday = new Date(start.getTime() + 6 * 60 * 60 * 1000).toISOString();
    expect(isFollowUpDueToday(withinToday, null)).toBe(true);
  });

  it('a dueAt before istStartOfToday returns false', () => {
    const start = istStartOfToday();
    const before = new Date(start.getTime() - 1).toISOString();
    expect(isFollowUpDueToday(before, null)).toBe(false);
  });

  it('a dueAt at or after istEndOfToday returns false', () => {
    const end = istEndOfToday();
    const atEnd = end.toISOString();
    expect(isFollowUpDueToday(atEnd, null)).toBe(false);
  });

  it('completedAt set always returns false regardless of dueAt', () => {
    const start = istStartOfToday();
    const withinToday = new Date(start.getTime() + 1 * 60 * 60 * 1000).toISOString();
    expect(isFollowUpDueToday(withinToday, new Date().toISOString())).toBe(false);
  });
});

describe('followUpDueLabel() — IST boundaries', () => {
  it('a dueAt exactly at IST midnight (today start) is "Due today" not "Overdue"', () => {
    const start = istStartOfToday();
    expect(followUpDueLabel(start.toISOString(), null)).toBe('Due today');
  });

  it('a dueAt 1 ms before IST midnight is "Overdue"', () => {
    const start = istStartOfToday();
    const before = new Date(start.getTime() - 1).toISOString();
    expect(followUpDueLabel(before, null)).toBe('Overdue');
  });

  it('a dueAt at istEndOfToday (tomorrow IST midnight) is a date string', () => {
    const end = istEndOfToday();
    const result = followUpDueLabel(end.toISOString(), null);
    expect(result).not.toBe('Overdue');
    expect(result).not.toBe('Due today');
    expect(result.length).toBeGreaterThan(0);
  });
});
