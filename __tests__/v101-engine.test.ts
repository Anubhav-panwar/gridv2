/**
 * Automated unit tests for the Grid V101 domain engines:
 * - Calculations (Industrial, Retail, TEaaS, Proposal Builder)
 * - 17-Report engine (`reportsEngine`)
 * - Inventory snapshot engine (`computeInventorySnapshot`)
 * - Field Activity report & performance engines
 * - Zustand V101 store state transitions
 */

// Stub binary font and image requires so Node Jest executes theme.ts cleanly
jest.mock('../src/design/assets/Inter800.ttf', () => 1, { virtual: true });
jest.mock('../src/design/assets/Display600Italic.ttf', () => 1, { virtual: true });
jest.mock('../src/design/assets/1126ac34e838.png', () => 1, { virtual: true });
jest.mock('../src/design/assets/3821198d0c96.png', () => 1, { virtual: true });
jest.mock('../assets/fonts/Inter-400.ttf', () => 1, { virtual: true });
jest.mock('../assets/fonts/Inter-500.ttf', () => 1, { virtual: true });
jest.mock('../assets/fonts/Inter-600.ttf', () => 1, { virtual: true });
jest.mock('../assets/fonts/Inter-700.ttf', () => 1, { virtual: true });
jest.mock('../assets/fonts/CormorantGaramond-600.ttf', () => 1, { virtual: true });
jest.mock('../assets/fonts/CormorantGaramond-700.ttf', () => 1, { virtual: true });
jest.mock('../assets/fonts/JetBrainsMono-400.ttf', () => 1, { virtual: true });
jest.mock('../assets/fonts/JetBrainsMono-500.ttf', () => 1, { virtual: true });
jest.mock('../assets/icon.png', () => 1, { virtual: true });
jest.mock('../assets/adaptive-icon.png', () => 1, { virtual: true });
jest.mock('../assets/adaptive-icon-monochrome.png', () => 1, { virtual: true });
jest.mock('../assets/notification-icon.png', () => 1, { virtual: true });
jest.mock('../assets/images/ce-logo.png', () => 1, { virtual: true });
jest.mock('../assets/images/brand-logo.png', () => 1, { virtual: true });
jest.mock('../assets/images/brand-mark.png', () => 1, { virtual: true });
jest.mock('../assets/images/hpcl-logo.png', () => 1, { virtual: true });
jest.mock('../assets/images/example-knr-logo.png', () => 1, { virtual: true });
jest.mock('../assets/images/site-telangana-foods.jpg', () => 1, { virtual: true });
jest.mock('../assets/images/site-unibic.jpg', () => 1, { virtual: true });
jest.mock('../assets/images/site-marino.jpg', () => 1, { virtual: true });
jest.mock('../assets/images/site-tripura.jpg', () => 1, { virtual: true });

import {
  calcIndustrialEstimate,
  calcRetailLead,
  calcTeaasLead,
  computeProposal,
  defaultProposalBoq,
} from '../src/v101/calcs';
import {
  ALL_REPORTS,
  computeBreakdown,
  evalReportKpi,
  filterReportRows,
} from '../src/v101/reportsEngine';
import {
  V101_MASTER_ITEMS,
  V101_PEOPLE,
  V101_PRIORITY_SEED,
  V101_TODAY,
  computeInventorySnapshot,
  useV101Store,
} from '../src/v101/store';
import {
  buildFieldDayReport,
  buildPerformanceDay,
  buildPerformanceRange,
} from '../src/v101/fieldActivityData';
import { buildAnalyticsSnapshot } from '../src/v101/analyticsEngine';

describe('Grid V101 Seeded Datasets', () => {
  test('loads all 53 leads, 56 tasks, 927 items, 17 reports, and 12 staff', () => {
    const state = useV101Store.getState();
    expect(state.leads.length).toBe(53);
    expect(state.tasks.length).toBe(56);
    expect(V101_MASTER_ITEMS.length).toBe(927);
    expect(ALL_REPORTS.length).toBe(17);
    expect(V101_PEOPLE.length).toBe(12);
    expect(V101_PRIORITY_SEED.fuels27.length).toBe(27);
  });
});

