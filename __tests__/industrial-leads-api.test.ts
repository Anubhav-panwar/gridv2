/**
 * M07A Industrial Leads — API interaction and screen logic tests
 * Tests cover: URL param construction, mutation payload shapes, response wrappers,
 * stale-request guard, pagination guard, stage picker logic, and additional
 * formatting edge cases. Plain ts-jest / node environment (no RN renderer).
 */

import {
  formatSaving,
  formatKgMonth,
  followUpLabel,
  isOverdue,
  validateNoteBody,
  validateStageNote,
  stageLabel,
  STAGE_FILTER_OPTIONS,
} from '../src/leads/industrial/utils';

import { LEAD_STAGES } from '../src/leads/industrial/types';
import type { LeadStage, IndustrialLeadListResponse, IndustrialLeadDetail } from '../src/leads/industrial/types';

// ─── Helpers that mirror component inline logic ───────────────────────────
// (extracted purely for testability — identical logic to the screens)

/** Mirrors loadPage URL building in list screen. */
function buildListUrl(page: number, pageSize: number, search: string, stage: LeadStage | ''): string {
  const params = new URLSearchParams({ page: String(page), limit: String(pageSize) });
  if (search.trim()) params.set('search', search.trim());
  if (stage) params.set('stage', stage);
  return `/leads/industrial?${params.toString()}`;
}

/** Mirrors StageChangeModal body construction. */
function buildStageChangeBody(stage: LeadStage, note: string): Record<string, string> {
  return { stage, ...(note.trim() ? { note: note.trim() } : {}) };
}

/** Mirrors AddNoteModal body construction. */
function buildAddNoteBody(body: string): Record<string, string> {
  return { body: body.trim() };
}

/** Mirrors the hasMore guard in loadMore(). */
function hasMorePages(itemsLength: number, total: number): boolean {
  return itemsLength < total;
}

/** Mirrors the stale-request guard pattern (monotonic reqId counter). */
function makeReqGuard() {
  let current = 0;
  return {
    next(): number { return ++current; },
    isLatest(id: number): boolean { return id === current; },
    cancel(): void { ++current; }, // simulate a newer request being issued
  };
}

/** Mirrors saving/year formatting in detail screen. */
function formatSavingYear(decimalStr: string | null): string {
  return formatSaving(decimalStr).replace('/mo', '/yr');
}

// ─── E01–E09: List URL parameter construction ─────────────────────────────

describe('buildListUrl()', () => {
  it('E01 — page 1 with no filters', () => {
    const url = buildListUrl(1, 20, '', '');
    expect(url).toBe('/leads/industrial?page=1&limit=20');
  });

  it('E02 — page 2 appends correct page number', () => {
    const url = buildListUrl(2, 20, '', '');
    expect(url).toContain('page=2');
  });

  it('E03 — search query is included', () => {
    const url = buildListUrl(1, 20, 'ABC Corp', '');
    expect(url).toContain('search=ABC+Corp');
  });

  it('E04 — stage filter is included', () => {
    const url = buildListUrl(1, 20, '', 'CONTACTED');
    expect(url).toContain('stage=CONTACTED');
  });

  it('E05 — search and stage filter combined', () => {
    const url = buildListUrl(1, 20, 'ABC', 'QUALIFIED');
    expect(url).toContain('search=ABC');
    expect(url).toContain('stage=QUALIFIED');
  });

  it('E06 — whitespace-only search is NOT included', () => {
    const url = buildListUrl(1, 20, '   ', '');
    expect(url).not.toContain('search');
  });

  it('E07 — empty stage string is NOT included', () => {
    const url = buildListUrl(1, 20, '', '');
    expect(url).not.toContain('stage');
  });

  it('E08 — search is trimmed before sending', () => {
    const url = buildListUrl(1, 20, '  Acme  ', '');
    expect(url).toContain('search=Acme');
    expect(url).not.toContain('%20Acme');
  });

  it('E09 — limit uses PAGE_SIZE value', () => {
    const url = buildListUrl(1, 20, '', '');
    expect(url).toContain('limit=20');
  });
});

