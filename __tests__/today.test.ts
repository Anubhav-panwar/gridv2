/**
 * M03 Today Dashboard — automated tests
 * Tests cover utility functions, data transformation, and display logic.
 * No React Native components are rendered (plain ts-jest / node env).
 */

import {
  greeting,
  formatDashboardDate,
  formatTime,
  taskDueLabel,
  isOverdue,
  leadTypeLabel,
  priorityLabel,
  totalDueToday,
  totalOverdue,
  istDayBoundsFromDate,
} from '../src/today/utils';

// ─── greeting ──────────────────────────────────────────────────────────────

describe('greeting()', () => {
  function makeUTC(hour: number, minute = 0) {
    // We pass a UTC time; IST = UTC + 5:30, so IST hour = utcHour + 5 (+ 1 if min >= 30)
    const d = new Date();
    d.setUTCHours(hour, minute, 0, 0);
    return d;
  }

  it('returns "Good morning" for IST 05:00–11:59', () => {
    // IST 06:00 = UTC 00:30
    expect(greeting(makeUTC(0, 30))).toBe('Good morning');
  });

  it('returns "Good morning" for IST 11:00 = UTC 05:30', () => {
    expect(greeting(makeUTC(5, 30))).toBe('Good morning');
  });

  it('returns "Good afternoon" for IST 12:00 = UTC 06:30', () => {
    expect(greeting(makeUTC(6, 30))).toBe('Good afternoon');
  });

  it('returns "Good afternoon" for IST 14:00 = UTC 08:30', () => {
    expect(greeting(makeUTC(8, 30))).toBe('Good afternoon');
  });

  it('returns "Good evening" for IST 18:00 = UTC 12:30', () => {
    expect(greeting(makeUTC(12, 30))).toBe('Good evening');
  });

  it('returns "Good evening" for IST 20:30 = UTC 15:00', () => {
    expect(greeting(makeUTC(15, 0))).toBe('Good evening');
  });

  it('returns "Good night" for IST 22:00 = UTC 16:30', () => {
    expect(greeting(makeUTC(16, 30))).toBe('Good night');
  });
});

// ─── formatDashboardDate ───────────────────────────────────────────────────

describe('formatDashboardDate()', () => {
  it('formats "2026-12-11" into a localised string containing "Dec" and "2026"', () => {
    const result = formatDashboardDate('2026-12-11');
    expect(result).toContain('Dec');
    expect(result).toContain('2026');
    expect(result).toContain('11');
  });

  it('contains the day-of-week for 2026-12-11 (a Friday)', () => {
    const result = formatDashboardDate('2026-12-11');
    expect(result).toContain('Friday');
  });
});

// ─── formatTime ────────────────────────────────────────────────────────────

describe('formatTime()', () => {
  it('formats an ISO string to HH:MM AM/PM', () => {
    // 2026-12-11T08:30:00Z → IST 14:00
    const result = formatTime('2026-12-11T08:30:00.000Z');
    // Should have digits and AM or PM
    expect(result).toMatch(/\d+:\d+ (AM|PM)/i);
  });

  it('returns a non-empty string', () => {
    expect(formatTime('2026-12-11T06:00:00.000Z').length).toBeGreaterThan(0);
  });
});

// ─── taskDueLabel ──────────────────────────────────────────────────────────

describe('taskDueLabel()', () => {
  const { from, to } = istDayBoundsFromDate('2026-12-11');

  it('returns null for null dueAt', () => {
    expect(taskDueLabel(null, from, to)).toBeNull();
  });

  it('returns "Overdue" for a dueAt before today', () => {
    const yesterday = new Date(from.getTime() - 3_600_000).toISOString();
    expect(taskDueLabel(yesterday, from, to)).toBe('Overdue');
  });

  it('returns "Today HH:MM" for a dueAt within today', () => {
    const midday = new Date(from.getTime() + 6 * 3_600_000).toISOString();
    const result = taskDueLabel(midday, from, to);
    expect(result).toMatch(/^Today /);
  });

  it('returns a formatted date string for a future dueAt', () => {
    const nextWeek = new Date(to.getTime() + 86_400_000).toISOString();
    const result = taskDueLabel(nextWeek, from, to);
    expect(result).not.toBeNull();
    expect(result).not.toBe('Overdue');
    expect(result).not.toMatch(/^Today /);
  });
});

// ─── isOverdue ─────────────────────────────────────────────────────────────

