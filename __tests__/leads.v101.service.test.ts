jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
import { setCsrfToken } from '../src/lib/api';
import {
  addCommentReaction,
  buildEstimateTableFromServer,
  checkDuplicateLead,
  computeSegmentKpis,
  createLead,
  createLeadComment,
  createLeadContactLog,
  createLeadFollowUp,
  createLeadReminder,
  deleteLead,
  formatEquipSummary,
  getLeadEstimate,
  getLeadReferenceLookups,
  getLeadScore,
  getLeadTimeline,
  listAllSegmentLeads,
  listLeadComments,
  listLeadContactLogs,
  listLeadFollowUps,
  previewLeadEstimate,
  removeCommentReaction,
  resolveLeadTypeId,
  sanitizeLeadPayload,
  scoreBreakdownRows,
  segmentForLeadTypeId,
  updateLead,
  updateLeadFollowUp,
  updateLeadOwner,
  updateLeadSiteLocation,
  updateLeadStage,
  type LeadOptions,
  type ServerLead,
} from '../src/services/leads';

const response = (body: unknown, status = 200) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body } as Response);

const optionsSample: LeadOptions = {
  'lead-types': [
    { id: 'lt-ind', code: 'industrial', name: 'Industrial' },
    { id: 'lt-ret', code: 'retail', name: 'Retail Business' },
    { id: 'lt-teaas', code: 'teaas', name: 'SAAS / TEaaS' },
  ],
  'lead-sources': [{ id: 'src-1', code: 'field', name: 'Field visit' }],
  'lead-stages': [
    { id: 'st-new', code: 'new', name: 'New', closesLead: false, followUpDays: 2 },
    { id: 'st-neg', code: 'negotiation', name: 'Negotiation', closesLead: false, followUpDays: 2 },
    { id: 'st-won', code: 'won', name: 'Won', closesLead: true },
  ],
  units: [
    { id: 'u-l', code: 'L', name: 'Litre', dimension: 'volume', baseUnitCode: 'L', conversionMultiplier: 1 },
    { id: 'u-kl', code: 'KL', name: 'Kilolitre', dimension: 'volume', baseUnitCode: 'L', conversionMultiplier: 1000 },
  ],
  fuels: [{ id: 'f-fo', code: 'FO', name: 'Furnace oil (FO)', unitId: 'u-l' }],
  'equipment-types': [
    { id: 'eq-1', code: 'burner', name: 'Dryer drum burner' },
    { id: 'eq-2', code: 'boiler', name: 'Boiler' },
  ],
  brands: [{ id: 'br-indane', code: 'indane', name: 'Indane' }],
  'cylinder-types': [{ id: 'cy-19', code: '19kg', name: '19 kg', capacityKg: 19 }],
};

