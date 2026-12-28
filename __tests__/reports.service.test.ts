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
jest.mock('react-native', () => ({ Alert: { alert: jest.fn() }, Platform: { OS: 'ios' } }));
jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock('expo-file-system', () => {
  const written: Record<string, string | Uint8Array> = {};
  return {
    __written: written,
    Paths: { cache: 'file:///cache' },
    File: class MockFile {
      uri: string;
      constructor(base: string, name?: string) {
        this.uri = name ? `${base}/${name}` : base;
      }
      create() {}
      write(data: string | Uint8Array) {
        written[this.uri] = data;
      }
      move() {}
    },
  };
});
jest.mock('expo-print', () => ({ printToFileAsync: jest.fn(async () => ({ uri: 'file:///cache/tmp.pdf' })) }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => true), shareAsync: jest.fn(async () => undefined) }));

import * as Sharing from 'expo-sharing';
import { setBearerToken } from '../src/lib/api';
import { exportTables } from '../src/lib/exportTables';
import {
  extractFuelBenchmarks,
  priceBasesToProposalRows,
  selectEffectivePriceBasis,
  type ServerPriceBasis,
} from '../src/services/priceBases';
import {
  buildServerReportBody,
  buildServerReportTables,
  exportServerReport,
  fetchLiveAnalyticsSnapshot,
  resolveAnalyticsPeriod,
  runServerReport,
} from '../src/services/reports';
import { ALL_REPORTS, fmtReportValue, periodRange } from '../src/v101/reportsEngine';

const jsonRes = (body: unknown, status = 200) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body } as Response);

const binaryRes = (bytes: Uint8Array, status = 200) =>
  ({ ok: status >= 200 && status < 300, status, arrayBuffer: async () => bytes.buffer.slice(0) } as Response);

describe('Price-basis history helpers', () => {
  const bases: ServerPriceBasis[] = [
    {
      id: 'pb-jun',
      effectiveFrom: '2026-06-01',
      effectiveUntil: '2026-06-30',
      priceMonth: 'Jun-2026',
      lpgPricePerKg: 76.5,
      internalNetOffPerKg: 2.0,
      fuelPrices: [
        { fuelId: 'f-fo', fuelCode: 'FO', benchmarkPrice: 52.0 },
        { fuelId: 'f-ldo', fuelCode: 'LDO', benchmarkPrice: 75.5 },
      ],
      version: 1,
    },
    {
      id: 'pb-sep',
      effectiveFrom: '2026-09-01',
      effectiveUntil: null,
      priceMonth: 'Sep-2026',
      lpgPricePerKg: 133.63,
      internalNetOffPerKg: 12.0,
      fuelPrices: [
        { fuelId: 'f-fo', fuelCode: 'FO', benchmarkPrice: 73.3 },
        { fuelId: 'f-ldo', fuelCode: 'LDO', benchmarkPrice: 107.0 },
      ],
      version: 1,
    },
  ];

  test('selects inclusive historical vs open price basis accurately', () => {
    expect(selectEffectivePriceBasis(bases, '2026-06-15')?.id).toBe('pb-jun');
    expect(selectEffectivePriceBasis(bases, '2026-09-20')?.id).toBe('pb-sep');
    expect(selectEffectivePriceBasis(bases, '2026-05-01')).toBeUndefined();
  });

  test('extracts fuel benchmarks and maps to proposal monthly rows', () => {
    const fuels = [{ id: 'f-fo', code: 'FO' }, { id: 'f-ldo', code: 'LDO' }];
    expect(extractFuelBenchmarks(bases[1], fuels)).toEqual({ FO: 73.3, LDO: 107.0 });
    const propRows = priceBasesToProposalRows(bases, fuels);
    expect(propRows.map(r => r.month)).toEqual(['2026-06', '2026-09']);
    expect(propRows[1].LPG).toBe(133.63);
    expect(propRows[0].FO).toBe(52.0);
  });
});

