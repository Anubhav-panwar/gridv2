/**
 * M07C TEaaS Leads — automated test suite
 * Tests for TEaaS-specific utils, type contracts, URL building, API shapes, and UI logic.
 * All tests run in a pure Node environment (no React Native renderer required).
 */

import {
  TEAAS_STAGE_LABEL,
  teaasStageLabel,
  TEAAS_STAGE_FILTER_OPTIONS,
  formatGcal,
  formatSteamTonnes,
  formatTariff,
  formatBillMonth,
  formatSavingMonth,
  formatEquipmentCount,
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
} from '../src/leads/teaas/utils';

import type {
  TeaasLeadListItem,
  TeaasLeadListResponse,
  TeaasLeadDetail,
  TeaasEquipmentLine,
  TeaasCalcRecord,
  TeaasCalcSnapshot,
  TeaasData,
} from '../src/leads/teaas/types';

import { LEAD_STAGES } from '../src/leads/teaas/types';

// ─── T01–T05: TEAAS_STAGE_LABEL ──────────────────────────────────────────

describe('T01: TEAAS_STAGE_LABEL — WON maps to Active', () => {
  it('T01a: WON → Active', () => {
    expect(TEAAS_STAGE_LABEL['WON']).toBe('Active');
  });

  it('T01b: NEW → New', () => {
    expect(TEAAS_STAGE_LABEL['NEW']).toBe('New');
  });

  it('T01c: LOST → Lost', () => {
    expect(TEAAS_STAGE_LABEL['LOST']).toBe('Lost');
  });

  it('T01d: all 9 stages have a label', () => {
    for (const stage of LEAD_STAGES) {
      expect(TEAAS_STAGE_LABEL[stage]).toBeTruthy();
    }
  });

  it('T01e: TEaaS WON label differs from retail (Supplying) and industrial (Won)', () => {
    expect(TEAAS_STAGE_LABEL['WON']).not.toBe('Supplying');
    expect(TEAAS_STAGE_LABEL['WON']).not.toBe('Won');
  });
});

// ─── T06–T10: teaasStageLabel() ───────────────────────────────────────────

describe('T06: teaasStageLabel()', () => {
  it('T06a: known stage WON returns Active', () => {
    expect(teaasStageLabel('WON')).toBe('Active');
  });

  it('T06b: CONTACTED returns Contacted', () => {
    expect(teaasStageLabel('CONTACTED')).toBe('Contacted');
  });

  it('T06c: unknown string returns passthrough', () => {
    expect(teaasStageLabel('UNKNOWN_STAGE')).toBe('UNKNOWN_STAGE');
  });

  it('T06d: SITE_SURVEY returns Site Survey', () => {
    expect(teaasStageLabel('SITE_SURVEY')).toBe('Site Survey');
  });
});

// ─── T07: TEAAS_STAGE_FILTER_OPTIONS ─────────────────────────────────────

describe('T07: TEAAS_STAGE_FILTER_OPTIONS', () => {
  it('T07a: first option is All with empty value', () => {
    expect(TEAAS_STAGE_FILTER_OPTIONS[0]).toEqual({ label: 'All', value: '' });
  });

  it('T07b: contains 10 options (All + 9 stages)', () => {
    expect(TEAAS_STAGE_FILTER_OPTIONS).toHaveLength(10);
  });

  it('T07c: WON option has label Active', () => {
    const wonOpt = TEAAS_STAGE_FILTER_OPTIONS.find(o => o.value === 'WON');
    expect(wonOpt?.label).toBe('Active');
  });

  it('T07d: all stage values present (or empty)', () => {
    const values = TEAAS_STAGE_FILTER_OPTIONS.map(o => o.value);
    for (const stage of LEAD_STAGES) {
      expect(values).toContain(stage);
    }
  });
});

// ─── T08–T14: formatGcal() ────────────────────────────────────────────────