// ─── E10–E17: Stage change DTO payload ───────────────────────────────────

describe('buildStageChangeBody()', () => {
  it('E10 — stage-only payload omits note key', () => {
    const body = buildStageChangeBody('CONTACTED', '');
    expect(body).toEqual({ stage: 'CONTACTED' });
    expect(body).not.toHaveProperty('note');
  });

  it('E11 — whitespace note is omitted', () => {
    const body = buildStageChangeBody('QUALIFIED', '   ');
    expect(body).not.toHaveProperty('note');
  });

  it('E12 — non-empty note is included trimmed', () => {
    const body = buildStageChangeBody('PROPOSAL_SENT', '  Moving to proposal  ');
    expect(body).toEqual({ stage: 'PROPOSAL_SENT', note: 'Moving to proposal' });
  });

  it('E13 — stage value is passed verbatim (not lowercased)', () => {
    const body = buildStageChangeBody('NEGOTIATION', '');
    expect(body.stage).toBe('NEGOTIATION');
  });

  it('E14 — WON stage is accepted', () => {
    const body = buildStageChangeBody('WON', 'Closed the deal');
    expect(body.stage).toBe('WON');
    expect(body.note).toBe('Closed the deal');
  });

  it('E15 — LOST stage with note', () => {
    const body = buildStageChangeBody('LOST', 'Customer went with competitor');
    expect(body.stage).toBe('LOST');
    expect(body.note).toContain('competitor');
  });
});

// ─── E16–E18: Add note DTO payload ───────────────────────────────────────

describe('buildAddNoteBody()', () => {
  it('E16 — body is trimmed', () => {
    const payload = buildAddNoteBody('  Site visit complete  ');
    expect(payload).toEqual({ body: 'Site visit complete' });
  });

  it('E17 — does not include visibility field (defaults to TEAM on server)', () => {
    const payload = buildAddNoteBody('Some note');
    expect(payload).not.toHaveProperty('visibility');
  });

  it('E18 — JSON-serialisable structure', () => {
    const payload = buildAddNoteBody('Note text');
    expect(() => JSON.stringify(payload)).not.toThrow();
    const parsed = JSON.parse(JSON.stringify(payload)) as Record<string, string>;
    expect(parsed.body).toBe('Note text');
  });
});

// ─── E19–E24: savingPerYear formatting ───────────────────────────────────

describe('formatSavingYear()', () => {
  it('E19 — null returns "—"', () => {
    expect(formatSavingYear(null)).toBe('—');
  });

  it('E20 — zero returns "—"', () => {
    expect(formatSavingYear('0')).toBe('—');
  });

  it('E21 — sub-lakh value uses /yr suffix', () => {
    // ₹ 50,000/mo → after replace → ₹ 50,000/yr
    const result = formatSavingYear('50000');
    expect(result).toContain('/yr');
    expect(result).not.toContain('/mo');
  });

  it('E22 — lakh value uses L/yr suffix', () => {
    // ₹ 2.50 L/mo → after replace → ₹ 2.50 L/yr
    const result = formatSavingYear('250000');
    expect(result).toContain('L/yr');
    expect(result).not.toContain('/mo');
  });

  it('E23 — large yearly saving (12× monthly lakh)', () => {
    // If monthly is ₹ 1 L → yearly is ₹ 12 L → formatSaving gives ₹ 12.00 L/mo → /yr
    const result = formatSavingYear('1200000');
    expect(result).toBe('₹ 12.00 L/yr');
  });

  it('E24 — NaN string returns "—"', () => {
    expect(formatSavingYear('not-a-number')).toBe('—');
  });
});

// ─── E25–E32: followUpLabel additional edge cases ────────────────────────

