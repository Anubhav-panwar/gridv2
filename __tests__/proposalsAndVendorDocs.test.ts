jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

jest.mock('expo-file-system', () => ({
  File: jest.fn(),
  Paths: { cache: '/tmp' },
}));

jest.mock('expo-print', () => ({
  printToFileAsync: jest.fn(),
}));

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => false),
  shareAsync: jest.fn(),
}));

jest.mock('../src/lib/exportTables', () => ({
  downloadAuthenticatedAnyFile: jest.fn(),
  downloadAuthenticatedFile: jest.fn(),
}));

jest.mock('../src/lib/api', () => ({
  ApiError: class ApiError extends Error {
    constructor(
      message: string,
      public readonly status = 400,
      public readonly code?: string,
      public readonly fields?: unknown,
    ) {
      super(message);
    }
  },
  API_BASE: 'https://example.test/api/v1',
  getBearerTokenSync: jest.fn(() => 'test-token'),
  request: jest.fn(),
}));

import {
  canSendProposalToCustomer,
  createProposal,
  createProposalTemplate,
  encodeProposalNotesWithMeta,
  formatProposalApiError,
  generateProposalRefCode,
  mapServerLeadToProposalPrefill,
  parseProposalMeta,
  previewProposalCalculation,
  sanitizeProposalWritePayload,
  updateProposal,
  type ProposalLookups,
} from '../src/services/proposals';
import { ApiError, request } from '../src/lib/api';
import {
  evaluateVendorDocumentExpiry,
  hasExpiredMandatoryVendorDoc,
} from '../src/services/procurement';
import type { ServerLead } from '../src/services/leads';

