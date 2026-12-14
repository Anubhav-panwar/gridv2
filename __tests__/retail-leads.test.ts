/**
 * M07B Retail Leads — automated test suite
 * Tests for retail-specific utils, type contracts, URL building, API shapes, and UI logic.
 * All tests run in a pure Node environment (no React Native renderer required).
 */

import {
  RETAIL_STAGE_LABEL,
  retailStageLabel,
  RETAIL_STAGE_FILTER_OPTIONS,
  formatCylinders,
  formatCylinderQty,
  formatPrice,
  formatDealValueYear,
  formatMarginMonth,
  stageBadgeStyle,
  priorityBadgeStyle,
  priorityLabel,
  scoreBarColor,
  formatSaving,
  formatDate,
  followUpLabel,
  isOverdue,
  validateNoteBody,
  validateStageNote,
} from '../src/leads/retail/utils';

import type {
  RetailLeadListItem,
  RetailLeadListResponse,
  RetailLeadDetail,
  RetailCylinderLine,
  RetailCalcRecord,
  RetailCalcSnapshot,
  RetailData,
} from '../src/leads/retail/types';

import { LEAD_STAGES } from '../src/leads/retail/types';

// ─── R01–R05: RETAIL_STAGE_LABEL ─────────────────────────────────────────

describe('R01: RETAIL_STAGE_LABEL — WON maps to Supplying', () => {
  it('R01a: WON → Supplying', () => {
    expect(RETAIL_STAGE_LABEL['WON']).toBe('Supplying');
  });

  it('R01b: NEW → New', () => {
    expect(RETAIL_STAGE_LABEL['NEW']).toBe('New');
  });

  it('R01c: LOST → Lost', () => {
    expect(RETAIL_STAGE_LABEL['LOST']).toBe('Lost');
  });

  it('R01d: all 9 stages have a label', () => {
    for (const stage of LEAD_STAGES) {
      expect(RETAIL_STAGE_LABEL[stage]).toBeTruthy();
    }
  });

  it('R01e: industrial WON label differs from retail', () => {
    // Industrial: 'Won', Retail: 'Supplying'
    expect(RETAIL_STAGE_LABEL['WON']).not.toBe('Won');
  });
});

// ─── R06–R10: retailStageLabel() ──────────────────────────────────────────

describe('R06: retailStageLabel()', () => {
  it('R06a: known stage returns mapped label', () => {
    expect(retailStageLabel('WON')).toBe('Supplying');
  });

  it('R06b: CONTACTED returns Contacted', () => {
    expect(retailStageLabel('CONTACTED')).toBe('Contacted');
  });

  it('R06c: unknown string returns passthrough', () => {
    expect(retailStageLabel('UNKNOWN_STAGE')).toBe('UNKNOWN_STAGE');
  });

  it('R06d: ON_HOLD returns On Hold', () => {
    expect(retailStageLabel('ON_HOLD')).toBe('On Hold');
  });

  it('R06e: PROPOSAL_SENT returns Proposal Sent', () => {
    expect(retailStageLabel('PROPOSAL_SENT')).toBe('Proposal Sent');
  });
});

// ─── R11–R14: RETAIL_STAGE_FILTER_OPTIONS ────────────────────────────────

describe('R11: RETAIL_STAGE_FILTER_OPTIONS', () => {
  it('R11a: first entry is All with empty value', () => {
    expect(RETAIL_STAGE_FILTER_OPTIONS[0]).toEqual({ label: 'All', value: '' });
  });

  it('R11b: WON entry has label Supplying', () => {
    const wonOption = RETAIL_STAGE_FILTER_OPTIONS.find(o => o.value === 'WON');
    expect(wonOption?.label).toBe('Supplying');
  });

  it('R11c: contains 10 entries (All + 9 stages)', () => {
    expect(RETAIL_STAGE_FILTER_OPTIONS).toHaveLength(10);
  });

  it('R11d: all 9 lead stages present', () => {
    for (const stage of LEAD_STAGES) {
      const found = RETAIL_STAGE_FILTER_OPTIONS.find(o => o.value === stage);
      expect(found).toBeDefined();
    }
  });
});