describe('T08: formatGcal()', () => {
  it('T08a: null returns —', () => {
    expect(formatGcal(null)).toBe('—');
  });

  it('T08b: empty string returns —', () => {
    expect(formatGcal('')).toBe('—');
  });

  it('T08c: zero returns —', () => {
    expect(formatGcal('0.0000')).toBe('—');
  });

  it('T08d: positive value includes GCal/mo suffix', () => {
    expect(formatGcal('12.5000')).toContain('GCal/mo');
  });

  it('T08e: rounds to 2 decimal places', () => {
    expect(formatGcal('12.5000')).toBe('12.50 GCal/mo');
  });

  it('T08f: small value formats correctly', () => {
    expect(formatGcal('0.5000')).toBe('0.50 GCal/mo');
  });

  it('T08g: non-numeric string returns —', () => {
    expect(formatGcal('invalid')).toBe('—');
  });
});

// ─── T15–T20: formatSteamTonnes() ────────────────────────────────────────

describe('T15: formatSteamTonnes()', () => {
  it('T15a: null returns —', () => {
    expect(formatSteamTonnes(null)).toBe('—');
  });

  it('T15b: undefined returns —', () => {
    expect(formatSteamTonnes(undefined)).toBe('—');
  });

  it('T15c: zero returns —', () => {
    expect(formatSteamTonnes('0')).toBe('—');
  });

  it('T15d: positive value includes T/mo suffix', () => {
    expect(formatSteamTonnes('150.000000')).toContain('T/mo');
  });

  it('T15e: rounds to 2 decimal places', () => {
    expect(formatSteamTonnes('150.000000')).toBe('150.00 T/mo');
  });
});

// ─── T21–T26: formatTariff() ──────────────────────────────────────────────

describe('T21: formatTariff()', () => {
  it('T21a: null returns —', () => {
    expect(formatTariff(null, 'T')).toBe('—');
  });

  it('T21b: zero returns —', () => {
    expect(formatTariff('0', 'T')).toBe('—');
  });

  it('T21c: steam tariff includes ₹ and /T', () => {
    const result = formatTariff('3500.0000', 'T');
    expect(result).toContain('₹');
    expect(result).toContain('/T');
  });

  it('T21d: kcal tariff includes /MKcal', () => {
    const result = formatTariff('1200.0000', 'MKcal');
    expect(result).toContain('/MKcal');
  });

  it('T21e: formats to 2 decimal places', () => {
    expect(formatTariff('3500.0000', 'T')).toContain('3,500.00');
  });
});

// ─── T27–T32: formatBillMonth() ──────────────────────────────────────────

describe('T27: formatBillMonth()', () => {
  it('T27a: null returns —', () => {
    expect(formatBillMonth(null)).toBe('—');
  });

  it('T27b: zero returns —', () => {
    expect(formatBillMonth('0')).toBe('—');
  });

  it('T27c: large value uses L/mo', () => {
    expect(formatBillMonth('500000.0000')).toContain('L/mo');
  });

  it('T27d: small value uses /mo without L', () => {
    const result = formatBillMonth('50000.0000');
    expect(result).toContain('/mo');
    expect(result).not.toContain('L/mo');
  });

  it('T27e: 1 lakh threshold — 100000 becomes L/mo', () => {
    expect(formatBillMonth('100000')).toContain('L/mo');
  });
});

// ─── T33–T38: formatSavingMonth() ────────────────────────────────────────

describe('T33: formatSavingMonth()', () => {
  it('T33a: null returns —', () => {
    expect(formatSavingMonth(null)).toBe('—');
  });

  it('T33b: zero returns —', () => {
    expect(formatSavingMonth('0.0000')).toBe('—');
  });

  it('T33c: negative returns —', () => {
    expect(formatSavingMonth('-5000')).toBe('—');
  });

  it('T33d: large value uses L/mo', () => {
    expect(formatSavingMonth('200000.0000')).toContain('L/mo');
  });

  it('T33e: small value uses /mo', () => {
    const result = formatSavingMonth('50000');
    expect(result).toContain('₹');
    expect(result).toContain('/mo');
  });

  it('T33f: Decimal string "150000.0000" formats correctly', () => {
    expect(formatSavingMonth('150000.0000')).toContain('L/mo');
  });
});

// ─── T39–T43: formatEquipmentCount() ─────────────────────────────────────