describe('V101 live Leads service', () => {
  beforeEach(() => {
    setCsrfToken('csrf-leads-1');
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  test('resolveLeadTypeId & segmentForLeadTypeId classify all 3 segments', () => {
    expect(resolveLeadTypeId(optionsSample, 'ind')).toBe('lt-ind');
    expect(resolveLeadTypeId(optionsSample, 'retail')).toBe('lt-ret');
    expect(resolveLeadTypeId(optionsSample, 'teaas')).toBe('lt-teaas');

    expect(segmentForLeadTypeId(optionsSample, 'lt-ind')).toBe('ind');
    expect(segmentForLeadTypeId(optionsSample, 'lt-ret')).toBe('retail');
    expect(segmentForLeadTypeId(optionsSample, 'lt-teaas')).toBe('teaas');
  });

  test('sanitizeLeadPayload enforces strict backend schema and formats identifiers', () => {
    const cleaned = sanitizeLeadPayload({
      companyName: '  SLMI Infra Projects  ',
      leadTypeId: 'lt-ind',
      sourceId: 'src-1',
      gstin: '36aabcs1234a1z5',
      email: '',
      dailyConsumption: '',
      stageId: 'st-new',
      unexpectedField: 'nope',
      asOfDate: '2026-12-15',
      equipment: [
        { equipmentTypeId: 'eq-1', make: 'Ammann', ignoredKey: true },
        { equipmentTypeId: '', otherName: '   ' },
      ],
    });

    expect(cleaned).toEqual({
      companyName: 'SLMI Infra Projects',
      leadTypeId: 'lt-ind',
      sourceId: 'src-1',
      gstin: '36AABCS1234A1Z5',
      equipment: [{ equipmentTypeId: 'eq-1', make: 'Ammann' }],
    });

    const previewCleaned = sanitizeLeadPayload(
      { companyName: 'Test', leadTypeId: 'lt-ind', sourceId: 'src-1', asOfDate: '2026-12-15' },
      { allowAsOfDate: true },
    );
    expect(previewCleaned.asOfDate).toBe('2026-12-15');

    const patchCleaned = sanitizeLeadPayload(
      { companyName: 'Test', email: '', version: 3 },
      { isPatch: true },
    );
    expect(patchCleaned).toEqual({ companyName: 'Test', email: null, version: 3 });
  });

  test('CRUD, actions, timeline, follow-ups, contact logs, comments & reminders hit exact contracts', async () => {
    const fetchMock = global.fetch as jest.Mock;
    fetchMock.mockResolvedValue(response({ data: { id: 'lead-1', version: 2 } }));

    await checkDuplicateLead('SLMI Infra', 'lead-0');
    expect(fetchMock.mock.calls[0][0]).toContain('/leads/check-duplicate?companyName=SLMI+Infra&excludeLeadId=lead-0');

    await createLead({ companyName: 'SLMI Infra', leadTypeId: 'lt-ind', sourceId: 'src-1', phone: '9876543210', stageId: 'bad' });
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/leads$/);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).not.toHaveProperty('stageId');

    await updateLead('lead-1', { companyName: 'SLMI Updated', version: 2 });
    expect(fetchMock.mock.calls[2][0]).toMatch(/\/leads\/lead-1$/);
    expect(fetchMock.mock.calls[2][1].method).toBe('PATCH');

    await deleteLead('lead-1', 2);
    expect(fetchMock.mock.calls[3][0]).toMatch(/\/leads\/lead-1\?version=2$/);
    expect(fetchMock.mock.calls[3][1].method).toBe('DELETE');
    expect(fetchMock.mock.calls[3][1].body).toBeUndefined();

    await updateLeadStage('lead-1', 'st-neg', 2, 'Quote accepted');
    await updateLeadOwner('lead-1', 'emp-2', 3);
    await updateLeadFollowUp('lead-1', { followUpDate: '2026-12-20', version: 4 });
    await previewLeadEstimate({ companyName: 'SLMI', leadTypeId: 'lt-ind', sourceId: 'src-1' }, '2026-12-15');
    await getLeadEstimate('lead-1', '2026-12-15');
    await getLeadScore('lead-1');
    await listLeadFollowUps('lead-1');
    await createLeadFollowUp('lead-1', { outcomeId: 'out-1', followUpDate: '2026-12-22' });
    await listLeadContactLogs('lead-1');
    await createLeadContactLog('lead-1', { channel: 'Call', notes: 'Spoke with GM' });
    await getLeadTimeline('lead-1');
    await updateLeadSiteLocation('lead-1', { latitude: 17.44, longitude: 78.38, version: 4 });
    await listLeadComments('lead-1');
    await createLeadComment('lead-1', { text: 'Need tanker check', internal: true });
    await addCommentReaction('cmt-1', '👍');
    await removeCommentReaction('cmt-1', '👍');
    await createLeadReminder('lead-1', {
      recipientIds: ['emp-1'],
      channels: ['App', 'WhatsApp'],
      message: 'Call tomorrow',
      scheduleType: 'once',
      scheduledAt: '2026-12-16T10:00:00+05:30',
    });

    expect(fetchMock.mock.calls[16][0]).toContain('/comments?entityType=leads&entityId=lead-1');
    expect(JSON.parse(fetchMock.mock.calls[17][1].body)).toEqual({
      entityType: 'leads',
      entityId: 'lead-1',
      text: 'Need tanker check',
      internal: true,
    });
    expect(JSON.parse(fetchMock.mock.calls[20][1].body).scheduleType).toBe('once');
  });

  test('listAllSegmentLeads paginates until total count is loaded', async () => {
    const fetchMock = global.fetch as jest.Mock;
    fetchMock
      .mockResolvedValueOnce(
        response({
          data: [{ id: 'l1', companyName: 'A', leadTypeId: 'lt-ind', sourceId: 'src-1', version: 1 }],
          meta: { page: 1, pageSize: 1, total: 2 },
        }),
      )
      .mockResolvedValueOnce(
        response({
          data: [{ id: 'l2', companyName: 'B', leadTypeId: 'lt-ind', sourceId: 'src-1', version: 1 }],
          meta: { page: 2, pageSize: 1, total: 2 },
        }),
      );

    const res = await listAllSegmentLeads('lt-ind');
    expect(res.data.map(x => x.id)).toEqual(['l1', 'l2']);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test('getLeadReferenceLookups gracefully falls back to /today for Member without masters/employees permissions', async () => {
    const fetchMock = global.fetch as jest.Mock;
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes('/leads/form-options')) return response({ data: optionsSample });
      if (url.includes('/today')) {
        return response({
          data: {
            date: '2026-12-15',
            employees: [{ id: 'emp-1', fullName: 'Sneha Verma' }],
            priorities: [{ id: 'pri-1', name: 'High' }],
          },
        });
      }
      return response({ error: { code: 'FORBIDDEN', message: 'Forbidden' } }, 403);
    });

    const lookups = await getLeadReferenceLookups(
      [
        { moduleCode: 'leads', actions: ['read', 'write'], scope: 'own' },
        { moduleCode: 'today', actions: ['read'], scope: 'own' },
      ],
      'MEMBER',
    );

    expect(lookups.states).toEqual([]);
    expect(lookups.employees).toEqual([{ id: 'emp-1', fullName: 'Sneha Verma' }]);
    expect(lookups.taskPriorities).toEqual([{ id: 'pri-1', name: 'High' }]);
    expect(lookups.todayDate).toBe('2026-12-15');
  });

  test('computeSegmentKpis hides Retail margin for non-Admin while preserving Admin margin', () => {
    const retailLeads: ServerLead[] = [
      {
        id: 'l-r1',
        companyName: 'Minerva Grand',
        leadTypeId: 'lt-ret',
        sourceId: 'src-1',
        stageId: 'st-neg',
        priorityBand: 'High',
        score: 88,
        followUpDate: '2026-12-14',
        cylinderLines: [{ brandId: 'br-indane', cylinderTypeId: 'cy-19', quantityPerMonth: 100 }],
        calculation: {
          score: 88,
          priorityBand: 'High',
          cylinderQuantity: '100',
          monthlyRevenue: '169000',
          annualRevenue: '2028000',
          monthlyMargin: '15000',
          annualMargin: '180000',
        },
        version: 1,
      },
    ];

    const adminKpis = computeSegmentKpis(retailLeads, optionsSample, 'retail', '2026-12-15', true);
    const managerKpis = computeSegmentKpis(retailLeads, optionsSample, 'retail', '2026-12-15', false);

    expect(adminKpis[4].label).toBe('Pipeline margin (Admin)');
    expect(adminKpis[4].val).toContain('15,000');
    expect(managerKpis[4].label).toBe('Monthly supply');
    expect(managerKpis[4].label).not.toContain('margin');
  });

  test('buildEstimateTableFromServer, formatEquipSummary & scoreBreakdownRows map server data', () => {
    const lead: ServerLead = {
      id: 'l-1',
      code: 'L-00010',
      companyName: 'SLMI Infra',
      leadTypeId: 'lt-ind',
      sourceId: 'src-1',
      dailyConsumption: 5000,
      dailyUnitId: 'u-l',
      operatingHoursPerDay: 10,
      equipment: [{ equipmentTypeId: 'eq-1', make: 'Ammann' }],
      calculation: {
        lpgKgPerMonth: 75000,
        monthlySavings: '322290',
        annualSavings: '3867480',
        hourlySavings: '1343',
        savingPerUnit: 2.15,
        co2AvoidedKg: 177750,
        parts: { volume: 30, savings: 16, fuelFit: 15, contact: 12, stage: 12 },
      },
      version: 1,
    };

    expect(formatEquipSummary(lead, optionsSample)).toBe('Dryer drum burner (Ammann)');
    expect(scoreBreakdownRows(lead.calculation)).toEqual([
      ['LPG / month', 30, 30],
      ['Est. saving', 16, 20],
      ['Fuel fit', 15, 15],
      ['Contact', 12, 15],
      ['Stage', 12, 20],
    ]);

    const table = buildEstimateTableFromServer(lead, lead.calculation, 'ind', optionsSample);
    expect(table.title).toBe('Savings estimate — SLMI Infra');
    expect(table.rows.some(([k, v]) => k === 'LPG / month' && String(v).includes('75,000 kg'))).toBe(true);
    expect(table.rows.some(([k]) => k === 'Saving / year')).toBe(true);
  });
});