describe('followUpLabel() — edge cases', () => {
  it('E25 — 30 hours in future returns "Due tomorrow"', () => {
    const future = new Date(Date.now() + 30 * 60 * 60 * 1000).toISOString();
    expect(followUpLabel(future, null)).toBe('Due tomorrow');
  });

  it('E26 — 1 hour in future returns "Due today"', () => {
    const future = new Date(Date.now() + 1 * 60 * 60 * 1000).toISOString();
    expect(followUpLabel(future, null)).toBe('Due today');
  });

  it('E27 — 3 days in future returns a formatted date string', () => {
    const future = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const result = followUpLabel(future, null);
    // Should NOT be "Overdue", "Due today" or "Due tomorrow"
    expect(result).not.toBe('Overdue');
    expect(result).not.toBe('Due today');
    expect(result).not.toBe('Due tomorrow');
    expect(typeof result).toBe('string');
    expect(result.length).toBeGreaterThan(0);
  });

  it('E28 — completedAt in future still shows "Done" (server-side completedAt is authoritative)', () => {
    const past = new Date(Date.now() - 86_400_000).toISOString();
    const future = new Date(Date.now() + 86_400_000).toISOString();
    expect(followUpLabel(past, future)).toMatch(/^Done/);
  });

  it('E29 — 10 minutes ago is overdue', () => {
    const recent = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    expect(followUpLabel(recent, null)).toBe('Overdue');
  });
});

// ─── E33–E38: Stale-request guard ────────────────────────────────────────

describe('stale-request guard (reqId pattern)', () => {
  it('E33 — first request is latest', () => {
    const guard = makeReqGuard();
    const id = guard.next();
    expect(guard.isLatest(id)).toBe(true);
  });

  it('E34 — second request supersedes first', () => {
    const guard = makeReqGuard();
    const id1 = guard.next();
    guard.next(); // second request
    expect(guard.isLatest(id1)).toBe(false);
  });

  it('E35 — latest request wins', () => {
    const guard = makeReqGuard();
    guard.next();
    const id2 = guard.next();
    expect(guard.isLatest(id2)).toBe(true);
  });

  it('E36 — cancel invalidates the current request', () => {
    const guard = makeReqGuard();
    const id = guard.next();
    guard.cancel();
    expect(guard.isLatest(id)).toBe(false);
  });

  it('E37 — counter is monotonically increasing', () => {
    const guard = makeReqGuard();
    const ids = [guard.next(), guard.next(), guard.next()];
    for (let i = 1; i < ids.length; i++) {
      expect(ids[i]).toBeGreaterThan(ids[i - 1]!);
    }
  });
});

// ─── E39–E43: Pagination guard ───────────────────────────────────────────

describe('hasMorePages()', () => {
  it('E39 — 0 of 0 has no more', () => {
    expect(hasMorePages(0, 0)).toBe(false);
  });

  it('E40 — 20 of 21 has more', () => {
    expect(hasMorePages(20, 21)).toBe(true);
  });

  it('E41 — 20 of 20 has no more', () => {
    expect(hasMorePages(20, 20)).toBe(false);
  });

  it('E42 — 0 of 5 has more', () => {
    expect(hasMorePages(0, 5)).toBe(true);
  });

  it('E43 — 100 of 99 (over-fetch) has no more', () => {
    expect(hasMorePages(100, 99)).toBe(false);
  });
});

// ─── E44–E50: Stage picker excludes current stage ────────────────────────

describe('Stage picker — LEAD_STAGES.filter(s => s !== currentStage)', () => {
  it('E44 — 8 stages offered when current is NEW', () => {
    const opts = LEAD_STAGES.filter(s => s !== 'NEW');
    expect(opts).toHaveLength(8);
  });

  it('E45 — current stage not present in options', () => {
    const current: LeadStage = 'QUALIFIED';
    const opts = LEAD_STAGES.filter(s => s !== current);
    expect(opts).not.toContain(current);
  });

  it('E46 — all other 8 stages are present', () => {
    const current: LeadStage = 'WON';
    const opts = LEAD_STAGES.filter(s => s !== current);
    for (const s of LEAD_STAGES) {
      if (s !== current) expect(opts).toContain(s);
    }
  });

  it('E47 — stage labels are distinct for all options', () => {
    const labels = LEAD_STAGES.map(s => stageLabel(s));
    const unique = new Set(labels);
    expect(unique.size).toBe(LEAD_STAGES.length);
  });
});