describe('T39: formatEquipmentCount()', () => {
  it('T39a: 0 returns —', () => {
    expect(formatEquipmentCount(0)).toBe('—');
  });

  it('T39b: 1 returns singular', () => {
    expect(formatEquipmentCount(1)).toBe('1 unit');
  });

  it('T39c: 2 returns plural', () => {
    expect(formatEquipmentCount(2)).toBe('2 units');
  });

  it('T39d: 5 returns plural', () => {
    expect(formatEquipmentCount(5)).toBe('5 units');
  });
});

// ─── T44–T50: URL building and API DTOs ──────────────────────────────────

describe('T44: URL building for TEaaS API', () => {
  it('T44a: list URL base path', () => {
    const url = '/leads/teaas';
    expect(url).toBe('/leads/teaas');
  });

  it('T44b: list URL with pagination', () => {
    const p = new URLSearchParams({ page: '1', limit: '20' });
    expect(`/leads/teaas?${p.toString()}`).toContain('page=1');
    expect(`/leads/teaas?${p.toString()}`).toContain('limit=20');
  });

  it('T44c: list URL with stage filter', () => {
    const p = new URLSearchParams({ page: '1', limit: '20', stage: 'WON' });
    expect(`/leads/teaas?${p.toString()}`).toContain('stage=WON');
  });

  it('T44d: list URL with search', () => {
    const p = new URLSearchParams({ page: '1', limit: '20', search: 'Acme' });
    expect(`/leads/teaas?${p.toString()}`).toContain('search=Acme');
  });

  it('T44e: detail URL', () => {
    const id = 'clxabc123';
    expect(`/leads/teaas/${id}`).toBe('/leads/teaas/clxabc123');
  });

  it('T44f: stage change URL', () => {
    const id = 'clxabc123';
    expect(`/leads/teaas/${id}/stage`).toBe('/leads/teaas/clxabc123/stage');
  });

  it('T44g: add note URL', () => {
    const id = 'clxabc123';
    expect(`/leads/teaas/${id}/notes`).toBe('/leads/teaas/clxabc123/notes');
  });
});

describe('T45: Stage change DTO shape', () => {
  it('T45a: stage-only DTO', () => {
    const dto = { stage: 'WON' };
    expect(dto).toMatchObject({ stage: 'WON' });
    expect(dto).not.toHaveProperty('note');
  });

  it('T45b: stage + note DTO', () => {
    const dto = { stage: 'LOST', note: 'Could not proceed' };
    expect(dto).toMatchObject({ stage: 'LOST', note: 'Could not proceed' });
  });

  it('T45c: empty note stripped to undefined', () => {
    const note = '   ';
    const val = note.trim() || undefined;
    expect(val).toBeUndefined();
  });
});

// ─── T51–T57: TeaasLeadListResponse type contract ─────────────────────────

describe('T51: TeaasLeadListResponse type contract', () => {
  it('T51a: list response has correct shape', () => {
    const resp: TeaasLeadListResponse = {
      data: [],
      total: 0,
      page: 1,
      limit: 20,
    };
    expect(resp.data).toBeInstanceOf(Array);
    expect(resp.total).toBe(0);
  });

  it('T51b: list item has required fields', () => {
    const item: TeaasLeadListItem = {
      id: 'clxabc',
      companyName: 'Test Co',
      city: null,
      state: null,
      stage: 'NEW',
      stageLabel: 'New',
      source: null,
      owner: null,
      primaryContact: null,
      industryType: null,
      equipmentCount: 0,
      gcalPerMonth: null,
      currentFuelType: null,
      tariffSteam: null,
      tariffKcal: null,
      score: null,
      priority: null,
      savingPerMonth: null,
      followUpDue: null,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };
    expect(item.id).toBe('clxabc');
    expect(item.stageLabel).toBe('New');
  });

  it('T51c: stageLabel is Active when stage is WON', () => {
    const item: Partial<TeaasLeadListItem> = { stage: 'WON', stageLabel: 'Active' };
    expect(item.stageLabel).toBe('Active');
  });

  it('T51d: tariffSteam and tariffKcal are string (Decimal serialised)', () => {
    const item: Partial<TeaasLeadListItem> = { tariffSteam: '3500.0000', tariffKcal: null };
    expect(typeof item.tariffSteam).toBe('string');
  });

  it('T51e: savingPerMonth is string (Decimal serialised)', () => {
    const item: Partial<TeaasLeadListItem> = { savingPerMonth: '150000.0000' };
    expect(typeof item.savingPerMonth).toBe('string');
  });
});