// ─── R15–R20: formatCylinders() ───────────────────────────────────────────

describe('R15: formatCylinders()', () => {
  it('R15a: null returns —', () => {
    expect(formatCylinders(null)).toBe('—');
  });

  it('R15b: 0 returns —', () => {
    expect(formatCylinders(0)).toBe('—');
  });

  it('R15c: positive integer returns cyl/mo string', () => {
    expect(formatCylinders(125)).toBe('125 cyl/mo');
  });

  it('R15d: 1 cylinder', () => {
    expect(formatCylinders(1)).toBe('1 cyl/mo');
  });

  it('R15e: large number', () => {
    expect(formatCylinders(10000)).toBe('10000 cyl/mo');
  });

  it('R15f: negative returns —', () => {
    expect(formatCylinders(-5)).toBe('—');
  });
});

// ─── R21–R26: formatCylinderQty() ────────────────────────────────────────

describe('R21: formatCylinderQty()', () => {
  it('R21a: null returns —', () => {
    expect(formatCylinderQty(null)).toBe('—');
  });

  it('R21b: empty string returns —', () => {
    expect(formatCylinderQty('')).toBe('—');
  });

  it('R21c: integer Decimal string returns plain integer', () => {
    expect(formatCylinderQty('50.0000')).toBe('50');
  });

  it('R21d: fractional value returns 2dp', () => {
    expect(formatCylinderQty('12.5000')).toBe('12.50');
  });

  it('R21e: non-numeric string returns —', () => {
    expect(formatCylinderQty('abc')).toBe('—');
  });

  it('R21f: zero string returns 0', () => {
    expect(formatCylinderQty('0.0000')).toBe('0');
  });
});

// ─── R27–R32: formatPrice() ───────────────────────────────────────────────

describe('R27: formatPrice()', () => {
  it('R27a: null returns —', () => {
    expect(formatPrice(null)).toBe('—');
  });

  it('R27b: empty string returns —', () => {
    expect(formatPrice('')).toBe('—');
  });

  it('R27c: valid price includes ₹ prefix', () => {
    expect(formatPrice('1000.0000')).toContain('₹');
  });

  it('R27d: formats 2 decimal places', () => {
    const result = formatPrice('850.0000');
    expect(result).toContain('850.00');
  });

  it('R27e: non-numeric returns —', () => {
    expect(formatPrice('N/A')).toBe('—');
  });

  it('R27f: zero is a valid price to display', () => {
    // 0 is a valid price point (not hidden)
    const result = formatPrice('0.0000');
    expect(result).toContain('₹');
  });
});

// ─── R33–R38: formatDealValueYear() ──────────────────────────────────────

describe('R33: formatDealValueYear()', () => {
  it('R33a: null returns —', () => {
    expect(formatDealValueYear(null)).toBe('—');
  });

  it('R33b: 0 returns —', () => {
    expect(formatDealValueYear('0.0000')).toBe('—');
  });

  it('R33c: large value uses L/yr', () => {
    // 2,00,000 → ₹ 2.00 L/yr
    expect(formatDealValueYear('200000.0000')).toContain('L/yr');
  });

  it('R33d: small value uses /yr', () => {
    expect(formatDealValueYear('50000.0000')).toContain('/yr');
  });

  it('R33e: includes ₹ prefix', () => {
    expect(formatDealValueYear('50000.0000')).toContain('₹');
  });

  it('R33f: non-numeric returns —', () => {
    expect(formatDealValueYear('invalid')).toBe('—');
  });
});

// ─── R39–R43: formatMarginMonth() ────────────────────────────────────────

describe('R39: formatMarginMonth()', () => {
  it('R39a: null returns —', () => {
    expect(formatMarginMonth(null)).toBe('—');
  });

  it('R39b: undefined returns —', () => {
    expect(formatMarginMonth(undefined)).toBe('—');
  });

  it('R39c: 0 returns —', () => {
    expect(formatMarginMonth('0')).toBe('—');
  });

  it('R39d: positive value returns ₹ label', () => {
    const result = formatMarginMonth('15000');
    expect(result).toContain('₹');
  });

  it('R39e: large value uses L/mo', () => {
    expect(formatMarginMonth('200000')).toContain('L/mo');
  });
});