describe('isOverdue()', () => {
  const { from } = istDayBoundsFromDate('2026-12-11');

  it('returns true when the date is before today start', () => {
    const before = new Date(from.getTime() - 1000).toISOString();
    expect(isOverdue(before, from)).toBe(true);
  });

  it('returns false when the date equals today start', () => {
    expect(isOverdue(from.toISOString(), from)).toBe(false);
  });

  it('returns false for a future date', () => {
    const future = new Date(from.getTime() + 3_600_000).toISOString();
    expect(isOverdue(future, from)).toBe(false);
  });
});

// ─── leadTypeLabel ─────────────────────────────────────────────────────────

describe('leadTypeLabel()', () => {
  it('converts INDUSTRIAL → Industrial', () => {
    expect(leadTypeLabel('INDUSTRIAL')).toBe('Industrial');
  });

  it('converts RETAIL → Retail', () => {
    expect(leadTypeLabel('RETAIL')).toBe('Retail');
  });

  it('converts TEAAS → TEaaS', () => {
    expect(leadTypeLabel('TEAAS')).toBe('TEaaS');
  });

  it('passes through unknown types unchanged', () => {
    expect(leadTypeLabel('OTHER')).toBe('OTHER');
  });
});

// ─── priorityLabel ─────────────────────────────────────────────────────────

describe('priorityLabel()', () => {
  it('converts HIGH → High', () => {
    expect(priorityLabel('HIGH')).toBe('High');
  });

  it('converts NORMAL → Normal', () => {
    expect(priorityLabel('NORMAL')).toBe('Normal');
  });

  it('converts LOW → Low', () => {
    expect(priorityLabel('LOW')).toBe('Low');
  });
});

// ─── totalDueToday / totalOverdue ──────────────────────────────────────────

describe('totalDueToday()', () => {
  it('sums tasks and follow-ups due today', () => {
    expect(totalDueToday(3, 2)).toBe(5);
  });

  it('returns 0 when both are 0', () => {
    expect(totalDueToday(0, 0)).toBe(0);
  });
});

describe('totalOverdue()', () => {
  it('sums overdue tasks and overdue follow-ups', () => {
    expect(totalOverdue(1, 4)).toBe(5);
  });

  it('returns 0 when both are 0', () => {
    expect(totalOverdue(0, 0)).toBe(0);
  });
});

// ─── istDayBoundsFromDate ──────────────────────────────────────────────────

describe('istDayBoundsFromDate()', () => {
  it('from is midnight IST on the given date', () => {
    const { from } = istDayBoundsFromDate('2026-12-11');
    // Midnight IST = 18:30 UTC previous day
    expect(from.toISOString()).toBe('2026-12-10T18:30:00.000Z');
  });

  it('to is exactly 24 hours after from', () => {
    const { from, to } = istDayBoundsFromDate('2026-12-11');
    expect(to.getTime() - from.getTime()).toBe(86_400_000);
  });

  it('a timestamp within the day returns true for the today check', () => {
    const { from, to } = istDayBoundsFromDate('2026-12-11');
    const midday = new Date('2026-12-11T06:00:00.000Z');
    expect(midday >= from && midday < to).toBe(true);
  });

  it('a timestamp outside the day returns false', () => {
    const { from, to } = istDayBoundsFromDate('2026-12-11');
    const tomorrow = new Date('2026-12-12T10:00:00.000Z');
    expect(tomorrow >= from && tomorrow < to).toBe(false);
  });
});

// ─── API response shape assertions ─────────────────────────────────────────

describe('TodayData shape', () => {
  it('summary accumulates correctly', () => {
    const summary = { openTasks: 3, overdueTasks: 1, tasksDueToday: 2, overdueFollowUps: 1, followUpsDueToday: 2, siteVisits: 0 };
    expect(totalDueToday(summary.tasksDueToday, summary.followUpsDueToday)).toBe(4);
    expect(totalOverdue(summary.overdueTasks, summary.overdueFollowUps)).toBe(2);
  });

  it('empty summary results in all zeros', () => {
    const summary = { openTasks: 0, overdueTasks: 0, tasksDueToday: 0, overdueFollowUps: 0, followUpsDueToday: 0, siteVisits: 0 };
    expect(totalDueToday(summary.tasksDueToday, summary.followUpsDueToday)).toBe(0);
    expect(totalOverdue(summary.overdueTasks, summary.overdueFollowUps)).toBe(0);
  });

  it('tasks from all three lead types are supported', () => {
    const types = ['INDUSTRIAL', 'RETAIL', 'TEAAS'];
    const labels = types.map(leadTypeLabel);
    expect(labels).toEqual(['Industrial', 'Retail', 'TEaaS']);
  });

  it('ALL task priority labels are human-readable', () => {
    expect(priorityLabel('HIGH')).toBe('High');
    expect(priorityLabel('NORMAL')).toBe('Normal');
    expect(priorityLabel('LOW')).toBe('Low');
  });
});