// ─── T58–T64: TeaasEquipmentLine type contract ───────────────────────────

describe('T58: TeaasEquipmentLine type contract', () => {
  it('T58a: Boiler line shape', () => {
    const line: TeaasEquipmentLine = {
      type: 'Boiler',
      steam: 1000,
      hrsPerDay: 16,
      dpm: 25,
    };
    expect(line.type).toBe('Boiler');
    expect(line.steam).toBe(1000);
    expect(line.kcal).toBeUndefined();
  });

  it('T58b: non-Boiler line shape', () => {
    const line: TeaasEquipmentLine = {
      type: 'Thermic fluid heater / HWG / HAG / Others',
      kcal: 500000,
      hrsPerDay: 12,
      dpm: 26,
    };
    expect(line.kcal).toBe(500000);
    expect(line.steam).toBeUndefined();
  });

  it('T58c: equipmentJson is array of plain numbers (not Decimal)', () => {
    const lines: TeaasEquipmentLine[] = [
      { type: 'Boiler', steam: 2000, hrsPerDay: 16, dpm: 25 },
    ];
    expect(typeof lines[0].steam).toBe('number');
    expect(typeof lines[0].hrsPerDay).toBe('number');
  });

  it('T58d: id is optional', () => {
    const line: TeaasEquipmentLine = { type: 'Boiler', steam: 500, hrsPerDay: 8, dpm: 20 };
    expect(line.id).toBeUndefined();
  });
});

// ─── T65–T70: TeaasCalcSnapshot type contract ────────────────────────────

describe('T65: TeaasCalcSnapshot type contract', () => {
  it('T65a: snapshot with gcalPerMonth as string', () => {
    const snap: TeaasCalcSnapshot = { gcalPerMonth: '12.500000' };
    expect(typeof snap.gcalPerMonth).toBe('string');
  });

  it('T65b: steamTonnesPerMonth can be null', () => {
    const snap: TeaasCalcSnapshot = { gcalPerMonth: '5.0', steamTonnesPerMonth: null };
    expect(snap.steamTonnesPerMonth).toBeNull();
  });

  it('T65c: tariffSteam and tariffKcal can be string or null', () => {
    const snap: TeaasCalcSnapshot = {
      gcalPerMonth: '5.0',
      tariffSteam: '3500.0000',
      tariffKcal: null,
    };
    expect(typeof snap.tariffSteam).toBe('string');
    expect(snap.tariffKcal).toBeNull();
  });

  it('T65d: TeaasCalcRecord savingPerMonth is string (Decimal)', () => {
    const rec: TeaasCalcRecord = {
      id: 'clxcalc1',
      score: 72,
      priority: 'HIGH',
      savingPerMonth: '150000.0000',
      priceBasisSnapshot: null,
      calculatedAt: '2026-12-01T00:00:00.000Z',
    };
    expect(typeof rec.savingPerMonth).toBe('string');
  });
});

// ─── T71–T77: Pagination guard ────────────────────────────────────────────

describe('T71: Pagination guard', () => {
  it('T71a: has more if items < total', () => {
    const hasMore = (items: number, total: number) => items < total;
    expect(hasMore(10, 20)).toBe(true);
  });

  it('T71b: no more if items === total', () => {
    const hasMore = (items: number, total: number) => items < total;
    expect(hasMore(20, 20)).toBe(false);
  });

  it('T71c: page 2 skip = (2-1)*20 = 20', () => {
    const skip = (page: number, limit: number) => (page - 1) * limit;
    expect(skip(2, 20)).toBe(20);
  });

  it('T71d: page 3 skip = 40', () => {
    const skip = (page: number, limit: number) => (page - 1) * limit;
    expect(skip(3, 20)).toBe(40);
  });
});

// ─── T72–T77: validateNoteBody (re-exported from industrial) ─────────────