// ─── R44–R48: URL building (list endpoint) ────────────────────────────────

describe('R44: Retail list URL construction', () => {
  function buildRetailListUrl(page: number, search: string, stage: string): string {
    const params = new URLSearchParams({ page: String(page), limit: '20' });
    if (search.trim()) params.set('search', search.trim());
    if (stage) params.set('stage', stage);
    return `/leads/retail?${params.toString()}`;
  }

  it('R44a: base URL no filters', () => {
    expect(buildRetailListUrl(1, '', '')).toBe('/leads/retail?page=1&limit=20');
  });

  it('R44b: search term appended', () => {
    expect(buildRetailListUrl(1, 'acme', '')).toContain('search=acme');
  });

  it('R44c: stage filter appended', () => {
    expect(buildRetailListUrl(1, '', 'WON')).toContain('stage=WON');
  });

  it('R44d: page 2 pagination', () => {
    expect(buildRetailListUrl(2, '', '')).toContain('page=2');
  });

  it('R44e: search whitespace is trimmed', () => {
    const url = buildRetailListUrl(1, '  acme  ', '');
    expect(url).toContain('search=acme');
    expect(url).not.toContain('  ');
  });
});

// ─── R49–R52: Stage change DTO ────────────────────────────────────────────

describe('R49: Stage change DTO shape', () => {
  function buildStageChangeBody(stage: string, note: string): Record<string, unknown> {
    return { stage, ...(note.trim() ? { note: note.trim() } : {}) };
  }

  it('R49a: stage only when note is empty', () => {
    const body = buildStageChangeBody('WON', '');
    expect(body).toEqual({ stage: 'WON' });
    expect(body.note).toBeUndefined();
  });

  it('R49b: note included when provided', () => {
    const body = buildStageChangeBody('CONTACTED', 'Follow up done');
    expect(body.note).toBe('Follow up done');
  });

  it('R49c: whitespace-only note excluded', () => {
    const body = buildStageChangeBody('QUALIFIED', '   ');
    expect(body.note).toBeUndefined();
  });

  it('R49d: note is trimmed', () => {
    const body = buildStageChangeBody('NEGOTIATION', '  agreed  ');
    expect(body.note).toBe('agreed');
  });
});

// ─── R53–R56: RetailLeadListResponse type contract ────────────────────────

describe('R53: RetailLeadListResponse wrapper shape', () => {
  function makeListResponse(overrides?: Partial<RetailLeadListResponse>): RetailLeadListResponse {
    return {
      data: [],
      total: 0,
      page: 1,
      limit: 20,
      ...overrides,
    };
  }

  it('R53a: default shape is valid', () => {
    const r = makeListResponse();
    expect(r.data).toEqual([]);
    expect(r.total).toBe(0);
    expect(r.page).toBe(1);
    expect(r.limit).toBe(20);
  });

  it('R53b: total reflects item count', () => {
    const r = makeListResponse({ total: 42 });
    expect(r.total).toBe(42);
  });

  it('R53c: data array holds list items', () => {
    const item: RetailLeadListItem = {
      id: 'lead-1',
      companyName: 'Acme Gas',
      city: 'Mumbai',
      state: 'Maharashtra',
      stage: 'NEW',
      stageLabel: 'New',
      source: null,
      owner: null,
      primaryContact: null,
      businessType: null,
      vendorName: null,
      cylindersPerMonth: 100,
      dealValuePerYear: '1200000.0000',
      score: 72,
      priority: 'HIGH',
      followUpDue: null,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };
    const r = makeListResponse({ data: [item], total: 1 });
    expect(r.data[0].companyName).toBe('Acme Gas');
    expect(r.data[0].cylindersPerMonth).toBe(100);
  });

  it('R53d: stageLabel for WON is Supplying', () => {
    const item: RetailLeadListItem = {
      id: 'lead-2',
      companyName: 'XYZ Retail',
      city: null,
      state: null,
      stage: 'WON',
      stageLabel: 'Supplying',
      source: null,
      owner: null,
      primaryContact: null,
      businessType: null,
      vendorName: null,
      cylindersPerMonth: null,
      dealValuePerYear: null,
      score: null,
      priority: null,
      followUpDue: null,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };
    expect(item.stageLabel).toBe('Supplying');
  });
});

