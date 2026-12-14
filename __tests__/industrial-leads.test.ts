/**
 * M07A Industrial Leads — automated tests
 * Tests cover all utility functions in src/leads/industrial/utils.ts
 * and type constants. Plain ts-jest / node environment.
 */

import {
  STAGE_LABEL,
  stageLabel,
  stageBadgeStyle,
  isActiveStage,
  priorityBadgeStyle,
  priorityLabel,
  scoreBarColor,
  formatSaving,
  formatKgMonth,
  formatQty,
  formatDailyRange,
  formatDate,
  followUpLabel,
  isOverdue,
  validateNoteBody,
  validateStageNote,
  STAGE_FILTER_OPTIONS,
} from '../src/leads/industrial/utils';

import { LEAD_STAGES } from '../src/leads/industrial/types';
import type { LeadStage } from '../src/leads/industrial/types';

// ─── STAGE_LABEL constant ──────────────────────────────────────────────────

describe('STAGE_LABEL', () => {
  it('C01 — has entry for all 9 stages', () => {
    expect(Object.keys(STAGE_LABEL)).toHaveLength(9);
  });

  it('C02 — NEW → "New"', () => { expect(STAGE_LABEL.NEW).toBe('New'); });
  it('C03 — CONTACTED → "Contacted"', () => { expect(STAGE_LABEL.CONTACTED).toBe('Contacted'); });
  it('C04 — QUALIFIED → "Qualified"', () => { expect(STAGE_LABEL.QUALIFIED).toBe('Qualified'); });
  it('C05 — SITE_SURVEY → "Site Survey"', () => { expect(STAGE_LABEL.SITE_SURVEY).toBe('Site Survey'); });
  it('C06 — PROPOSAL_SENT → "Proposal Sent"', () => { expect(STAGE_LABEL.PROPOSAL_SENT).toBe('Proposal Sent'); });
  it('C07 — NEGOTIATION → "Negotiation"', () => { expect(STAGE_LABEL.NEGOTIATION).toBe('Negotiation'); });
  it('C08 — ON_HOLD → "On Hold"', () => { expect(STAGE_LABEL.ON_HOLD).toBe('On Hold'); });
  it('C09 — WON → "Won"', () => { expect(STAGE_LABEL.WON).toBe('Won'); });
  it('C10 — LOST → "Lost"', () => { expect(STAGE_LABEL.LOST).toBe('Lost'); });
});

describe('stageLabel()', () => {
  it('C11 — returns mapped label for known stage', () => {
    expect(stageLabel('QUALIFIED')).toBe('Qualified');
  });

  it('C12 — returns raw value for unknown stage', () => {
    expect(stageLabel('UNKNOWN_STAGE')).toBe('UNKNOWN_STAGE');
  });
});

// ─── LEAD_STAGES constant ─────────────────────────────────────────────────

describe('LEAD_STAGES', () => {
  it('C13 — contains exactly 9 stages', () => {
    expect(LEAD_STAGES).toHaveLength(9);
  });

  it('C14 — includes all standard stages', () => {
    const expected: LeadStage[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'SITE_SURVEY', 'PROPOSAL_SENT', 'NEGOTIATION', 'ON_HOLD', 'WON', 'LOST'];
    for (const s of expected) {
      expect(LEAD_STAGES).toContain(s);
    }
  });
});

// ─── stageBadgeStyle() ────────────────────────────────────────────────────

describe('stageBadgeStyle()', () => {
  it('C15 — returns object with bg, text, border keys', () => {
    const s = stageBadgeStyle('NEW');
    expect(s).toHaveProperty('bg');
    expect(s).toHaveProperty('text');
    expect(s).toHaveProperty('border');
  });

  it('C16 — WON has green-toned badge', () => {
    const s = stageBadgeStyle('WON');
    expect(s.bg).toContain('DCF'); // DCFCE7
  });

  it('C17 — LOST has red-toned badge', () => {
    const s = stageBadgeStyle('LOST');
    expect(s.bg).toContain('FEF2'); // FEF2F2
  });

  it('C18 — unknown stage returns neutral grey badge', () => {
    const s = stageBadgeStyle('WHATEVER');
    expect(s.bg).toBe('#F9FAFB');
  });
});

// ─── isActiveStage() ──────────────────────────────────────────────────────

describe('isActiveStage()', () => {
  it('C19 — NEW is active', () => { expect(isActiveStage('NEW')).toBe(true); });
  it('C20 — NEGOTIATION is active', () => { expect(isActiveStage('NEGOTIATION')).toBe(true); });
  it('C21 — WON is not active', () => { expect(isActiveStage('WON')).toBe(false); });
  it('C22 — LOST is not active', () => { expect(isActiveStage('LOST')).toBe(false); });
  it('C23 — ON_HOLD is not active', () => { expect(isActiveStage('ON_HOLD')).toBe(false); });
});