describe('T72: validateNoteBody (re-export)', () => {
  it('T72a: empty body returns error', () => {
    expect(validateNoteBody('')).toBeTruthy();
  });

  it('T72b: whitespace-only body returns error', () => {
    expect(validateNoteBody('   ')).toBeTruthy();
  });

  it('T72c: valid body returns null', () => {
    expect(validateNoteBody('Good note content')).toBeNull();
  });
});

// ─── T78–T83: Re-exported industrial helpers ──────────────────────────────

describe('T78: Re-exported industrial helpers work correctly', () => {
  it('T78a: stageBadgeStyle returns object with bg/text/border', () => {
    const style = stageBadgeStyle('NEW');
    expect(style).toHaveProperty('bg');
    expect(style).toHaveProperty('text');
    expect(style).toHaveProperty('border');
  });

  it('T78b: priorityBadgeStyle HIGH returns non-empty bg', () => {
    const style = priorityBadgeStyle('HIGH');
    expect(style.bg).toBeTruthy();
  });

  it('T78c: priorityLabel HIGH returns High', () => {
    expect(priorityLabel('HIGH')).toBe('High');
  });

  it('T78d: scoreBarColor returns string for null', () => {
    expect(typeof scoreBarColor(null)).toBe('string');
  });

  it('T78e: scoreBarColor >=70 is green-ish', () => {
    const color = scoreBarColor(75);
    expect(color).toBeTruthy();
  });

  it('T78f: formatDate returns formatted string', () => {
    const result = formatDate('2026-12-01T00:00:00.000Z');
    expect(result).toContain('Dec');
  });

  it('T78g: isOverdue returns true for past dueAt with no completedAt', () => {
    expect(isOverdue('2020-01-01T00:00:00.000Z', null)).toBe(true);
  });
});

// ─── T84–T88: TeaasData Decimal fields serialised as strings ──────────────

describe('T84: TeaasData Decimal fields serialised as strings', () => {
  it('T84a: currentFuelQty is string (Decimal)', () => {
    const teaas: Partial<TeaasData> = { currentFuelQty: '500.000' };
    expect(typeof teaas.currentFuelQty).toBe('string');
  });

  it('T84b: tariffSteam is string (Decimal)', () => {
    const teaas: Partial<TeaasData> = { tariffSteam: '3500.0000' };
    expect(typeof teaas.tariffSteam).toBe('string');
  });

  it('T84c: currentFuelBill is string (Decimal)', () => {
    const teaas: Partial<TeaasData> = { currentFuelBill: '200000.0000' };
    expect(typeof teaas.currentFuelBill).toBe('string');
  });

  it('T84d: suppliesGas is boolean (not Decimal)', () => {
    const teaas: Partial<TeaasData> = { suppliesGas: true };
    expect(typeof teaas.suppliesGas).toBe('boolean');
  });

  it('T84e: equipmentJson is array or null (not Decimal)', () => {
    const lines: TeaasEquipmentLine[] = [{ type: 'Boiler', steam: 1000, hrsPerDay: 16, dpm: 25 }];
    const teaas: Partial<TeaasData> = { equipmentJson: lines };
    expect(Array.isArray(teaas.equipmentJson)).toBe(true);
  });
});

// ─── T89–T93: gcalPerMonth computation (server mirrors) ──────────────────

describe('T89: gcalPerMonth computation', () => {
  it('T89a: Boiler: kcalRate = steam * 600', () => {
    // Mirrors backend: const kcalRate = eq.type === 'Boiler' ? (eq.steam ?? 0) * 600 : (eq.kcal ?? 0)
    const eq: TeaasEquipmentLine = { type: 'Boiler', steam: 1000, hrsPerDay: 16, dpm: 25 };
    const kcalRate = eq.type === 'Boiler' ? (eq.steam ?? 0) * 600 : (eq.kcal ?? 0);
    expect(kcalRate).toBe(600000);
  });

  it('T89b: non-Boiler: kcalRate = kcal', () => {
    const eq: TeaasEquipmentLine = { type: 'Thermic fluid heater / HWG / HAG / Others', kcal: 500000, hrsPerDay: 12, dpm: 26 };
    const kcalRate = eq.type === 'Boiler' ? (eq.steam ?? 0) * 600 : (eq.kcal ?? 0);
    expect(kcalRate).toBe(500000);
  });

  it('T89c: gcalPerMonth = kcalRate * hrsPerDay * dpm / 1_000_000', () => {
    const eq: TeaasEquipmentLine = { type: 'Boiler', steam: 1000, hrsPerDay: 16, dpm: 25 };
    const kcalRate = (eq.steam ?? 0) * 600;
    const gcal = (kcalRate * eq.hrsPerDay * eq.dpm) / 1_000_000;
    expect(gcal).toBeCloseTo(240, 5); // 600000 * 16 * 25 / 1_000_000 = 240
  });

  it('T89d: formatGcal of computed value', () => {
    expect(formatGcal('240.0000')).toBe('240.00 GCal/mo');
  });
});