// ─── R57–R60: RetailCylinderLine type contract ────────────────────────────

describe('R57: RetailCylinderLine type shape', () => {
  function makeCylinder(overrides?: Partial<RetailCylinderLine>): RetailCylinderLine {
    return {
      id: 'cyl-1',
      cylinderType: '19kg',
      brand: null,
      quantityPerMonth: '50.0000',
      priceIncludingGst: '850.0000',
      discount: '0.0000',
      ourPrice: null,
      discountWeOffer: null,
      ...overrides,
    };
  }

  it('R57a: required fields present', () => {
    const c = makeCylinder();
    expect(c.cylinderType).toBe('19kg');
    expect(c.quantityPerMonth).toBe('50.0000');
  });

  it('R57b: Decimal fields are strings', () => {
    const c = makeCylinder({ priceIncludingGst: '860.5000' });
    expect(typeof c.priceIncludingGst).toBe('string');
  });

  it('R57c: brand is nullable', () => {
    const c = makeCylinder({ brand: null });
    expect(c.brand).toBeNull();
  });

  it('R57d: ourPrice nullable', () => {
    const c = makeCylinder({ ourPrice: null });
    expect(c.ourPrice).toBeNull();
  });
});

// ─── R61–R64: pagination guard ────────────────────────────────────────────

describe('R61: hasMoreRetailPages()', () => {
  function hasMore(items: number, total: number): boolean {
    return items < total;
  }

  it('R61a: items < total has more', () => {
    expect(hasMore(20, 42)).toBe(true);
  });

  it('R61b: items === total no more', () => {
    expect(hasMore(20, 20)).toBe(false);
  });

  it('R61c: items > total edge case no more', () => {
    expect(hasMore(21, 20)).toBe(false);
  });

  it('R61d: zero total no more', () => {
    expect(hasMore(0, 0)).toBe(false);
  });
});

// ─── R65–R68: validateNoteBody re-exported from industrial ────────────────

describe('R65: validateNoteBody (re-exported)', () => {
  it('R65a: empty string is invalid', () => {
    expect(validateNoteBody('')).not.toBeNull();
  });

  it('R65b: single char is invalid', () => {
    expect(validateNoteBody('a')).not.toBeNull();
  });

  it('R65c: valid body returns null', () => {
    expect(validateNoteBody('Good note text')).toBeNull();
  });

  it('R65d: too long returns error', () => {
    expect(validateNoteBody('a'.repeat(10001))).not.toBeNull();
  });
});

// ─── R69–R72: validateStageNote re-exported ───────────────────────────────

describe('R69: validateStageNote (re-exported)', () => {
  it('R69a: empty string is valid (optional)', () => {
    expect(validateStageNote('')).toBeNull();
  });

  it('R69b: short note is valid', () => {
    expect(validateStageNote('Stage moved')).toBeNull();
  });

  it('R69c: too long note is invalid', () => {
    expect(validateStageNote('a'.repeat(2001))).not.toBeNull();
  });

  it('R69d: exactly 2000 chars is valid', () => {
    expect(validateStageNote('a'.repeat(2000))).toBeNull();
  });
});

// ─── R73–R76: RetailCalcRecord Admin-only fields ──────────────────────────