describe('Proposal Builder reference codes, lead prefill, & Manager approval gate', () => {
  test('generates unique sequential Clear Energy reference codes', () => {
    expect(generateProposalRefCode('KNR Constructions Limited', 2026, [])).toBe('CE/KNR/LPG/2026-01');
    expect(
      generateProposalRefCode('KNR Constructions Limited', 2026, ['CE/KNR/LPG/2026-01', 'CE/KNR/LPG/2026-02']),
    ).toBe('CE/KNR/LPG/2026-03');
  });

  test('encodes and parses Manager approval status cleanly alongside site notes', () => {
    const encoded = encodeProposalNotesWithMeta('Soot noticed on kettle wall.', {
      ref: 'CE/KNR/LPG/2026-03',
      approvalStatus: 'pending_approval',
      submittedBy: 'Sneha Verma',
    });
    const parsed = parseProposalMeta(encoded, { status: 'draft' });
    expect(parsed.siteNote).toBe('Soot noticed on kettle wall.');
    expect(parsed.meta.ref).toBe('CE/KNR/LPG/2026-03');
    expect(parsed.status).toBe('pending_approval');

    // Server-side approved note overrides stale draft metadata
    const withNote = parseProposalMeta(encoded, { status: 'draft' }, [
      { id: 'n1', entityType: 'proposals', entityId: 'p1', text: '[PROPOSAL_APPROVED] Approved by Manager' } as any,
    ]);
    expect(withNote.status).toBe('approved');
  });

  test('blocks customer send/PDF release until Manager approves', () => {
    expect(canSendProposalToCustomer('draft').allowed).toBe(false);
    expect(canSendProposalToCustomer('pending_approval').allowed).toBe(false);
    expect(canSendProposalToCustomer('rejected').allowed).toBe(false);
    expect(canSendProposalToCustomer('approved')).toEqual({ allowed: true });
  });

  test('prefills company, contact, plant, equipment, fuel & consumption from backend Lead', () => {
    const lookups: ProposalLookups = {
      templates: [{ id: 'tpl-1', name: 'Standard Clear Energy Proposal', version: 1 }],
      leadOptions: {
        'lead-types': [],
        'lead-sources': [],
        'lead-stages': [],
        fuels: [{ id: 'fuel-ldo', code: 'LDO', name: 'Light Diesel Oil' }],
        units: [
          { id: 'unit-kl', code: 'KL', name: 'Kilolitre', conversionMultiplier: 1000 },
          { id: 'unit-tph', code: 'TPH', name: 'TPH' },
        ],
        plantTypes: [{ id: 'pt-asphalt', code: 'ASPHALT', name: 'Asphalt Hot Mix Plant' }],
        equipmentTypes: [{ id: 'eq-dryer', code: 'DRYER', name: 'Dryer Drum Burner' }],
      },
      states: [{ id: 'st-ts', name: 'Telangana' }],
      paymentTerms: [],
      warrantyTerms: [],
      contractTerms: [],
      taxRates: [],
      taskPriorities: [],
      priceBases: [],
      items: [],
      employees: [],
      leads: [],
    };

    const lead = {
      id: 'lead-1',
      companyName: 'SLMI Infra Projects Pvt Ltd',
      contactName: 'Ramesh Rao',
      designation: 'Plant Head',
      address: 'Plot 44, IDA Jeedimetla',
      city: 'Hyderabad',
      stateId: 'st-ts',
      plantTypeId: 'pt-asphalt',
      fuelId: 'fuel-ldo',
      dailyConsumption: 5,
      dailyUnitId: 'unit-kl',
      workingDaysPerMonth: 26,
      operatingHoursPerDay: 12,
      customerFuelPrice: 62,
      equipment: [{ equipmentTypeId: 'eq-dryer', capacity: 160, capacityUnitId: 'unit-tph', make: 'Ammann' }],
    } as unknown as ServerLead;

    const mapped = mapServerLeadToProposalPrefill(lead, lookups, ['CE/SLMI/LPG/2026-01']);
    expect(mapped.company).toBe('SLMI Infra Projects Pvt Ltd');
    expect(mapped.attention).toBe('Ramesh Rao, Plant Head');
    expect(mapped.address).toContain('Hyderabad, Telangana');
    expect(mapped.fuel).toBe('LDO');
    expect(mapped.dailyL).toBe(5000);
    expect(mapped.monthlyL).toBe(130000);
    expect(mapped.hours).toBe(12);
    expect(mapped.customerPrice).toBe('62');
    expect(mapped.ref).toBe('CE/SLMI/LPG/2026-02');
    expect(mapped.equipment[0].make).toBe('Ammann');
  });

  test('round-trips burnerText and plantTypeText in proposal metadata', () => {
    const encoded = encodeProposalNotesWithMeta('Customer prefers weekend switchover.', {
      ref: 'CE/KNR/LPG/2026-04',
      approvalStatus: 'draft',
      burnerText: '2x Wesman rotary drum burners (retrofitted for LPG train)',
      plantTypeText: 'Batch Asphalt Hot Mix Plant — 160 TPH',
    });
    const parsed = parseProposalMeta(encoded, { status: 'draft' });
    expect(parsed.siteNote).toBe('Customer prefers weekend switchover.');
    expect(parsed.meta.burnerText).toBe('2x Wesman rotary drum burners (retrofitted for LPG train)');
    expect(parsed.meta.plantTypeText).toBe('Batch Asphalt Hot Mix Plant — 160 TPH');
  });

  test('provisions an active proposal template via POST /proposal-templates', async () => {
    const mockRequest = request as jest.Mock;
    mockRequest.mockResolvedValueOnce({ data: { id: 'tpl-auto-1', name: 'Standard Industrial LPG Conversion Proposal' } });

    const created = await createProposalTemplate({
      name: 'Standard Industrial LPG Conversion Proposal',
      leadTypeId: 'lt-ind',
      active: true,
    });

    expect(created).toEqual({
      data: { id: 'tpl-auto-1', name: 'Standard Industrial LPG Conversion Proposal' },
    });
    expect(mockRequest).toHaveBeenCalledWith(
      expect.stringContaining('/proposal-templates'),
      expect.objectContaining({ method: 'POST' }),
    );
  });

  test('coerces string-schema numeric inputs to strings on create, update, and calc preview', async () => {
    const mockRequest = request as jest.Mock;
    mockRequest.mockResolvedValue({ data: { id: 'prop-1', version: 1 } });

    await createProposal({
      templateId: 'tpl-1',
      companyName: 'KNR Infra Pvt Ltd',
      installationDays: 45,
      discount: 12,
      cylinderCountOverride: 16,
      vaporiserCountOverride: 2,
      equipment: [
        {
          equipmentTypeId: 'eq-dryer',
          capacity: 160,
          make: '  Ammann  ',
        },
        {
          otherName: 'Backup burner',
          capacity: '',
        },
      ],
    });

    const createCallBody = JSON.parse(mockRequest.mock.calls.at(-1)?.[1]?.body as string);
    expect(createCallBody.installationDays).toBe('45');
    expect(createCallBody.discount).toBe('12');
    expect(createCallBody.cylinderCountOverride).toBe('16');
    expect(createCallBody.vaporiserCountOverride).toBe('2');
    expect(createCallBody.equipment[0]).toEqual({
      equipmentTypeId: 'eq-dryer',
      capacity: '160',
      make: 'Ammann',
    });
    expect(createCallBody.equipment[1]).toEqual({ otherName: 'Backup burner' });

    await updateProposal('prop-1', {
      companyName: 'KNR Infra Pvt Ltd',
      installationDays: 30,
      discount: 0,
      version: 1,
    });
    const updateCallBody = JSON.parse(mockRequest.mock.calls.at(-1)?.[1]?.body as string);
    expect(updateCallBody.installationDays).toBe('30');
    expect(updateCallBody.discount).toBe('0');
    expect(updateCallBody.version).toBe(1);

    await previewProposalCalculation({
      templateId: 'tpl-1',
      companyName: 'KNR Infra Pvt Ltd',
      installationDays: 45,
      discount: 12,
      equipment: [{ equipmentTypeId: 'eq-dryer', capacity: 120 }],
    });
    const previewBody = JSON.parse(mockRequest.mock.calls.at(-1)?.[1]?.body as string);
    expect(previewBody.installationDays).toBe('45');
    expect(previewBody.discount).toBe('12');
    expect(previewBody.equipment[0].capacity).toBe('120');

    expect(
      sanitizeProposalWritePayload({
        companyName: 'Test Co',
        installationDays: 45,
        discount: '  ',
        cylinderCountOverride: undefined,
      }),
    ).toEqual({
      companyName: 'Test Co',
      installationDays: '45',
    });
  });

  test('resolves hyphenated plant-types and equipment-types keys from /leads/form-options', () => {
    const lookups: ProposalLookups = {
      templates: [{ id: 'tpl-1', name: 'Standard', version: 1 }],
      leadOptions: {
        'lead-types': [],
        'lead-sources': [],
        'lead-stages': [],
        'plant-types': [{ id: 'pt-steel', code: 'STEEL', name: 'Steel Re-rolling Mill' }],
        'equipment-types': [{ id: 'eq-reheat', code: 'REHEAT', name: 'Reheating Furnace' }],
        fuels: [{ id: 'fuel-fo', code: 'FO', name: 'Furnace Oil' }],
        units: [{ id: 'unit-tph', code: 'TPH', name: 'TPH' }],
      },
      states: [],
      paymentTerms: [],
      warrantyTerms: [],
      contractTerms: [],
      taxRates: [],
      taskPriorities: [],
      priceBases: [],
      items: [],
      employees: [],
      leads: [],
    };

    const mapped = mapServerLeadToProposalPrefill(
      {
        id: 'lead-steel',
        companyName: 'Sri Sai Rolling Mills',
        plantTypeId: 'pt-steel',
        fuelId: 'fuel-fo',
        dailyConsumption: 2400,
        equipment: [{ equipmentTypeId: 'eq-reheat', capacity: '20', capacityUnitId: 'unit-tph', make: 'Wesman' }],
      } as unknown as ServerLead,
      lookups,
    );

    expect(mapped.industry).toBe('steel');
    expect(mapped.plantTypeId).toBe('pt-steel');
    expect(mapped.equipment[0].eq).toBe('REHEAT');
    expect(mapped.equipment[0].otherName).toBe('Reheating Furnace');
  });

  test('includes backend Zod field errors inside formatProposalApiError output', () => {
    const apiErr = new ApiError('Invalid request fields', 400, 'VALIDATION_ERROR', {
      formErrors: ['Check installation payload'],
      fieldErrors: {
        installationDays: ['Expected string, received number'],
        discount: ['Expected string, received number'],
      },
    });
    const formatted = formatProposalApiError(apiErr);
    expect(formatted).toContain('Invalid request fields');
    expect(formatted).toContain('installationDays: Expected string, received number');
    expect(formatted).toContain('discount: Expected string, received number');
    expect(formatted).toContain('Check installation payload');
  });
});