// ─── priorityBadgeStyle() ─────────────────────────────────────────────────

describe('priorityBadgeStyle()', () => {
  it('C24 — HIGH returns red-toned badge', () => {
    const s = priorityBadgeStyle('HIGH');
    expect(s.bg).toContain('FEF2');
  });

  it('C25 — MEDIUM returns amber-toned badge', () => {
    const s = priorityBadgeStyle('MEDIUM');
    expect(s.bg).toContain('FFFB');
  });

  it('C26 — LOW returns grey badge', () => {
    const s = priorityBadgeStyle('LOW');
    expect(s.bg).toBe('#F3F4F6');
  });

  it('C27 — null returns grey badge', () => {
    const s = priorityBadgeStyle(null);
    expect(s.bg).toBe('#F3F4F6');
  });
});

describe('priorityLabel()', () => {
  it('C28 — HIGH → "High"', () => { expect(priorityLabel('HIGH')).toBe('High'); });
  it('C29 — MEDIUM → "Medium"', () => { expect(priorityLabel('MEDIUM')).toBe('Medium'); });
  it('C30 — LOW → "Low"', () => { expect(priorityLabel('LOW')).toBe('Low'); });
  it('C31 — null → "—"', () => { expect(priorityLabel(null)).toBe('—'); });
  it('C32 — unknown → "—"', () => { expect(priorityLabel('UNKNOWN')).toBe('—'); });
});

// ─── scoreBarColor() ──────────────────────────────────────────────────────

describe('scoreBarColor()', () => {
  it('C33 — null returns grey', () => { expect(scoreBarColor(null)).toBe('#D1D5DB'); });
  it('C34 — 70+ returns green', () => { expect(scoreBarColor(70)).toBe('#16A34A'); });
  it('C35 — 100 returns green', () => { expect(scoreBarColor(100)).toBe('#16A34A'); });
  it('C36 — 45–69 returns amber', () => { expect(scoreBarColor(45)).toBe('#D97706'); });
  it('C37 — 69 returns amber', () => { expect(scoreBarColor(69)).toBe('#D97706'); });
  it('C38 — 0 returns red', () => { expect(scoreBarColor(0)).toBe('#DC2626'); });
  it('C39 — 44 returns red', () => { expect(scoreBarColor(44)).toBe('#DC2626'); });
});

// ─── formatSaving() ───────────────────────────────────────────────────────

describe('formatSaving()', () => {
  it('C40 — null returns "—"', () => { expect(formatSaving(null)).toBe('—'); });
  it('C41 — empty string returns "—"', () => { expect(formatSaving('')).toBe('—'); });
  it('C42 — 0 returns "—"', () => { expect(formatSaving(0)).toBe('—'); });
  it('C43 — small value under 1 lakh formatted as ₹ X,XXX/mo', () => {
    expect(formatSaving('12345')).toBe('₹ 12,345/mo');
  });
  it('C44 — value >= 1 lakh formatted as ₹ X.XX L/mo', () => {
    expect(formatSaving('123456')).toBe('₹ 1.23 L/mo');
  });
  it('C45 — numeric input works same as string', () => {
    expect(formatSaving(50000)).toBe('₹ 50,000/mo');
  });
  it('C46 — Decimal string with decimals works', () => {
    expect(formatSaving('99999.9999')).toBe('₹ 1,00,000/mo');
  });
});

// ─── formatKgMonth() ─────────────────────────────────────────────────────

describe('formatKgMonth()', () => {
  it('C47 — null returns "—"', () => { expect(formatKgMonth(null)).toBe('—'); });
  it('C48 — 500 kg → "500 kg/mo"', () => { expect(formatKgMonth('500')).toBe('500 kg/mo'); });
  it('C49 — 1000 kg → "1.0 t/mo"', () => { expect(formatKgMonth('1000')).toBe('1.0 t/mo'); });
  it('C50 — 2500 kg → "2.5 t/mo"', () => { expect(formatKgMonth('2500')).toBe('2.5 t/mo'); });
  it('C51 — 0 returns "—"', () => { expect(formatKgMonth(0)).toBe('—'); });
});

// ─── formatQty() ─────────────────────────────────────────────────────────

describe('formatQty()', () => {
  it('C52 — null returns "—"', () => { expect(formatQty(null, null)).toBe('—'); });
  it('C53 — integer with unit', () => { expect(formatQty('100', 'kg')).toBe('100 kg'); });
  it('C54 — decimal with unit', () => { expect(formatQty('100.50', 'L')).toBe('100.50 L'); });
  it('C55 — no unit omits unit', () => { expect(formatQty('200', null)).toBe('200'); });
});

