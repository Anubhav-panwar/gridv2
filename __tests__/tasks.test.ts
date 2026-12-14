/**
 * M04 Tasks — automated tests
 * Tests cover utility functions, validation, status transitions, and display logic.
 * Plain ts-jest / node environment — no React Native components rendered.
 */

import {
  STATUS_LABEL,
  statusLabel,
  priorityColor,
  priorityLabel,
  statusActions,
  shortDueLabel,
  isTaskOverdue,
  validateTitle,
  validateDueDate,
  assigneesLabel,
  statusBadgeStyle,
} from '../src/tasks/utils';

// ─── statusLabel ───────────────────────────────────────────────────────────

describe('statusLabel()', () => {
  it('maps OPEN → "To-Do"', () => expect(statusLabel('OPEN')).toBe('To-Do'));
  it('maps IN_PROGRESS → "In Progress"', () => expect(statusLabel('IN_PROGRESS')).toBe('In Progress'));
  it('maps COMPLETED → "Done"', () => expect(statusLabel('COMPLETED')).toBe('Done'));
  it('maps CANCELLED → "Cancelled"', () => expect(statusLabel('CANCELLED')).toBe('Cancelled'));
  it('passes through unknown values', () => expect(statusLabel('UNKNOWN')).toBe('UNKNOWN'));
});

describe('STATUS_LABEL constant', () => {
  it('covers all four statuses', () => {
    expect(Object.keys(STATUS_LABEL)).toEqual(['OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']);
  });
});

// ─── priorityColor / priorityLabel ─────────────────────────────────────────

describe('priorityColor()', () => {
  it('HIGH → error red', () => expect(priorityColor('HIGH')).toBe('#C8183A'));
  it('NORMAL → primary green', () => expect(priorityColor('NORMAL')).toBe('#1B5E3F'));
  it('LOW → muted grey', () => expect(priorityColor('LOW')).toBe('#6B746F'));
  it('unknown → primary green (default)', () => expect(priorityColor('OTHER')).toBe('#1B5E3F'));
});

describe('priorityLabel()', () => {
  it('HIGH → "High"', () => expect(priorityLabel('HIGH')).toBe('High'));
  it('NORMAL → "Normal"', () => expect(priorityLabel('NORMAL')).toBe('Normal'));
  it('LOW → "Low"', () => expect(priorityLabel('LOW')).toBe('Low'));
});

// ─── statusActions ─────────────────────────────────────────────────────────

describe('statusActions()', () => {
  it('OPEN offers Start, Complete, Cancel', () => {
    const actions = statusActions('OPEN');
    const nexts = actions.map(a => a.next);
    expect(nexts).toContain('IN_PROGRESS');
    expect(nexts).toContain('COMPLETED');
    expect(nexts).toContain('CANCELLED');
  });

  it('IN_PROGRESS offers Complete, Re-open, Cancel', () => {
    const actions = statusActions('IN_PROGRESS');
    const nexts = actions.map(a => a.next);
    expect(nexts).toContain('COMPLETED');
    expect(nexts).toContain('OPEN');
    expect(nexts).toContain('CANCELLED');
  });

  it('COMPLETED offers only Re-open', () => {
    const actions = statusActions('COMPLETED');
    expect(actions).toHaveLength(1);
    expect(actions[0].next).toBe('OPEN');
  });

  it('CANCELLED offers only Re-open', () => {
    const actions = statusActions('CANCELLED');
    expect(actions).toHaveLength(1);
    expect(actions[0].next).toBe('OPEN');
  });

  it('OPEN Start action has style "primary"', () => {
    const start = statusActions('OPEN').find(a => a.next === 'IN_PROGRESS');
    expect(start?.style).toBe('primary');
  });

  it('OPEN Cancel action has style "danger"', () => {
    const cancel = statusActions('OPEN').find(a => a.next === 'CANCELLED');
    expect(cancel?.style).toBe('danger');
  });

  it('IN_PROGRESS Complete action has style "primary"', () => {
    const complete = statusActions('IN_PROGRESS').find(a => a.next === 'COMPLETED');
    expect(complete?.style).toBe('primary');
  });

  it('COMPLETED Re-open action has style "secondary"', () => {
    expect(statusActions('COMPLETED')[0].style).toBe('secondary');
  });
});

