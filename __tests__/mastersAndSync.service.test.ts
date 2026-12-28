jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

const kvMem = new Map<string, string>();

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(async () => ({
    execAsync: jest.fn(async () => undefined),
    getFirstAsync: jest.fn(async (_sql: string, key: string) => {
      const value = kvMem.get(key);
      return value !== undefined ? { value } : null;
    }),
    runAsync: jest.fn(async (_sql: string, key: string, value: string) => {
      kvMem.set(key, value);
    }),
  })),
}));

import {
  getMasterRecordHistory,
  parseMasterSchema,
  reorderMasterRecords,
  resolveFuelDisplayRow,
  type MasterRecord,
} from '../src/services/masters';
import {
  acknowledgeRevisionHash,
  classifyPlantTypes,
  extractPendingOtherEntries,
  formatRelativeSyncAge,
  syncMastersSnapshot,
} from '../src/services/masterSync';
import {
  getLeadOptions,
  resolveArchivedLeadMasterOptions,
} from '../src/services/leads';
import { Role } from '../src/auth/roles';

function jsonRes(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

describe('Masters helpers, Fuel benchmark resolution & Schema parser', () => {
  beforeEach(() => {
    kvMem.clear();
  });

  it('resolveFuelDisplayRow merges Fuel master specs with effective Price Basis benchmark and adder', () => {
    const fuelGroups: MasterRecord[] = [
      { id: 'fg-liq', code: 'liquid', name: 'Liquid', active: true },
    ];
    const units: MasterRecord[] = [
      { id: 'u-l', code: 'L', name: 'Litre', dimension: 'volume', active: true },
    ];
    const fuel: MasterRecord = {
      id: 'fuel-fo',
      code: 'FO',
      name: 'Furnace oil (FO)',
      fuelGroupId: 'fg-liq',
      unitId: 'u-l',
      netCalorificValue: 9000,
      density: 1,
      efficiencyPercent: 78,
      lpgConversionFactor: 0.6,
      co2Factor: 3.1,
      specificationFields: {
        note: 'Boilers, TFH, furnaces, asphalt dryers; needs pre-heating',
        basis: 'proposal',
      },
    };
    const row = resolveFuelDisplayRow(fuel, fuelGroups, units, {
      id: 'pb-1',
      effectiveFrom: '2026-12-01',
      priceMonth: 'Dec-2026',
      lpgPricePerKg: 129.7,
      version: 1,
      fuelPrices: [{ fuelId: 'fuel-fo', benchmarkPrice: '73.30', adderPerUnit: '2.00' }],
    });

    expect(row).toMatchObject({
      groupName: 'Liquid',
      unitCode: 'L',
      ncv: '9,000',
      density: '1.00',
      effPct: '78 %',
      lpgPerUnit: '0.600',
      benchmarkPrice: '₹73.30',
      adderPerUnit: '₹2.00',
      co2PerUnit: '3.100',
      basisLabel: 'proposal',
      hasEstimate: true,
    });
  });

  it('classifyPlantTypes separates primary (22+Other) from extended More plant types', () => {
    const plants: MasterRecord[] = [
      { id: 'p-1', code: 'asphalt', name: 'Asphalt / hot mix plants', sortOrder: 0, active: true },
      { id: 'p-other', code: 'other', name: 'Other', sortOrder: 22, active: true, otherAllowed: true },
      { id: 'p-ext-off', code: 'bitumen', name: 'Bitumen emulsion', sortOrder: 23, active: false },
      { id: 'p-ext-on', code: 'rmc', name: 'Ready-mix concrete', sortOrder: 24, active: true },
    ];
    const classified = classifyPlantTypes(plants);
    expect(classified.primaryActive.map(p => p.id)).toEqual(['p-1']);
    expect(classified.otherPlant?.id).toBe('p-other');
    expect(classified.morePlants.map(p => p.id)).toEqual(['p-ext-off', 'p-ext-on']);
    expect(classified.enabledMorePlants.map(p => p.id)).toEqual(['p-ext-on']);
  });

  it('parseMasterSchema parses required flags, arrays, numbers, dates, and json', () => {
    const defs = parseMasterSchema('code*, name*, percent*, allowedNextStageCodes[], effectiveFrom*, specificationFields, active');
    expect(defs).toEqual([
      { name: 'code', required: true, kind: 'text' },
      { name: 'name', required: true, kind: 'text' },
      { name: 'percent', required: true, kind: 'number' },
      { name: 'allowedNextStageCodes', required: false, kind: 'array' },
      { name: 'effectiveFrom', required: true, kind: 'date' },
      { name: 'specificationFields', required: false, kind: 'json' },
      { name: 'active', required: false, kind: 'boolean' },
    ]);
  });

  it('extractPendingOtherEntries surfaces custom Other equipment and plant types queued from leads', () => {
    const plantTypes: MasterRecord[] = [
      { id: 'pt-cashew', code: 'cashew', name: 'Cashew & nut processing', active: true },
    ];
    const equipTypes: MasterRecord[] = [
      { id: 'eq-boiler', code: 'boiler', name: 'Boiler', active: true },
    ];
    const leads = [
      {
        code: 'L-0101',
        companyName: 'Palasa Cashew Co',
        plantTypeId: 'pt-cashew',
        otherPlantType: 'Seaweed drying plant',
        equipment: [{ equipmentTypeId: 'eq-boiler' }, { otherName: 'Cashew Drum Roaster' }],
      },
      {
        code: 'L-0102',
        companyName: 'Vizag Nuts',
        plantTypeId: 'pt-cashew',
        equipment: [{ otherName: 'Cashew Drum Roaster' }],
        thermalEquipment: [{ equipmentTypeId: 'eq-boiler', otherName: 'Boiler' }], // already in master!
      },
    ];
    const queued = extractPendingOtherEntries(leads, plantTypes, equipTypes);
    expect(queued).toEqual([
      {
        kind: 'equipment',
        name: 'Cashew Drum Roaster',
        leadCount: 2,
        sampleLeadCode: 'L-0101',
        sampleCompanyName: 'Palasa Cashew Co',
        suggestedPlantTypeId: 'pt-cashew',
        suggestedPlantName: 'Cashew & nut processing',
      },
      {
        kind: 'plant',
        name: 'Seaweed drying plant',
        leadCount: 1,
        sampleLeadCode: 'L-0101',
        sampleCompanyName: 'Palasa Cashew Co',
        suggestedPlantTypeId: 'pt-cashew',
        suggestedPlantName: 'Cashew & nut processing',
      },
    ]);
  });
});

describe('Masters Delta Sync, Change Banner, Offline Fallback & Archival Preservation', () => {
  beforeEach(() => {
    kvMem.clear();
  });

  it('syncMastersSnapshot fetches dynamic server data, detects Changed on web, and caches offline', async () => {
    let mappingVersion = 1;
    let includeSecondMapping = false;

    global.fetch = jest.fn(async (url: string) => {
      const s = String(url);
      if (s.includes('/leads/form-options')) {
        return jsonRes({
          data: {
            'plant-types': [{ id: 'pt-1', code: 'food', name: 'Food processing', active: true, sortOrder: 3 }],
            'equipment-types': [
              { id: 'eq-1', code: 'boiler', name: 'Boiler', active: true, sortOrder: 0 },
              { id: 'eq-2', code: 'fryer', name: 'Fryer', active: true, sortOrder: 1 },
            ],
            'plant-equipment-mappings': includeSecondMapping
              ? [
                  { id: 'm-1', plantTypeId: 'pt-1', equipmentTypeId: 'eq-1', active: true },
                  { id: 'm-2', plantTypeId: 'pt-1', equipmentTypeId: 'eq-2', active: true, version: mappingVersion },
                ]
              : [{ id: 'm-1', plantTypeId: 'pt-1', equipmentTypeId: 'eq-1', active: true }],
            fuels: [{ id: 'f-fo', code: 'FO', name: 'Furnace oil (FO)', fuelGroupId: 'fg-1', unitId: 'u-1', netCalorificValue: 9000, active: true }],
            units: [{ id: 'u-1', code: 'L', name: 'Litre', active: true }],
          },
        });
      }
      if (s.includes('/masters/plant-types?')) {
        return jsonRes({
          data: [
            { id: 'pt-1', code: 'food', name: 'Food processing', active: true, sortOrder: 3 },
            { id: 'pt-ext', code: 'snacks', name: 'Snacks', active: false, sortOrder: 30 },
          ],
          meta: { page: 1, pageSize: 200, total: 2 },
        });
      }
      if (s.includes('/masters/equipment-types?')) {
        return jsonRes({
          data: [
            { id: 'eq-1', code: 'boiler', name: 'Boiler', active: true, sortOrder: 0 },
            { id: 'eq-2', code: 'fryer', name: 'Fryer', active: true, sortOrder: 1 },
          ],
          meta: { page: 1, pageSize: 200, total: 2 },
        });
      }
      if (s.includes('/masters/plant-equipment-mappings?')) {
        return jsonRes({
          data: includeSecondMapping
            ? [
                { id: 'm-1', plantTypeId: 'pt-1', equipmentTypeId: 'eq-1', active: true },
                { id: 'm-2', plantTypeId: 'pt-1', equipmentTypeId: 'eq-2', active: true, version: mappingVersion },
              ]
            : [{ id: 'm-1', plantTypeId: 'pt-1', equipmentTypeId: 'eq-1', active: true }],
          meta: { page: 1, pageSize: 200, total: includeSecondMapping ? 2 : 1 },
        });
      }
      if (s.includes('/masters/fuels?')) {
        return jsonRes({
          data: [{ id: 'f-fo', code: 'FO', name: 'Furnace oil (FO)', fuelGroupId: 'fg-1', unitId: 'u-1', netCalorificValue: 9000, active: true }],
          meta: { page: 1, pageSize: 200, total: 1 },
        });
      }
      if (s.includes('/masters/fuel-groups?')) return jsonRes({ data: [{ id: 'fg-1', code: 'liquid', name: 'Liquid' }], meta: { page: 1, pageSize: 200, total: 1 } });
      if (s.includes('/masters/units?')) return jsonRes({ data: [{ id: 'u-1', code: 'L', name: 'Litre' }], meta: { page: 1, pageSize: 200, total: 1 } });
      if (s.includes('/masters/vendor-categories?')) return jsonRes({ data: [{ id: 'vc-1', name: 'Burner', active: true }], meta: { page: 1, pageSize: 200, total: 1 } });
      if (s.includes('/masters/lead-stages?')) return jsonRes({ data: [{ id: 'st-1', name: 'New', followUpDays: 2, active: true }], meta: { page: 1, pageSize: 200, total: 1 } });
      if (s.includes('/masters/payment-terms?')) return jsonRes({ data: [{ id: 'pterm-1', name: 'Against PI', active: true }], meta: { page: 1, pageSize: 200, total: 1 } });
      if (s.includes('/masters/item-categories?')) return jsonRes({ data: [{ id: 'ic-1', name: 'Burners', active: true }], meta: { page: 1, pageSize: 200, total: 1 } });
      if (s.includes('/price-bases/effective')) return jsonRes({ data: { id: 'pb-1', effectiveFrom: '2026-12-01', priceMonth: 'Dec-2026', lpgPricePerKg: 129.7, version: 1, fuelPrices: [] } });
      if (s.includes('/leads?page=1&pageSize=1')) return jsonRes({ data: [], meta: { total: 8 } });
      if (s.includes('/vendors?page=1&pageSize=1')) return jsonRes({ data: [], meta: { total: 11 } });
      if (s.includes('/items?page=1&pageSize=1')) return jsonRes({ data: [], meta: { total: 927 } });
      return jsonRes({ data: [], meta: { page: 1, pageSize: 200, total: 0 } });
    }) as unknown as typeof fetch;

    const first = await syncMastersSnapshot({ roleKey: Role.ADMIN });
    expect(first.changed).toBe(false);
    expect(first.snapshot.primaryPlantsCount).toBe(1);
    expect(first.snapshot.morePlantsCount).toBe(1);
    expect(first.snapshot.mappingCount).toBe(1);
    expect(first.snapshot.leadsTotal).toBe(8);
    expect(first.snapshot.vendorsTotal).toBe(11);
    expect(first.snapshot.itemsTotal).toBe(927);

    // Admin adds a new equipment mapping on the web -> phone detects Changed on web!
    includeSecondMapping = true;
    const second = await syncMastersSnapshot({ roleKey: Role.ADMIN });
    expect(second.changed).toBe(true);
    expect(second.changeSummary).toContain('+1 plant→equipment mapping');

    await acknowledgeRevisionHash(second.snapshot.revisionHash);
    const third = await syncMastersSnapshot({ roleKey: Role.ADMIN });
    expect(third.changed).toBe(false);

    // Subsequent network failure recovers cached SQLite lead options + snapshot offline
    global.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;

    const offlineSync = await syncMastersSnapshot({ roleKey: Role.ADMIN });
    expect(offlineSync.fromCache).toBe(true);
    expect(offlineSync.snapshot.mappingCount).toBe(2);

    const offlineLeadOpts = await getLeadOptions();
    expect(offlineLeadOpts.data['equipment-types']?.length).toBe(2);
  });

  it('resolveArchivedLeadMasterOptions keeps old disabled plant/equipment records on existing leads', async () => {
    global.fetch = jest.fn(async (url: string) => {
      const s = String(url);
      if (s.includes('/masters/plant-types/pt-old')) {
        return jsonRes({ data: { id: 'pt-old', name: 'Old Textile Sector', active: false } });
      }
      if (s.includes('/masters/equipment-types/eq-old')) {
        return jsonRes({ data: { id: 'eq-old', name: 'Legacy Stoker Boiler', active: false } });
      }
      return jsonRes({ data: null }, 404);
    }) as unknown as typeof fetch;

    const preserved = await resolveArchivedLeadMasterOptions(
      {
        id: 'lead-1',
        companyName: 'Legacy Mill',
        leadTypeId: 'lt-ind',
        sourceId: 'src-1',
        stageId: 'st-new',
        plantTypeId: 'pt-old',
        equipment: [{ equipmentTypeId: 'eq-old' }],
        version: 1,
      },
      {
        'lead-types': [],
        'lead-sources': [],
        'lead-stages': [],
        'plant-types': [{ id: 'pt-active', name: 'Dairy' }],
        'equipment-types': [{ id: 'eq-active', name: 'Burner' }],
        fuels: [{ id: 'f-1', name: 'FO' }],
      },
    );

    expect(preserved.extraPlants.map(p => p.name)).toEqual(['Old Textile Sector']);
    expect(preserved.extraEquipment.map(e => e.name)).toEqual(['Legacy Stoker Boiler']);
  });

  it('reorderMasterRecords and getMasterRecordHistory hit sanctioned endpoints', async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), method: String(init?.method || 'GET'), body: init?.body as string });
      if (String(url).includes('/order')) return jsonRes({ data: [] });
      return jsonRes({ data: { history: [{ id: 'h-1', actionCode: 'update', actorName: 'Admin' }] } });
    }) as unknown as typeof fetch;

    await reorderMasterRecords('plant-types', ['p2', 'p1']);
    const hist = await getMasterRecordHistory('fuels', 'f-1');

    expect(calls[0]).toMatchObject({
      method: 'PUT',
      url: expect.stringContaining('/masters/plant-types/order'),
      body: JSON.stringify({ orderedIds: ['p2', 'p1'] }),
    });
    expect(hist[0].actorName).toBe('Admin');
    expect(formatRelativeSyncAge(new Date(Date.now() - 120_000).toISOString())).toBe('Synced 2 min ago');
  });
});