// ─── formatDailyRange() ──────────────────────────────────────────────────

describe('formatDailyRange()', () => {
  it('C56 — both null returns "—"', () => { expect(formatDailyRange(null, null, null)).toBe('—'); });
  it('C57 — min == max shows single value', () => {
    expect(formatDailyRange('100', '100', 'kg')).toBe('100 kg/day');
  });
  it('C58 — different min/max shows range', () => {
    expect(formatDailyRange('50', '100', 'kg')).toBe('50 – 100 kg/day');
  });
  it('C59 — only max provided', () => {
    expect(formatDailyRange(null, '75', 'L')).toBe('75 L/day');
  });
});

// ─── followUpLabel() ─────────────────────────────────────────────────────

describe('followUpLabel()', () => {
  it('C60 — completed follow-up shows "Done" prefix', () => {
    const result = followUpLabel('2026-12-01T00:00:00.000Z', '2026-12-02T00:00:00.000Z');
    expect(result).toMatch(/^Done/);
  });

  it('C61 — past due date with no completedAt returns "Overdue"', () => {
    const past = new Date(Date.now() - 2 * 86_400_000).toISOString();
    expect(followUpLabel(past, null)).toBe('Overdue');
  });
});

describe('isOverdue()', () => {
  it('C62 — past dueAt with no completedAt is overdue', () => {
    const past = new Date(Date.now() - 86_400_000).toISOString();
    expect(isOverdue(past, null)).toBe(true);
  });

  it('C63 — future dueAt is not overdue', () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    expect(isOverdue(future, null)).toBe(false);
  });

  it('C64 — past dueAt but completedAt set is not overdue', () => {
    const past = new Date(Date.now() - 86_400_000).toISOString();
    expect(isOverdue(past, new Date().toISOString())).toBe(false);
  });
});

// ─── validateNoteBody() ───────────────────────────────────────────────────

describe('validateNoteBody()', () => {
  it('C65 — empty string → error', () => { expect(validateNoteBody('')).not.toBeNull(); });
  it('C66 — whitespace only → error', () => { expect(validateNoteBody('   ')).not.toBeNull(); });
  it('C67 — single char → error (< 2)', () => { expect(validateNoteBody('a')).not.toBeNull(); });
  it('C68 — 2 chars → valid', () => { expect(validateNoteBody('ab')).toBeNull(); });
  it('C69 — 10001 chars → error (> 10000)', () => { expect(validateNoteBody('a'.repeat(10001))).not.toBeNull(); });
  it('C70 — 10000 chars → valid', () => { expect(validateNoteBody('a'.repeat(10000))).toBeNull(); });
  it('C71 — normal note → valid', () => { expect(validateNoteBody('Visited the site today.')).toBeNull(); });
});

// ─── validateStageNote() ─────────────────────────────────────────────────

describe('validateStageNote()', () => {
  it('C72 — empty string → null (optional)', () => { expect(validateStageNote('')).toBeNull(); });
  it('C73 — whitespace → null (optional)', () => { expect(validateStageNote('   ')).toBeNull(); });
  it('C74 — 2001 chars → error', () => { expect(validateStageNote('a'.repeat(2001))).not.toBeNull(); });
  it('C75 — 2000 chars → valid', () => { expect(validateStageNote('a'.repeat(2000))).toBeNull(); });
  it('C76 — normal text → valid', () => { expect(validateStageNote('Moving to survey stage.')).toBeNull(); });
});

// ─── STAGE_FILTER_OPTIONS ────────────────────────────────────────────────

describe('STAGE_FILTER_OPTIONS', () => {
  it('C77 — has 10 entries (All + 9 stages)', () => {
    expect(STAGE_FILTER_OPTIONS).toHaveLength(10);
  });

  it('C78 — first entry is "All" with empty value', () => {
    expect(STAGE_FILTER_OPTIONS[0].value).toBe('');
    expect(STAGE_FILTER_OPTIONS[0].label).toBe('All');
  });

  it('C79 — all stage values are valid LeadStages or empty string', () => {
    const validStages = new Set<string>([...LEAD_STAGES, '']);
    for (const opt of STAGE_FILTER_OPTIONS) {
      expect(validStages.has(opt.value)).toBe(true);
    }
  });
});

// ─── formatDate() ────────────────────────────────────────────────────────

describe('formatDate()', () => {
  it('C80 — returns a string containing the year', () => {
    const result = formatDate('2026-12-12T00:00:00.000Z');
    expect(result).toContain('2026');
  });

  it('C81 — returns string with Dec abbreviation', () => {
    const result = formatDate('2026-12-12T00:00:00.000Z');
    expect(result).toContain('Dec');
  });
});