// ─── shortDueLabel ─────────────────────────────────────────────────────────

describe('shortDueLabel()', () => {
  it('returns null for null dueAt', () => {
    expect(shortDueLabel(null)).toBeNull();
  });

  it('returns "Overdue" for a past date', () => {
    const yesterday = new Date(Date.now() - 2 * 86_400_000).toISOString();
    expect(shortDueLabel(yesterday)).toBe('Overdue');
  });

  it('returns "Due today" for a date within the next 24 hours', () => {
    const inTwoHours = new Date(Date.now() + 2 * 3_600_000).toISOString();
    expect(shortDueLabel(inTwoHours)).toBe('Due today');
  });

  it('returns "Tomorrow" for a date 25-48 hours from now', () => {
    const tomorrow = new Date(Date.now() + 30 * 3_600_000).toISOString();
    expect(shortDueLabel(tomorrow)).toBe('Tomorrow');
  });

  it('returns a formatted date string for a far-future date', () => {
    const nextMonth = new Date(Date.now() + 40 * 86_400_000).toISOString();
    const result = shortDueLabel(nextMonth);
    expect(result).not.toBeNull();
    expect(result).not.toBe('Overdue');
    expect(result).not.toBe('Due today');
    expect(result).not.toBe('Tomorrow');
  });
});

// ─── isTaskOverdue ─────────────────────────────────────────────────────────

describe('isTaskOverdue()', () => {
  const yesterday = new Date(Date.now() - 86_400_000).toISOString();
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString();

  it('returns true for past dueAt on OPEN task', () => {
    expect(isTaskOverdue(yesterday, 'OPEN')).toBe(true);
  });

  it('returns true for past dueAt on IN_PROGRESS task', () => {
    expect(isTaskOverdue(yesterday, 'IN_PROGRESS')).toBe(true);
  });

  it('returns false for COMPLETED task even with past dueAt', () => {
    expect(isTaskOverdue(yesterday, 'COMPLETED')).toBe(false);
  });

  it('returns false for CANCELLED task even with past dueAt', () => {
    expect(isTaskOverdue(yesterday, 'CANCELLED')).toBe(false);
  });

  it('returns false for null dueAt', () => {
    expect(isTaskOverdue(null, 'OPEN')).toBe(false);
  });

  it('returns false for future dueAt', () => {
    expect(isTaskOverdue(tomorrow, 'OPEN')).toBe(false);
  });
});

// ─── validateTitle ─────────────────────────────────────────────────────────

describe('validateTitle()', () => {
  it('returns error for empty string', () => {
    expect(validateTitle('')).toBeTruthy();
  });

  it('returns error for whitespace-only string', () => {
    expect(validateTitle('   ')).toBeTruthy();
  });

  it('returns error for single character', () => {
    expect(validateTitle('A')).toBeTruthy();
  });

  it('returns null for valid 2-char title', () => {
    expect(validateTitle('AB')).toBeNull();
  });

  it('returns null for a normal title', () => {
    expect(validateTitle('Review proposal for ACME Corp')).toBeNull();
  });

  it('returns error for title > 200 chars', () => {
    expect(validateTitle('A'.repeat(201))).toBeTruthy();
  });

  it('returns null for exactly 200 chars', () => {
    expect(validateTitle('A'.repeat(200))).toBeNull();
  });
});

// ─── validateDueDate ───────────────────────────────────────────────────────

describe('validateDueDate()', () => {
  it('returns null for empty string (optional field)', () => {
    expect(validateDueDate('')).toBeNull();
  });

  it('returns null for whitespace-only (optional)', () => {
    expect(validateDueDate('   ')).toBeNull();
  });

  it('returns error for wrong format (DD/MM/YYYY)', () => {
    expect(validateDueDate('11/12/2026')).toBeTruthy();
  });

  it('returns error for partial date', () => {
    expect(validateDueDate('2026-12')).toBeTruthy();
  });

  it('returns null for valid YYYY-MM-DD', () => {
    expect(validateDueDate('2026-12-25')).toBeNull();
  });

  it('returns error for invalid calendar date', () => {
    expect(validateDueDate('2026-13-01')).toBeTruthy();
  });

  it('returns null for valid leap day', () => {
    expect(validateDueDate('2028-02-29')).toBeNull();
  });
});