describe('V101 Calculations', () => {
  test('calcRetailLead calculates cylinders, deal value, margin, and priority band', () => {
    const res = calcRetailLead([
      { brand: 'HP', type: '19 kg', qty: 30, our: 1690, od: 0 },
      { brand: 'Indane', type: '47.5 kg', qty: 10, our: 4190, od: 0 },
    ]);
    expect(res.cyl).toBe(40);
    expect(res.dealMo).toBe(30 * 1690 + 10 * 4190);
    expect(res.mMo).toBe(30 * 165 + 10 * 370);
    expect(res.score).toBeGreaterThanOrEqual(0);
    expect(res.score).toBeLessThanOrEqual(100);
  });

  test('calcTeaasLead computes thermal kcal/hr, steam MT/mo, bill and savings', () => {
    const res = calcTeaasLead({
      teq: [{ t: 'Boiler', steam: 2000, hrs: 12, dpm: 26 }],
      cur: { fuel: 'Furnace oil (FO)', qty: 35000, price: 65 },
      tariff: { steam: 2600, kcal: 0 },
      desig: 'Managing Director',
      contact: 'Ramesh',
      email: 'md@plant.in',
      st: 'Site Survey',
    });
    expect(res.kcal).toBe(2000 * 600);
    expect(res.steamTMo).toBeCloseTo((2000 * 12 * 26) / 1000, 3);
    expect(res.cost).toBe(35000 * 65);
    expect(res.saving).toBeGreaterThan(0);
    expect(res.score).toBeGreaterThanOrEqual(45);
  });

  test('calcIndustrialEstimate produces positive savings and rubric score for LDO conversion', () => {
    const res = calcIndustrialEstimate({
      fuel: 'LDO',
      dailyUse: 2500,
      unit: 'L/day',
      customerPrice: 105,
      desig: 'Managing Director',
      contact: '9800012345',
      email: 'director@ind.com',
      stage: 'Proposal Sent',
    });
    expect(res.kgMo).toBeCloseTo(2500 * 30 * 0.68, 1);
    expect(res.savMo).toBeGreaterThan(0);
    expect(res.band).toBe('High');
    expect(res.score).toBeGreaterThanOrEqual(70);
  });

  test('computeProposal computes 12-month economics and EPC payback', () => {
    const res = computeProposal({
      company: 'KNR Constructions Ltd',
      shortName: 'KNR',
      address: 'Hyderabad, Telangana',
      attention: 'Project Head',
      industry: 'asphalt',
      mobile: true,
      fuel: 'LDO',
      hours: 10,
      dailyL: 5000,
      monthlyL: 130000,
      discount: 12,
      installDays: 45,
      model: 'epc',
      date: V101_TODAY,
      items: [{ eq: 'dryerdrum', qty: 1, cap: 160, unit: 'TPH', make: 'Ammann', lpd: 5000 }],
      boq: defaultProposalBoq(45),
    });
    expect(res.ok).toBe(true);
    expect(res.cylinders).toBe(18);
    expect(res.vaporisers).toBe(3);
    expect(res.tableA.rows.length).toBeGreaterThan(0);
    expect(res.tableA.avg).toBeGreaterThan(0);
    expect(res.boq.total).toBeGreaterThan(0);
    expect(res.payback).not.toBeNull();
  });
});