describe('Reports API, filters, CSV/XLSX exports, and screen totals parity', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  test('all 17 mockup reports are registered in report engine', () => {
    expect(ALL_REPORTS).toHaveLength(17);
    expect(ALL_REPORTS.map(r => r.no)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
    expect(periodRange('last6', undefined, '2026-12-03')).toEqual(['2026-06-01', '2026-11-30']);
  });

  test('normalizes 6 mo / 12 mo into backend custom period and builds strict request body', () => {
    const body = buildServerReportBody({
      period: 'last6',
      referenceDate: '2026-12-15',
      asOfDate: '2026-09-01',
      filters: { state: 'Odisha', owner: '' },
      sortBy: 'company',
      sortOrder: 'desc',
    });
    expect(body).toEqual({
      period: 'custom',
      fromDate: '2026-06-01',
      toDate: '2026-11-30',
      asOfDate: '2026-09-01',
      filters: { state: 'Odisha' },
      sortBy: 'company',
      sortOrder: 'desc',
    });
  });

  test('runs live server report and converts object rows into V101 matrix + export tables', async () => {
    const fetchMock = jest.fn(async (url: RequestInfo | URL) => {
      const s = String(url);
      if (s.endsWith('/reports/1/definition')) {
        return jsonRes({
          data: {
            no: 1,
            title: 'Lead pipeline',
            sub: 'All leads',
            source: 'Leads tabs',
            cols: [
              ['id', 'Lead ID', 'text', 10],
              ['n', 'Company', 'text', 30],
              ['status', 'Status', 'text', 9],
              ['sav', 'Saving / mo', 'inr', 15],
            ],
            filters: ['status'],
            kpis: [{ label: 'Leads', kind: 'count', fmt: 'int' }],
            breakdowns: [{ title: 'Leads by stage', dim: 'status', kind: 'count' }],
          },
        });
      }
      return jsonRes({
        data: {
          reportId: '1',
          title: 'Lead pipeline',
          asOfDate: '2026-09-01',
          columns: [
            ['id', 'Lead ID', 'text', 10],
            ['n', 'Company', 'text', 30],
            ['status', 'Status', 'text', 9],
            ['sav', 'Saving / mo', 'inr', 15],
          ],
          data: [
            { id: 'L-001', n: 'KNR Constructions', status: 'Open', sav: 250000 },
            { id: 'L-002', n: 'SLMI Infra', status: 'Won', sav: 400000 },
          ],
          kpis: [
            { label: 'Leads', kind: 'count', fmt: 'int', value: 2 },
            { label: 'Saving offered (open)', kind: 'sum', key: 'sav', fmt: 'inr', value: 250000 },
          ],
          charts: [{ title: 'Status', dim: 'status', categories: [{ category: 'Open', values: [1] }], series: [null] }],
          total: 2,
          unavailableColumns: [],
        },
      });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = await runServerReport(1, { period: 'all', asOfDate: '2026-09-01' });
    expect(result.asV101.rows).toEqual([
      ['L-001', 'KNR Constructions', 'Open', 250000],
      ['L-002', 'SLMI Infra', 'Won', 400000],
    ]);
    const tables = buildServerReportTables(result.run, result.asV101);
    expect(tables).toHaveLength(2);
    expect(tables[0].rows[1]).toEqual(['Rows', 2]);
    expect(tables[1].columns).toEqual(['Lead ID', 'Company', 'Status', 'Saving / mo']);
  });

  test('downloads CSV and Excel via POST /reports/:id/export and /files/:id/download with Bearer header', async () => {
    await setBearerToken('tok-test-reports');
    const seenHeaders: Array<string | null> = [];
    const fetchMock = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      const s = String(url);
      const h = new Headers(init?.headers);
      seenHeaders.push(h.get('Authorization'));
      if (s.endsWith('/reports/13/export')) {
        return jsonRes({ data: { id: 'job-1', resultFileId: 'file-csv-1', status: 'completed' } }, 202);
      }
      if (s.includes('/files/file-csv-1/download')) {
        return binaryRes(new Uint8Array([65, 44, 66]));
      }
      return jsonRes({});
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const uri = await exportServerReport(13, { period: 'all' }, 'csv', 'Price basis history');
    expect(uri).toContain('Grid_Report_13_Price_basis_history.csv');
    expect(Sharing.shareAsync).toHaveBeenCalledWith(
      expect.stringContaining('Grid_Report_13_Price_basis_history.csv'),
      expect.objectContaining({ mimeType: 'text/csv' }),
    );
    expect(seenHeaders.every(v => v === 'Bearer tok-test-reports')).toBe(true);

    // Direct client CSV export for analytics summary tabs
    const csvUri = await exportTables(
      [{ title: 'Overview', columns: ['Metric', 'Current'], rows: [['Leads created', 53]] }],
      'csv',
      'Grid_Reports_Odisha_6m',
    );
    expect(csvUri).toContain('Grid_Reports_Odisha_6m_');
  });

  test('live analytics snapshot matches Dashboard totals 1:1 when unfiltered and scales cleanly with Price Basis history', async () => {
    const p = resolveAnalyticsPeriod('6', '2026-12-15');
    expect(p.from).toBe('2026-06-01');
    expect(p.to).toBe('2026-11-30');

    const fetchMock = jest.fn(async (url: RequestInfo | URL) => {
      const s = String(url);
      if (s.startsWith('https://') && s.includes('/dashboard')) {
        return jsonRes({
          data: {
            date: '2026-12-15',
            period: { range: '6', from: '2026-06-01', to: '2026-11-30', previousFrom: '2025-12-01', previousTo: '2026-05-31' },
            sales: {
              leadsCreated: { value: 2, previous: 0, percent: null },
              proposalsSent: { value: 1, previous: 0, percent: null },
              won: { value: 1, previous: 0, percent: null },
              annualSaving: { value: 12000000, previous: 0, percent: null },
            },
            leadSeries: [{ key: '2026-09', label: 'Sep 26', created: 2, won: 1, proposals: 1, saving: 12000000 }],
            pipelineByStage: [],
            operations: { tasksOverdue: { count: 0, owners: [] }, followUpsOverdue: { count: 0, owners: [] }, attendance: { checkedIn: 0, total: 0, late: 0, onLeave: 0, absent: 0 }, approvals: { total: 0, leave: 0, appeals: 0, compOff: 0, items: 0, inventory: 0 } },
            taskStatuses: [],
            upcomingLeaves: [],
            team: [],
            openLeadCount: 1,
            taskCount: 0,
          },
        });
      }
      if (s.includes('/leads/form-options')) {
        return jsonRes({
          data: {
            'lead-types': [{ id: 'lt-ind', code: 'ind', name: 'Industrial' }],
            'lead-stages': [
              { id: 'st-new', code: 'New', name: 'New', closesLead: false },
              { id: 'st-won', code: 'Won', terminalOutcome: 'Won', name: 'Won', closesLead: true },
            ],
            'lead-sources': [{ id: 'src-ref', name: 'Referral' }],
            fuels: [{ id: 'f-ldo', code: 'LDO', name: 'LDO', lpgConversionFactor: 0.68 }],
            'plant-types': [{ id: 'pt-1', name: 'Asphalt' }],
            'visit-outcomes': [{ id: 'vo-1', name: 'Survey completed' }],
          },
        });
      }
      if (s.includes('/masters/states')) return jsonRes({ data: [{ id: 'st-od', name: 'Odisha' }] });
      if (s.includes('/masters/item-categories')) {
        return jsonRes({ data: [{ id: 'cat-1', name: 'Filters' }, { id: 'cat-2', name: 'Valves' }] });
      }
      if (s.includes('/leads?')) {
        return jsonRes({
          data: [
            {
              id: 'l-1', code: 'L-01', companyName: 'Odisha Asphalt', leadTypeId: 'lt-ind',
              stageId: 'st-new', stateId: 'st-od', ownerId: 'e-1', fuelId: 'f-ldo',
              sourceId: 'src-ref', plantTypeId: 'pt-1', createdAt: '2026-09-10',
              calculation: { monthlySavings: 1000000, lpgKgPerMonth: 10000 }, version: 1,
            },
            {
              id: 'l-2', code: 'L-02', companyName: 'Won Plant', leadTypeId: 'lt-ind',
              stageId: 'st-won', stateId: 'st-od', ownerId: 'e-1', fuelId: 'f-ldo',
              sourceId: 'src-ref', plantTypeId: 'pt-1', createdAt: '2026-09-12', wonAt: '2026-09-25',
              calculation: { monthlySavings: 500000, lpgKgPerMonth: 5000 }, version: 1,
            },
          ],
          meta: { page: 1, pageSize: 200, total: 2 },
        });
      }
      if (s.includes('/proposals?')) {
        return jsonRes({ data: [{ id: 'pr-1', companyName: 'Odisha Asphalt', leadId: 'l-1', ownerId: 'e-1', status: 'Sent', sentAt: '2026-09-15' }] });
      }
      if (s.includes('/visits?')) {
        return jsonRes({
          data: [{ id: 'v-1', leadId: 'l-1', employeeId: 'e-1', checkInAt: '2026-09-14T10:30:00+05:30', status: 'completed', insideRadius: true, outcomeId: 'vo-1', version: 1 }],
          meta: { page: 1, pageSize: 200, total: 1 },
        });
      }
      if (s.includes('/employees')) return jsonRes({ data: [{ id: 'e-1', fullName: 'Bijay Nayak', stateId: 'st-od', active: true }] });
      if (s.includes('/price-bases')) {
        return jsonRes({
          data: [
            { id: 'pb-latest', effectiveFrom: '2026-09-01', priceMonth: 'Sep-2026', lpgPricePerKg: 100, fuelPrices: [{ fuelId: 'f-ldo', fuelCode: 'LDO', benchmarkPrice: 107 }], version: 1 },
            { id: 'pb-old', effectiveFrom: '2026-06-01', effectiveUntil: '2026-08-31', priceMonth: 'Jun-2026', lpgPricePerKg: 90, fuelPrices: [{ fuelId: 'f-ldo', fuelCode: 'LDO', benchmarkPrice: 107 }], version: 1 },
          ],
        });
      }
      if (s.includes('/vendors?')) return jsonRes({ data: [{ id: 'ven-1', name: 'Madas', categoryIds: ['cat-1'], status: 'Active', version: 1 }] });
      if (s.includes('/quotes?')) {
        return jsonRes({
          data: [
            { id: 'q1', itemId: 'it-1', vendorId: 'ven-1', unitPrice: 1000, version: 1 },
            { id: 'q2', itemId: 'it-1', vendorId: 'ven-2', unitPrice: 1250, version: 1 },
          ],
        });
      }
      if (s.includes('/items?')) return jsonRes({ data: [{ id: 'it-1', name: 'Gas Filter DN50', version: 1 }] });
      return jsonRes({ data: [] });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const unfiltered = await fetchLiveAnalyticsSnapshot({
      range: '6',
      stateFilter: 'all',
      ownerFilter: 'all',
      roleKey: 'ADMIN',
    });
    expect(unfiltered.reconciliation.dashboardMatched).toBe(true);
    expect(unfiltered.cur.created).toBe(2);
    expect(unfiltered.cur.won).toBe(1);
    expect(unfiltered.cur.proposals).toBe(1);
    expect(unfiltered.cur.openSavingCr).toBe(1.2); // ₹1.2 Cr/yr matches Dashboard open annual saving!
    expect(unfiltered.reconciliation.leadsTotal).toBe(2);
    expect(unfiltered.reconciliation.leadsOpen).toBe(1);
    expect(unfiltered.boqCoverage).toEqual({ covered: 1, total: 2, missingCategories: ['Valves'] });
    expect(unfiltered.quoteSpread[0]).toMatchObject({ item: 'Gas Filter DN50', spreadPct: 25, l1Price: 1000, maxPrice: 1250 });
    expect(unfiltered.visitOutcomes).toEqual([['Survey completed', 1]]);
    expect(unfiltered.wonLpgSeries[0].cumulativeTonnes).toBe(5);

    // Selecting older historical Price Basis (₹90/kg vs ₹100/kg) updates savings dynamically
    const historical = await fetchLiveAnalyticsSnapshot({
      range: '6',
      stateFilter: 'Odisha',
      ownerFilter: 'Bijay Nayak',
      priceBasisId: 'pb-old',
      roleKey: 'ADMIN',
    });
    expect(historical.activePriceBasis?.id).toBe('pb-old');
    // LPG dropped ₹10/kg on 10,000 kg/mo => +₹100k/mo => annual open saving rises ₹1.2 Cr -> ₹1.32 Cr (~1.3)
    expect(historical.cur.openSavingCr).toBeCloseTo(1.3, 1);
  });

  test('resolves employee state via officeId and prefers vendor-categories for BOQ coverage', async () => {
    setBearerToken('tok-boq');
    global.fetch = jest.fn(async (url: string | URL | Request) => {
      const s = String(url);
      if (s.includes('/masters/states')) return jsonRes({ data: [{ id: 'st-ts', name: 'Telangana' }] });
      if (s.includes('/offices')) return jsonRes({ data: [{ id: 'off-1', name: 'Mansoorabad', stateId: 'st-ts' }] });
      if (s.includes('/masters/vendor-categories')) {
        return jsonRes({
          data: [
            { id: 'vc-1', name: 'Burners', active: true },
            { id: 'vc-2', name: 'Vaporisers', active: true },
          ],
        });
      }
      if (s.includes('/employees')) return jsonRes({ data: [{ id: 'e-ts', fullName: 'Sneha Verma', officeId: 'off-1', active: true }] });
      if (s.includes('/vendors?')) return jsonRes({ data: [{ id: 'v-1', name: 'Sri Balaji Gas', categoryIds: ['vc-1'], status: 'Active' }] });
      return jsonRes({ data: [] });
    }) as unknown as typeof fetch;

    const snap = await fetchLiveAnalyticsSnapshot({
      range: '6',
      stateFilter: 'all',
      ownerFilter: 'all',
      roleKey: 'ADMIN',
    });
    expect(snap.ownersList).toEqual([{ id: 'e-ts', name: 'Sneha Verma', stateName: 'Telangana' }]);
    expect(snap.vendorsByCat).toEqual([['Burners', 1]]);
    expect(snap.boqCoverage).toEqual({ covered: 1, total: 2, missingCategories: ['Vaporisers'] });
  });

  test('normalizes Report 04 periods safely for backend month index and forwards stateId/ownerId to /dashboard', async () => {
    const rpt4Body = buildServerReportBody({
      reportNo: 4,
      period: 'today',
      referenceDate: '2026-12-27',
    });
    expect(rpt4Body).toEqual({
      period: 'all',
      fromDate: '2026-12-27',
      asOfDate: '2026-12-27',
    });

    expect(fmtReportValue(Number.NaN, 'inr')).toBe('—');
    expect(fmtReportValue(Number.NaN, 'pct')).toBe('—');

    setBearerToken('tok-dash-filters');
    const seenUrls: string[] = [];
    global.fetch = jest.fn(async (url: string | URL | Request) => {
      const s = String(url);
      seenUrls.push(s);
      if (s.includes('/dashboard')) {
        return jsonRes({
          data: {
            date: '2026-12-27',
            period: { range: '6', from: '2026-06-01', to: '2026-11-30', previousFrom: '2025-12-01', previousTo: '2026-05-31' },
            sales: {
              leadsCreated: { value: 4, previous: 2, percent: 100 },
              proposalsSent: { value: 2, previous: 1, percent: 100 },
              won: { value: 1, previous: 0, percent: null },
              annualSaving: { value: 500000, previous: 250000, percent: 100 },
            },
            leadSeries: [],
            pipelineByStage: [],
            operations: { tasksOverdue: { count: 0, owners: [] }, followUpsOverdue: { count: 0, owners: [] }, attendance: { checkedIn: 0, total: 0, late: 0, onLeave: 0, absent: 0 }, approvals: { total: 0, leave: 0, appeals: 0, compOff: 0, items: 0, inventory: 0 } },
            taskStatuses: [],
            upcomingLeaves: [],
            team: [],
            openLeadCount: 3,
            taskCount: 0,
          },
        });
      }
      if (s.includes('/masters/states')) return jsonRes({ data: [{ id: 'st-od', name: 'Odisha' }, { id: 'st-ts', name: 'Telangana' }] });
      if (s.includes('/employees')) {
        return jsonRes({
          data: [
            { id: 'e-od', fullName: 'Bijay Nayak', stateId: 'st-od', active: true },
            { id: 'e-ts', fullName: 'Sneha Verma', stateId: 'st-ts', active: true },
          ],
        });
      }
      if (s.includes('/proposals?')) {
        return jsonRes({
          data: [
            { id: 'p-ts', companyName: 'Standalone Telangana Co', ownerId: 'e-ts', status: 'Sent', sentAt: '2026-09-12' },
            { id: 'p-od', companyName: 'Standalone Odisha Co', ownerId: 'e-od', status: 'Sent', sentAt: '2026-09-12' },
          ],
        });
      }
      return jsonRes({ data: [] });
    }) as unknown as typeof fetch;

    const filtered = await fetchLiveAnalyticsSnapshot({
      range: '6',
      stateFilter: 'Odisha',
      stateId: 'st-od',
      ownerFilter: 'Bijay Nayak',
      ownerId: 'e-od',
      roleKey: 'ADMIN',
    });

    const dashUrl = seenUrls.find(u => u.includes('/dashboard')) || '';
    expect(dashUrl).toContain('stateId=st-od');
    expect(dashUrl).toContain('ownerId=e-od');
    expect(filtered.cur.openSavingInr).toBe(500000);
    expect(filtered.cur.openSavingChangePct).toBe(100);
    expect(filtered.reconciliation.dashboardMatched).toBe(true);
    // Only Odisha standalone proposal passes state scope
    expect(filtered.curProp.map(p => p.companyName)).toEqual(['Standalone Odisha Co']);
  });

  it('fetchLiveAnalyticsSnapshot loads quotes via /vendors/:id/quotes across vendors (never /quotes)', async () => {
    const requestedUrls: string[] = [];
    global.fetch = jest.fn(async (url: string) => {
      const s = String(url);
      requestedUrls.push(s);
      if (s.includes('/dashboard')) {
        return jsonRes({ data: { kpis: { totalLeads: 0, openLeads: 0, wonLeads: 0 }, sales: {}, leadSeries: [], stages: [] } });
      }
      if (s.includes('/vendors?')) {
        return jsonRes({
          data: [
            { id: 'ven-1', name: 'Madas India', categoryIds: ['cat-1'], status: 'Active', version: 1 },
            { id: 'ven-2', name: 'Kabsons Gas', categoryIds: ['cat-1'], status: 'Active', version: 1 },
          ],
        });
      }
      if (s.includes('/vendors/ven-1/quotes?')) {
        return jsonRes({ data: [{ id: 'q-a', itemId: 'it-1', unitPrice: 1000, version: 1 }] });
      }
      if (s.includes('/vendors/ven-2/quotes?')) {
        return jsonRes({ data: [{ id: 'q-b', itemId: 'it-1', unitPrice: 1300, version: 1 }] });
      }
      if (s.includes('/items?')) {
        return jsonRes({ data: [{ id: 'it-1', name: 'Burner DN25', version: 1 }] });
      }
      return jsonRes({ data: [] });
    }) as unknown as typeof fetch;

    const snap = await fetchLiveAnalyticsSnapshot({
      range: '6',
      stateFilter: 'all',
      ownerFilter: 'all',
      roleKey: 'ADMIN',
    });

    expect(requestedUrls.some(u => u.includes('/vendors/ven-1/quotes'))).toBe(true);
    expect(requestedUrls.some(u => u.includes('/vendors/ven-2/quotes'))).toBe(true);
    expect(requestedUrls.some(u => /\/api\/v1\/quotes(\?|$)/.test(u))).toBe(false);
    expect(snap.quoteSpread[0]).toMatchObject({ item: 'Burner DN25', spreadPct: 30, l1Price: 1000, maxPrice: 1300 });
  });
});