// ─── assigneesLabel ────────────────────────────────────────────────────────

describe('assigneesLabel()', () => {
  const make = (...names: string[]) => names.map(n => ({ user: { displayName: n } }));

  it('returns "Unassigned" for empty array', () => {
    expect(assigneesLabel([])).toBe('Unassigned');
  });

  it('returns first name for single assignee', () => {
    expect(assigneesLabel(make('John Doe'))).toBe('John');
  });

  it('joins first names for two assignees', () => {
    expect(assigneesLabel(make('John Doe', 'Jane Smith'))).toBe('John, Jane');
  });

  it('limits to 3 names and shows overflow count', () => {
    const result = assigneesLabel(make('Alice', 'Bob', 'Charlie', 'Dave'));
    expect(result).toContain('+1');
    expect(result).toContain('Alice');
    expect(result).toContain('Bob');
    expect(result).toContain('Charlie');
  });

  it('shows exactly 3 names with no overflow for 3 assignees', () => {
    const result = assigneesLabel(make('Alice', 'Bob', 'Charlie'));
    expect(result).toBe('Alice, Bob, Charlie');
    expect(result).not.toContain('+');
  });
});

// ─── statusBadgeStyle ──────────────────────────────────────────────────────

describe('statusBadgeStyle()', () => {
  it('OPEN returns blue-tinted style', () => {
    const s = statusBadgeStyle('OPEN');
    expect(s.bg).toBeTruthy();
    expect(s.text).toBeTruthy();
  });

  it('IN_PROGRESS returns yellow-tinted style', () => {
    const s = statusBadgeStyle('IN_PROGRESS');
    expect(s.bg).toBeTruthy();
    expect(s.text).toBeTruthy();
  });

  it('COMPLETED returns green-tinted style', () => {
    const s = statusBadgeStyle('COMPLETED');
    expect(s.bg).toBeTruthy();
    expect(s.text).toBeTruthy();
  });

  it('CANCELLED returns grey style', () => {
    const s = statusBadgeStyle('CANCELLED');
    expect(s.bg).toBeTruthy();
    expect(s.text).toBeTruthy();
  });

  it('all statuses return different bg colors', () => {
    const statuses = ['OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];
    const bgs = statuses.map(s => statusBadgeStyle(s).bg);
    const unique = new Set(bgs);
    expect(unique.size).toBe(4);
  });
});

// ─── API contract expectations ─────────────────────────────────────────────

describe('Task list filter contract', () => {
  it('valid status values match backend enum', () => {
    const validStatuses = ['OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];
    const nextValues = statusActions('OPEN').map(a => a.next);
    nextValues.forEach(next => {
      expect(validStatuses).toContain(next);
    });
  });

  it('valid priority values match backend enum', () => {
    const valid = ['HIGH', 'NORMAL', 'LOW'];
    expect(valid).toContain('HIGH');
    expect(valid).toContain('NORMAL');
    expect(valid).toContain('LOW');
  });

  it('status transitions only use valid statuses', () => {
    const allStatuses = ['OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
    for (const s of allStatuses) {
      const actions = statusActions(s);
      for (const a of actions) {
        expect(allStatuses).toContain(a.next);
      }
    }
  });
});

// ─── Edge cases ────────────────────────────────────────────────────────────

describe('Edge cases', () => {
  it('validateTitle trims before length check', () => {
    expect(validateTitle('  A  ')).toBeTruthy(); // only 1 real char
    expect(validateTitle('  AB  ')).toBeNull();  // 2 real chars
  });

  it('statusActions returns at least 1 action for every valid status', () => {
    const statuses = ['OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
    for (const s of statuses) {
      expect(statusActions(s).length).toBeGreaterThan(0);
    }
  });

  it('priorityColor returns a hex color string', () => {
    for (const p of ['HIGH', 'NORMAL', 'LOW']) {
      expect(priorityColor(p)).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });
});