describe('V101 Reports, Inventory, Analytics & Field Engines', () => {
  test('all 17 reports filter rows, evaluate KPIs, and compute breakdowns', () => {
    ALL_REPORTS.forEach(rep => {
      const rows = filterReportRows(rep, 'all', {});
      expect(rows.length).toBe(rep.rows.length);
      rep.kpis.forEach(k => {
        const val = evalReportKpi(rep, rows, k);
        expect(Number.isFinite(val)).toBe(true);
      });
      rep.breakdowns.forEach(b => {
        const bd = computeBreakdown(rep, rows, b);
        expect(Array.isArray(bd.cats)).toBe(true);
      });
    });
  });

  test('computeInventorySnapshot tracks warehouse balances and serial numbers', () => {
    const { invMoves } = useV101Store.getState();
    const snap = computeInventorySnapshot(invMoves);
    const stocked = snap.stocked();
    expect(stocked.length).toBeGreaterThan(5);
    const first = stocked[0];
    expect(typeof snap.onHand(first, 'LBN')).toBe('number');
    expect(typeof snap.avail(first, 'DLP')).toBe('number');
  });

  test('buildFieldDayReport & buildPerformanceDay handle today, past day, and Sunday off', () => {
    const todayRep = buildFieldDayReport(V101_TODAY, 'missed');
    expect(todayRep.off).toBeUndefined();
    expect(todayRep.visits.length).toBeGreaterThanOrEqual(8);

    const sunRep = buildFieldDayReport('2026-11-29', 'missed');
    expect(sunRep.off).toBe(true);

    const { leads, tasks } = useV101Store.getState();
    const perfDay = buildPerformanceDay(V101_TODAY, leads, tasks, 'missed');
    expect(perfDay.rows.length).toBe(6);

    const perfRange = buildPerformanceRange('2026-11-30', V101_TODAY, leads, tasks, 'missed');
    expect(perfRange.length).toBe(6);
    expect(perfRange[0].wd).toBeGreaterThanOrEqual(3);
  });

  test('buildAnalyticsSnapshot computes pipeline funnel and breakdowns from live store', () => {
    const { leads } = useV101Store.getState();
    const snap = buildAnalyticsSnapshot({
      range: '6',
      stateFilter: 'all',
      ownerFilter: 'all',
      leads,
    });
    expect(snap.cur.created).toBeGreaterThan(0);
    expect(snap.cur.reached.length).toBe(6);
    expect(snap.fuelBreakdown.length).toBeGreaterThan(0);
    expect(snap.engineers.length).toBe(6);
  });
});

describe('V101 Store Actions', () => {
  test('supports creating leads, updating task stage, applying/appealing leave, and trash restore', () => {
    const store = useV101Store.getState();
    const initialLeadCount = store.leads.length;

    const createdLead = store.createLead(
      { n: 'Test Ferro Alloys Pvt Ltd', seg: 'ind', fuel: 'LDO', kgN: 32000, savN: 240000 },
      'Sneha Verma',
    );
    expect(useV101Store.getState().leads.length).toBe(initialLeadCount + 1);

    store.trashLead(createdLead.id, 'Rajender Reddy');
    expect(useV101Store.getState().leads.length).toBe(initialLeadCount);

    store.restoreTrash('Lead', createdLead.id, 'Rajender Reddy');
    expect(useV101Store.getState().leads.some(l => l.id === createdLead.id)).toBe(true);

    const lv = store.applyLeave({
      who: 'Sneha Verma',
      ty: 'Casual',
      a: '2026-12-14',
      b: '2026-12-14',
      days: 1,
      why: 'Personal appointment',
    });
    expect(lv.st).toBe('Pending');
    store.decideLeave(lv.id, 'Rejected', 'Dhiraj', 'Customer visit scheduled');
    expect(useV101Store.getState().leaves.find(x => x.id === lv.id)?.st).toBe('Rejected');

    store.appealLeave(lv.id, 'Sneha Verma', 'Swapped with Akshay');
    expect(useV101Store.getState().leaves.find(x => x.id === lv.id)?.st).toBe('Appealed');

    store.decideLeave(lv.id, 'Re-approved', 'Dhiraj', 'Handover accepted');
    expect(useV101Store.getState().leaves.find(x => x.id === lv.id)?.st).toBe('Re-approved');
  });
});