// ─── E51–E56: Response wrapper types ─────────────────────────────────────

describe('IndustrialLeadListResponse shape', () => {
  it('E51 — response wrapper has required keys', () => {
    const mockResponse: IndustrialLeadListResponse = {
      data: [],
      total: 0,
      page: 1,
      limit: 20,
    };
    expect(mockResponse).toHaveProperty('data');
    expect(mockResponse).toHaveProperty('total');
    expect(mockResponse).toHaveProperty('page');
    expect(mockResponse).toHaveProperty('limit');
  });

  it('E52 — data is an array', () => {
    const mockResponse: IndustrialLeadListResponse = { data: [], total: 0, page: 1, limit: 20 };
    expect(Array.isArray(mockResponse.data)).toBe(true);
  });

  it('E53 — empty data with total 0 means no results', () => {
    const resp: IndustrialLeadListResponse = { data: [], total: 0, page: 1, limit: 20 };
    expect(hasMorePages(resp.data.length, resp.total)).toBe(false);
  });

  it('E54 — first page with total > limit implies more pages exist', () => {
    const resp: IndustrialLeadListResponse = {
      data: new Array(20).fill(null) as null[],
      total: 45,
      page: 1,
      limit: 20,
    };
    expect(hasMorePages(resp.data.length, resp.total)).toBe(true);
  });
});

// ─── E55–E60: validateNoteBody — API boundary enforcement ────────────────

describe('validateNoteBody() — API boundary (body MinLength(1) MaxLength(10000))', () => {
  it('E55 — empty body after trim rejected (backend MinLength(1))', () => {
    expect(validateNoteBody('   ')).not.toBeNull();
  });

  it('E56 — single char body rejected (mobile enforces ≥2 chars)', () => {
    // Mobile is stricter than backend (MinLength(1)), which is correct UX
    expect(validateNoteBody('a')).not.toBeNull();
  });

  it('E57 — exactly MaxLength(10000) accepted', () => {
    expect(validateNoteBody('a'.repeat(10000))).toBeNull();
  });

  it('E58 — over MaxLength(10000) rejected', () => {
    expect(validateNoteBody('a'.repeat(10001))).not.toBeNull();
  });
});

// ─── E59–E64: validateStageNote — API boundary enforcement ───────────────

describe('validateStageNote() — API boundary (note optional MaxLength(2000))', () => {
  it('E59 — empty string valid (optional field)', () => {
    expect(validateStageNote('')).toBeNull();
  });

  it('E60 — exactly MaxLength(2000) accepted', () => {
    expect(validateStageNote('a'.repeat(2000))).toBeNull();
  });

  it('E61 — over MaxLength(2000) rejected', () => {
    expect(validateStageNote('a'.repeat(2001))).not.toBeNull();
  });
});

// ─── E62–E65: STAGE_FILTER_OPTIONS covers all backend enum values ─────────

describe('STAGE_FILTER_OPTIONS covers all LeadStage enum values', () => {
  it('E62 — every LeadStage appears in filter options', () => {
    const optionValues = STAGE_FILTER_OPTIONS.map(o => o.value).filter(v => v !== '');
    for (const stage of LEAD_STAGES) {
      expect(optionValues).toContain(stage);
    }
  });

  it('E63 — no duplicate values in filter options', () => {
    const values = STAGE_FILTER_OPTIONS.map(o => o.value);
    const unique = new Set(values);
    expect(unique.size).toBe(values.length);
  });

  it('E64 — stage values match backend LeadStage enum spelling (UPPER_SNAKE_CASE)', () => {
    const stageValues = STAGE_FILTER_OPTIONS.map(o => o.value).filter(v => v !== '');
    for (const v of stageValues) {
      expect(v).toMatch(/^[A-Z_]+$/);
    }
  });

  it('E65 — "All" option has empty string value (omits stage param from request)', () => {
    const allOpt = STAGE_FILTER_OPTIONS.find(o => o.label === 'All');
    expect(allOpt?.value).toBe('');
  });
});