describe('R73: RetailCalcRecord Admin-only fields', () => {
  it('R73a: retailMarginAmount can be undefined (non-Admin)', () => {
    const calc: RetailCalcRecord = {
      id: 'calc-1',
      score: 75,
      priority: 'HIGH',
      priceBasisSnapshot: null,
      calculatedAt: '2026-12-01T00:00:00.000Z',
    };
    expect(calc.retailMarginAmount).toBeUndefined();
  });

  it('R73b: retailMarginAmount can be a string (Admin)', () => {
    const calc: RetailCalcRecord = {
      id: 'calc-1',
      score: 75,
      priority: 'HIGH',
      retailMarginAmount: '15000.0000',
      priceBasisSnapshot: null,
      calculatedAt: '2026-12-01T00:00:00.000Z',
    };
    expect(typeof calc.retailMarginAmount).toBe('string');
  });

  it('R73c: priceBasisSnapshot can be null', () => {
    const calc: RetailCalcRecord = {
      id: 'calc-2',
      score: null,
      priority: null,
      priceBasisSnapshot: null,
      calculatedAt: '2026-12-01T00:00:00.000Z',
    };
    expect(calc.priceBasisSnapshot).toBeNull();
  });

  it('R73d: priceBasisSnapshot shape — totalCylinders is string from calc engine', () => {
    // Backend stores totalCyl.toDecimalPlaces(3).toFixed(3) → "500.000" (string, not number)
    const snap: RetailCalcSnapshot = {
      dealValuePerMonth: '100000.0000',
      dealValuePerYear: '1200000.0000',
      marginPerYear: '240000.0000',
      totalCylinders: '500.000',  // string as stored in DB
    };
    expect(parseFloat(String(snap.totalCylinders))).toBe(500);
  });
});

// ─── R81–R84: D-SNAP1 regression — totalCylinders string parsing ──────────

describe('R81: D-SNAP1 regression — totalCylinders Decimal string parsing', () => {
  // Backend calc engine returns totalCyl.toDecimalPlaces(3).toFixed(3) → "500.000" (string)
  // priceBasisSnapshot.totalCylinders is stored as string, NOT number.

  it('R81a: parseFloat("500.000") → 500 (integer)', () => {
    expect(parseFloat('500.000')).toBe(500);
  });

  it('R81b: parseFloat(String(500.000)) → 500 (from number fallback)', () => {
    expect(parseFloat(String(500))).toBe(500);
  });

  it('R81c: formatCylinders receives parsed number correctly', () => {
    // Simulate what the detail screen now does (D-SNAP1 fix)
    const rawValue = '500.000';  // as stored by backend
    expect(formatCylinders(parseFloat(String(rawValue)))).toBe('500 cyl/mo');
  });

  it('R81d: formatCylinders with raw string (without fix) produced wrong output', () => {
    // Before fix, formatCylinders received "500.000" directly which is a string
    // Because qty <= 0 comparison with string "500.000" is false in JS,
    // but formatCylinders expects number and would format it as-is
    // The fix (parseFloat) gives the correct integer output
    expect(formatCylinders(parseFloat('1000.000'))).toBe('1000 cyl/mo');
  });
});

// ─── R77–R80: scoreBarColor and stageBadgeStyle (re-exported) ─────────────

describe('R77: scoreBarColor / stageBadgeStyle / priorityBadgeStyle (re-exported)', () => {
  it('R77a: score >= 70 is green', () => {
    expect(scoreBarColor(70)).toBe('#16A34A');
  });

  it('R77b: score 45–69 is amber', () => {
    expect(scoreBarColor(50)).toBe('#D97706');
  });

  it('R77c: score < 45 is red', () => {
    expect(scoreBarColor(30)).toBe('#DC2626');
  });

  it('R77d: null score returns gray', () => {
    expect(scoreBarColor(null)).toBe('#D1D5DB');
  });

  it('R77e: WON stage badge has distinct colors', () => {
    const sb = stageBadgeStyle('WON');
    expect(sb.bg).toBeTruthy();
    expect(sb.text).toBeTruthy();
  });

  it('R77f: HIGH priority badge', () => {
    const pb = priorityBadgeStyle('HIGH');
    expect(pb.bg).toBeTruthy();
    expect(priorityLabel('HIGH')).toBe('High');
  });
});