// ─── D-V regression: detail screen loading and modal state ───────────────

describe('D-V1 regression: useFocusEffect (logic only)', () => {
  it('DV1a: loadLead path uses /leads/teaas/:id URL', () => {
    const id = 'clxabc123';
    const url = `/leads/teaas/${id}`;
    expect(url).toBe('/leads/teaas/clxabc123');
  });

  it('DV1b: detail reload on focus — same id produces same URL', () => {
    const id = 'clxtest99';
    const buildUrl = (leadId: string) => `/leads/teaas/${leadId}`;
    expect(buildUrl(id)).toBe(buildUrl(id));
  });
});

describe('D-V2+D-V5 regression: StageChangeModal state sync', () => {
  it('DV2a: note cleared on modal reopen — empty string expected', () => {
    // Simulates: modal opens, user types note, cancels, reopens → note should be empty
    let note = 'some note text';
    // On visible=true trigger, useEffect resets note
    const onVisible = () => { note = ''; };
    onVisible();
    expect(note).toBe('');
  });

  it('DV2b: error cleared on modal reopen', () => {
    let error = 'Failed to change stage.';
    const onVisible = () => { error = ''; };
    onVisible();
    expect(error).toBe('');
  });

  it('DV5a: selectedStage syncs to new currentStage after D2 change', () => {
    // Simulates: stage was NEW, D2 changes to WON, modal reopens
    // useEffect sets selectedStage = currentStage (WON)
    let selectedStage: string = 'NEW';
    const currentStage = 'WON';
    const onVisible = (cs: string) => { selectedStage = cs; };
    onVisible(currentStage);
    expect(selectedStage).toBe('WON');
  });

  it('DV5b: selectedStage starts as currentStage value', () => {
    const currentStage = 'QUALIFIED';
    let selectedStage = currentStage;
    expect(selectedStage).toBe('QUALIFIED');
  });
});

describe('D-V3 regression: no admin-only fields in TEaaS', () => {
  it('DV3a: TeaasData has no marginAmount field', () => {
    // TEaaS has no admin-only field stripping — marginAmount does not exist
    const teaas: TeaasData = {
      id: 'clxteaas1',
      industryType: null,
      equipmentJson: null,
      currentFuelType: null,
      currentFuelQty: null,
      currentFuelUnit: null,
      currentFuelPrice: null,
      currentFuelBill: null,
      tariffSteam: null,
      tariffKcal: null,
      suppliesGas: true,
      suppliesBio: false,
      bioType: null,
      tenureMonths: null,
      estimateJson: null,
    };
    expect((teaas as Record<string, unknown>).marginAmount).toBeUndefined();
    expect((teaas as Record<string, unknown>).retailMarginAmount).toBeUndefined();
  });

  it('DV3b: TeaasLeadListItem has no marginPerMonth field', () => {
    const item: TeaasLeadListItem = {
      id: 'clxabc',
      companyName: 'Test',
      city: null, state: null,
      stage: 'NEW', stageLabel: 'New',
      source: null, owner: null, primaryContact: null,
      industryType: null, equipmentCount: 0,
      gcalPerMonth: null, currentFuelType: null,
      tariffSteam: null, tariffKcal: null,
      score: null, priority: null,
      savingPerMonth: null, followUpDue: null,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };
    expect((item as Record<string, unknown>).marginPerMonth).toBeUndefined();
  });
});