describe('Vendor compliance document expiry evaluation & PO gate', () => {
  const docTypes = [
    { id: 'dt-peso', name: 'PESO License', mandatory: true, requiresExpiry: true },
    { id: 'dt-iso', name: 'ISO Certificate', mandatory: false, requiresExpiry: true },
  ];

  test('classifies expired, expiring soon (<=30d), valid (>30d), and no-expiry documents', () => {
    const expired = evaluateVendorDocumentExpiry(
      { documentTypeId: 'dt-peso', expiresOn: '2026-05-01' },
      docTypes[0],
      '2026-06-01',
    );
    expect(expired.status).toBe('expired');
    expect(expired.tone).toBe('ter');

    const soon = evaluateVendorDocumentExpiry(
      { documentTypeId: 'dt-iso', expiresOn: '2026-06-20' },
      docTypes[1],
      '2026-06-01',
    );
    expect(soon.status).toBe('expiring_soon');
    expect(soon.daysRemaining).toBe(19);
    expect(soon.tone).toBe('gld');

    const valid = evaluateVendorDocumentExpiry(
      { documentTypeId: 'dt-iso', expiresOn: '2026-12-31' },
      docTypes[1],
      '2026-06-01',
    );
    expect(valid.status).toBe('valid');
    expect(valid.tone).toBe('grn');
  });

  test('blocks PO creation when a mandatory vendor document has expired', () => {
    const res = hasExpiredMandatoryVendorDoc(
      [
        { id: 'd1', fileId: 'f1', documentTypeId: 'dt-iso', expiresOn: '2026-01-01', version: 1 },
        { id: 'd2', fileId: 'f2', documentTypeId: 'dt-peso', expiresOn: '2026-05-10', version: 1 },
      ],
      docTypes,
      '2026-06-01',
    );
    expect(res).toEqual({
      blocked: true,
      docName: 'PESO License',
      expiresOn: '2026-05-10',
    });

    const ok = hasExpiredMandatoryVendorDoc(
      [{ id: 'd1', fileId: 'f1', documentTypeId: 'dt-iso', expiresOn: '2026-01-01', version: 1 }],
      docTypes,
      '2026-06-01',
    );
    expect(ok).toEqual({ blocked: false });
  });
});
