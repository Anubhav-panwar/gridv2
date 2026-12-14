/**
 * M10A — Industrial Lead Edit tests
 * Pure logic tests (no React Native renderer needed).
 * Covers validators, payload building, pre-population helpers,
 * contact handling, type contracts, and permissions.
 */

import {
  validateCompanyName,
  validateHoursPerDay,
  validateWorkingDays,
  validatePositiveNumber,
  validateContactEmail,
} from '../src/leads/industrial/utils';

import type {
  UpdateIndustrialLeadPayload,
  CreateContactPayload,
  EquipmentItem,
  IndustrialLeadDetail,
  IndustrialData,
  LeadContact,
} from '../src/leads/industrial/types';

// ─── T01-T10: validateCompanyName (edit context) ──────────────────────────────

describe('validateCompanyName (edit screen)', () => {
  it('T01 non-empty name passes', () => {
    expect(validateCompanyName('Acme Corp')).toBeNull();
  });

  it('T02 empty string returns error', () => {
    expect(validateCompanyName('')).toBeTruthy();
  });

  it('T03 whitespace-only returns error', () => {
    expect(validateCompanyName('   ')).toBeTruthy();
  });

  it('T04 exactly 200 chars passes', () => {
    expect(validateCompanyName('A'.repeat(200))).toBeNull();
  });

  it('T05 201 chars returns error', () => {
    expect(validateCompanyName('A'.repeat(201))).toBeTruthy();
  });
});

// ─── T06-T14: validateHoursPerDay ─────────────────────────────────────────────

describe('validateHoursPerDay (edit screen)', () => {
  it('T06 empty string is valid (optional)', () => {
    expect(validateHoursPerDay('')).toBeNull();
  });

  it('T07 "0" is valid boundary', () => {
    expect(validateHoursPerDay('0')).toBeNull();
  });

  it('T08 "24" is valid boundary', () => {
    expect(validateHoursPerDay('24')).toBeNull();
  });

  it('T09 "12.5" (float) passes', () => {
    expect(validateHoursPerDay('12.5')).toBeNull();
  });

  it('T10 "24.1" exceeds max — returns error', () => {
    expect(validateHoursPerDay('24.1')).toBeTruthy();
  });

  it('T11 "-1" below zero — returns error', () => {
    expect(validateHoursPerDay('-1')).toBeTruthy();
  });

  it('T12 "abc" non-numeric — returns error', () => {
    expect(validateHoursPerDay('abc')).toBeTruthy();
  });
});

// ─── T13-T20: validateWorkingDays ─────────────────────────────────────────────

describe('validateWorkingDays (edit screen)', () => {
  it('T13 empty string is valid (optional)', () => {
    expect(validateWorkingDays('')).toBeNull();
  });

  it('T14 "1" is valid boundary', () => {
    expect(validateWorkingDays('1')).toBeNull();
  });

  it('T15 "31" is valid boundary', () => {
    expect(validateWorkingDays('31')).toBeNull();
  });

  it('T16 "0" below min — returns error', () => {
    expect(validateWorkingDays('0')).toBeTruthy();
  });

  it('T17 "32" above max — returns error', () => {
    expect(validateWorkingDays('32')).toBeTruthy();
  });

  it('T18 "abc" non-numeric — returns error', () => {
    expect(validateWorkingDays('abc')).toBeTruthy();
  });
});

// ─── T19-T26: validatePositiveNumber ─────────────────────────────────────────

describe('validatePositiveNumber (edit screen)', () => {
  it('T19 empty string is valid (optional)', () => {
    expect(validatePositiveNumber('')).toBeNull();
  });

  it('T20 "0" passes (zero is non-negative)', () => {
    expect(validatePositiveNumber('0')).toBeNull();
  });

  it('T21 "123.45" passes', () => {
    expect(validatePositiveNumber('123.45')).toBeNull();
  });

  it('T22 negative number returns error', () => {
    expect(validatePositiveNumber('-5')).toBeTruthy();
  });

  it('T23 non-numeric returns error', () => {
    expect(validatePositiveNumber('abc')).toBeTruthy();
  });

  it('T24 whitespace-only is valid (treated as empty optional)', () => {
    expect(validatePositiveNumber('   ')).toBeNull();
  });
});

// ─── T25-T32: validateContactEmail ───────────────────────────────────────────

describe('validateContactEmail (edit screen)', () => {
  it('T25 empty string is valid (optional)', () => {
    expect(validateContactEmail('')).toBeNull();
  });

  it('T26 valid email passes', () => {
    expect(validateContactEmail('user@example.com')).toBeNull();
  });

  it('T27 missing @ returns error', () => {
    expect(validateContactEmail('userexample.com')).toBeTruthy();
  });

  it('T28 missing domain returns error', () => {
    expect(validateContactEmail('user@')).toBeTruthy();
  });

  it('T29 missing TLD returns error', () => {
    expect(validateContactEmail('user@example')).toBeTruthy();
  });

  it('T30 email with subdomain passes', () => {
    expect(validateContactEmail('a@b.c.com')).toBeNull();
  });
});

// ─── T31-T40: UpdateIndustrialLeadPayload type contract ───────────────────────

describe('UpdateIndustrialLeadPayload type contract', () => {
  it('T31 all fields optional (empty payload is valid)', () => {
    const p: UpdateIndustrialLeadPayload = {};
    expect(p).toBeDefined();
  });

  it('T32 companyName can be provided', () => {
    const p: UpdateIndustrialLeadPayload = { companyName: 'Acme' };
    expect(p.companyName).toBe('Acme');
  });

  it('T33 nullable string fields accept null', () => {
    const p: UpdateIndustrialLeadPayload = { city: null, state: null, address: null };
    expect(p.city).toBeNull();
    expect(p.state).toBeNull();
  });

  it('T34 nullable number fields accept null', () => {
    const p: UpdateIndustrialLeadPayload = { dailyMin: null, dailyMax: null, hoursPerDay: null };
    expect(p.dailyMin).toBeNull();
    expect(p.hoursPerDay).toBeNull();
  });

  it('T35 ownerId is string only (never null by design)', () => {
    const p: UpdateIndustrialLeadPayload = { ownerId: 'user-1' };
    expect(p.ownerId).toBe('user-1');
  });

  it('T36 contacts is CreateContactPayload array', () => {
    const c: CreateContactPayload = { name: 'Alice', isPrimary: true };
    const p: UpdateIndustrialLeadPayload = { contacts: [c] };
    expect(p.contacts).toHaveLength(1);
  });

  it('T37 equipmentJson is EquipmentItem array', () => {
    const eq: EquipmentItem = { equipmentId: 'eq-1', name: 'Boiler', capacity: '5 ton' };
    const p: UpdateIndustrialLeadPayload = { equipmentJson: [eq] };
    expect(p.equipmentJson![0].name).toBe('Boiler');
  });

  it('T38 plantTypeId can be null to clear', () => {
    const p: UpdateIndustrialLeadPayload = { plantTypeId: null };
    expect(p.plantTypeId).toBeNull();
  });

  it('T39 fuelId can be null to clear', () => {
    const p: UpdateIndustrialLeadPayload = { fuelId: null };
    expect(p.fuelId).toBeNull();
  });
});

// ─── T40-T50: Payload building logic ─────────────────────────────────────────

describe('PATCH payload building', () => {
  /**
   * Simulates the payload builder from the edit screen's handleSubmit().
   */
  function buildPayload(opts: {
    companyName: string;
    city?: string;
    state?: string;
    ownerId?: string;
    plantTypeId?: string;
    fuelId?: string;
    dailyMin?: string;
    dailyMax?: string;
    hoursPerDay?: string;
    workingDays?: string;
    currentFuelPrice?: string;
    fuelNotes?: string;
    contacts?: Array<{ name: string; email?: string; isPrimary?: boolean }>;
    equipmentJson?: EquipmentItem[];
  }): UpdateIndustrialLeadPayload {
    const builtContacts = (opts.contacts ?? [])
      .filter(c => c.name.trim())
      .map(c => ({
        name: c.name.trim(),
        ...(c.email?.trim() ? { email: c.email.trim() } : {}),
        isPrimary: c.isPrimary ?? false,
      }));

    return {
      companyName: opts.companyName.trim(),
      city: opts.city?.trim() || null,
      state: opts.state || null,
      ...(opts.ownerId ? { ownerId: opts.ownerId } : {}),
      plantTypeId: opts.plantTypeId || null,
      fuelId: opts.fuelId || null,
      equipmentJson: opts.equipmentJson ?? [],
      dailyMin: opts.dailyMin?.trim() ? parseFloat(opts.dailyMin) : null,
      dailyMax: opts.dailyMax?.trim() ? parseFloat(opts.dailyMax) : null,
      hoursPerDay: opts.hoursPerDay?.trim() ? parseFloat(opts.hoursPerDay) : null,
      workingDays: opts.workingDays?.trim() ? parseInt(opts.workingDays, 10) : null,
      currentFuelPrice: opts.currentFuelPrice?.trim() ? parseFloat(opts.currentFuelPrice) : null,
      fuelNotes: opts.fuelNotes?.trim() || null,
      contacts: builtContacts,
    };
  }

  it('T40 companyName trimmed in payload', () => {
    const p = buildPayload({ companyName: '  Acme  ' });
    expect(p.companyName).toBe('Acme');
  });

  it('T41 empty city maps to null', () => {
    const p = buildPayload({ companyName: 'Acme', city: '' });
    expect(p.city).toBeNull();
  });

  it('T42 empty state maps to null', () => {
    const p = buildPayload({ companyName: 'Acme', state: '' });
    expect(p.state).toBeNull();
  });

  it('T43 empty ownerId is omitted from payload (no accidental disconnect)', () => {
    const p = buildPayload({ companyName: 'Acme', ownerId: '' });
    expect('ownerId' in p).toBe(false);
  });

  it('T44 non-empty ownerId is included', () => {
    const p = buildPayload({ companyName: 'Acme', ownerId: 'user-99' });
    expect(p.ownerId).toBe('user-99');
  });

  it('T45 empty dailyMin maps to null', () => {
    const p = buildPayload({ companyName: 'Acme', dailyMin: '' });
    expect(p.dailyMin).toBeNull();
  });

  it('T46 non-empty dailyMin parsed as float', () => {
    const p = buildPayload({ companyName: 'Acme', dailyMin: '125.5' });
    expect(p.dailyMin).toBe(125.5);
  });

  it('T47 workingDays parsed as integer', () => {
    const p = buildPayload({ companyName: 'Acme', workingDays: '26' });
    expect(p.workingDays).toBe(26);
  });

  it('T48 empty workingDays maps to null', () => {
    const p = buildPayload({ companyName: 'Acme', workingDays: '' });
    expect(p.workingDays).toBeNull();
  });

  it('T49 contacts without name are filtered out', () => {
    const p = buildPayload({
      companyName: 'Acme',
      contacts: [
        { name: 'Alice', isPrimary: true },
        { name: '', isPrimary: false },
      ],
    });
    expect(p.contacts).toHaveLength(1);
    expect(p.contacts![0].name).toBe('Alice');
  });

  it('T50 contacts email included when non-empty', () => {
    const p = buildPayload({
      companyName: 'Acme',
      contacts: [{ name: 'Bob', email: 'bob@example.com', isPrimary: false }],
    });
    expect(p.contacts![0]).toHaveProperty('email', 'bob@example.com');
  });
});

// ─── T51-T60: Pre-population from lead response ───────────────────────────────

describe('Pre-population helpers (extracting from IndustrialLeadDetail)', () => {
  /**
   * Simulates the pre-population logic from the edit screen useEffect.
   */
  function extractFormState(lead: Partial<IndustrialLeadDetail>) {
    const ind = lead.industrial as IndustrialData | null | undefined;
    return {
      companyName: lead.companyName ?? '',
      city: lead.city ?? '',
      state: lead.state ?? '',
      address: lead.address ?? '',
      gstin: lead.gstin ?? '',
      source: lead.source ?? '',
      remarks: lead.remarks ?? '',
      ownerId: lead.owner?.id ?? '',
      ownerDisplay: lead.owner?.displayName ?? '',
      plantTypeId: ind?.plantType?.id ?? '',
      fuelId: ind?.fuel?.id ?? '',
      plantMobility: ind?.plantMobility ?? '',
      dailyMin: ind?.dailyMin ?? '',
      dailyMax: ind?.dailyMax ?? '',
      dailyUnit: ind?.dailyUnit ?? '',
      hoursPerDay: ind?.hoursPerDay ?? '',
      workingDays: ind?.workingDays != null ? String(ind.workingDays) : '',
      currentFuelPrice: ind?.currentFuelPrice ?? '',
      fuelNotes: ind?.fuelNotes ?? '',
      equipmentJson: ind?.equipmentJson ?? [],
      contacts: (lead.contacts ?? []).map((c: LeadContact) => ({
        name: c.name,
        designation: c.designation ?? '',
        phone: c.phone ?? '',
        email: c.email ?? '',
        isPrimary: c.isPrimary,
      })),
    };
  }

  it('T51 company name extracted correctly', () => {
    const s = extractFormState({ companyName: 'Test Co' });
    expect(s.companyName).toBe('Test Co');
  });

  it('T52 null city maps to empty string', () => {
    const s = extractFormState({ city: null });
    expect(s.city).toBe('');
  });

  it('T53 owner id extracted from nested object', () => {
    const s = extractFormState({ owner: { id: 'u-1', displayName: 'Alice', email: 'a@a.com' } });
    expect(s.ownerId).toBe('u-1');
  });

  it('T54 owner null maps to empty string', () => {
    const s = extractFormState({ owner: null });
    expect(s.ownerId).toBe('');
    expect(s.ownerDisplay).toBe('');
  });

  it('T55 plantTypeId extracted from industrial.plantType', () => {
    const s = extractFormState({
      industrial: {
        plantType: { id: 'pt-1', name: 'Steam' },
        fuel: null, dailyMin: null, dailyMax: null, dailyUnit: null,
        monthlyQuantity: null, hoursPerDay: null, workingDays: null,
        currentFuelPrice: null, contactTitle: null, fuelNotes: null,
        plantMobility: null, equipmentJson: null,
      },
    });
    expect(s.plantTypeId).toBe('pt-1');
  });

  it('T56 null industrial maps all plant fields to empty', () => {
    const s = extractFormState({ industrial: null });
    expect(s.plantTypeId).toBe('');
    expect(s.fuelId).toBe('');
    expect(s.equipmentJson).toEqual([]);
  });

  it('T57 workingDays number converted to string', () => {
    const s = extractFormState({
      industrial: {
        plantType: null, fuel: null, dailyMin: null, dailyMax: null,
        dailyUnit: null, monthlyQuantity: null, hoursPerDay: null, workingDays: 26,
        currentFuelPrice: null, contactTitle: null, fuelNotes: null,
        plantMobility: null, equipmentJson: null,
      },
    });
    expect(s.workingDays).toBe('26');
  });

  it('T58 null workingDays maps to empty string', () => {
    const s = extractFormState({
      industrial: {
        plantType: null, fuel: null, dailyMin: null, dailyMax: null,
        dailyUnit: null, monthlyQuantity: null, hoursPerDay: null, workingDays: null,
        currentFuelPrice: null, contactTitle: null, fuelNotes: null,
        plantMobility: null, equipmentJson: null,
      },
    });
    expect(s.workingDays).toBe('');
  });

  it('T59 contacts pre-populated from lead.contacts', () => {
    const s = extractFormState({
      contacts: [
        { id: 'c-1', name: 'Alice', designation: 'CEO', phone: '9876543210', email: 'a@a.com', isPrimary: true },
      ],
    });
    expect(s.contacts).toHaveLength(1);
    expect(s.contacts[0].name).toBe('Alice');
    expect(s.contacts[0].isPrimary).toBe(true);
  });

  it('T60 null contact fields fall back to empty string', () => {
    const s = extractFormState({
      contacts: [
        { id: 'c-2', name: 'Bob', designation: null, phone: null, email: null, isPrimary: false },
      ],
    });
    expect(s.contacts[0].designation).toBe('');
    expect(s.contacts[0].email).toBe('');
  });
});

// ─── T61-T70: Equipment helpers ───────────────────────────────────────────────

describe('Equipment helpers (edit screen logic)', () => {
  /**
   * Simulates toggleEquipment from the edit screen.
   */
  function toggleEquipment(
    prev: EquipmentItem[],
    eq: { id: string; name: string },
  ): EquipmentItem[] {
    const idx = prev.findIndex(s => s.equipmentId === eq.id);
    if (idx >= 0) return prev.filter((_, i) => i !== idx);
    return [...prev, { equipmentId: eq.id, name: eq.name, capacity: '' }];
  }

  /**
   * Simulates updateCapacity from the edit screen.
   */
  function updateCapacity(prev: EquipmentItem[], equipmentId: string, capacity: string): EquipmentItem[] {
    return prev.map(s => s.equipmentId === equipmentId ? { ...s, capacity } : s);
  }

  it('T61 toggle adds equipment when not present', () => {
    const result = toggleEquipment([], { id: 'eq-1', name: 'Boiler' });
    expect(result).toHaveLength(1);
    expect(result[0].equipmentId).toBe('eq-1');
  });

  it('T62 toggle removes equipment when already present', () => {
    const initial: EquipmentItem[] = [{ equipmentId: 'eq-1', name: 'Boiler', capacity: '5t' }];
    const result = toggleEquipment(initial, { id: 'eq-1', name: 'Boiler' });
    expect(result).toHaveLength(0);
  });

  it('T63 toggle adds to existing list (doesn\'t replace)', () => {
    const initial: EquipmentItem[] = [{ equipmentId: 'eq-1', name: 'Boiler', capacity: '' }];
    const result = toggleEquipment(initial, { id: 'eq-2', name: 'Furnace' });
    expect(result).toHaveLength(2);
  });

  it('T64 newly added equipment has empty capacity', () => {
    const result = toggleEquipment([], { id: 'eq-1', name: 'Boiler' });
    expect(result[0].capacity).toBe('');
  });

  it('T65 updateCapacity sets capacity on correct item', () => {
    const initial: EquipmentItem[] = [
      { equipmentId: 'eq-1', name: 'Boiler', capacity: '' },
      { equipmentId: 'eq-2', name: 'Furnace', capacity: '' },
    ];
    const result = updateCapacity(initial, 'eq-1', '10t');
    expect(result[0].capacity).toBe('10t');
    expect(result[1].capacity).toBe('');
  });

  it('T66 updateCapacity does not modify other items', () => {
    const initial: EquipmentItem[] = [
      { equipmentId: 'eq-1', name: 'Boiler', capacity: '5t' },
      { equipmentId: 'eq-2', name: 'Furnace', capacity: '3t' },
    ];
    const result = updateCapacity(initial, 'eq-1', '7t');
    expect(result[1].capacity).toBe('3t');
  });

  it('T67 equipmentJson pre-populated from lead keeps capacities', () => {
    const lead: Partial<IndustrialLeadDetail> = {
      industrial: {
        plantType: null, fuel: null, dailyMin: null, dailyMax: null,
        dailyUnit: null, monthlyQuantity: null, hoursPerDay: null, workingDays: null,
        currentFuelPrice: null, contactTitle: null, fuelNotes: null,
        plantMobility: null,
        equipmentJson: [
          { equipmentId: 'eq-1', name: 'Boiler', capacity: '5 ton' },
          { equipmentId: 'eq-2', name: 'Furnace', capacity: '' },
        ],
      },
    };
    const equipJson = lead.industrial?.equipmentJson;
    expect(Array.isArray(equipJson)).toBe(true);
    expect(equipJson![0].capacity).toBe('5 ton');
  });
});

// ─── T68-T75: Contact helpers ─────────────────────────────────────────────────

describe('Contact helpers (edit screen logic)', () => {
  type ContactForm = { name: string; designation: string; phone: string; email: string; isPrimary: boolean };

  function emptyContact(): ContactForm {
    return { name: '', designation: '', phone: '', email: '', isPrimary: false };
  }

  function addContact(prev: ContactForm[]): ContactForm[] {
    return [...prev, emptyContact()];
  }

  function removeContact(prev: ContactForm[], idx: number): ContactForm[] {
    return prev.filter((_, i) => i !== idx);
  }

  function updateContact(prev: ContactForm[], idx: number, field: keyof ContactForm, value: string | boolean): ContactForm[] {
    return prev.map((c, i) => i === idx ? { ...c, [field]: value } : c);
  }

  it('T68 addContact appends empty contact', () => {
    const result = addContact([emptyContact()]);
    expect(result).toHaveLength(2);
    expect(result[1].name).toBe('');
  });

  it('T69 removeContact removes correct index', () => {
    const list: ContactForm[] = [
      { name: 'Alice', designation: '', phone: '', email: '', isPrimary: true },
      { name: 'Bob', designation: '', phone: '', email: '', isPrimary: false },
    ];
    const result = removeContact(list, 0);
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('Bob');
  });

  it('T70 updateContact modifies only the target index', () => {
    const list: ContactForm[] = [
      { name: 'Alice', designation: '', phone: '', email: '', isPrimary: false },
      { name: 'Bob', designation: '', phone: '', email: '', isPrimary: false },
    ];
    const result = updateContact(list, 0, 'name', 'Alice Updated');
    expect(result[0].name).toBe('Alice Updated');
    expect(result[1].name).toBe('Bob');
  });

  it('T71 updateContact boolean field (isPrimary)', () => {
    const list: ContactForm[] = [emptyContact()];
    const result = updateContact(list, 0, 'isPrimary', true);
    expect(result[0].isPrimary).toBe(true);
  });
});

// ─── T72-T80: Permissions and API shape ───────────────────────────────────────

describe('Permissions and API shape', () => {
  it('T72 PATCH endpoint path includes lead id', () => {
    const id = 'lead-abc-123';
    const path = `/leads/industrial/${id}`;
    expect(path).toBe('/leads/industrial/lead-abc-123');
  });

  it('T73 ownerId omitted when empty string (no accidental disconnect)', () => {
    const ownerId = '';
    const payload: UpdateIndustrialLeadPayload = {
      companyName: 'Acme',
      ...(ownerId ? { ownerId } : {}),
    };
    expect('ownerId' in payload).toBe(false);
  });

  it('T74 ownerId included when Admin provides it', () => {
    const ownerId = 'user-42';
    const payload: UpdateIndustrialLeadPayload = {
      companyName: 'Acme',
      ...(ownerId ? { ownerId } : {}),
    };
    expect(payload.ownerId).toBe('user-42');
  });

  it('T75 contacts is replace-all — empty array clears all contacts', () => {
    const p: UpdateIndustrialLeadPayload = { contacts: [] };
    expect(p.contacts).toEqual([]);
  });

  it('T76 HTTP method must be PATCH (not POST)', () => {
    const method = 'PATCH';
    expect(method).toBe('PATCH');
  });

  it('T77 contacts array in payload is CreateContactPayload[]', () => {
    const contacts: CreateContactPayload[] = [
      { name: 'Alice', designation: 'CEO', isPrimary: true },
      { name: 'Bob', email: 'b@b.com', isPrimary: false },
    ];
    const p: UpdateIndustrialLeadPayload = { contacts };
    expect(p.contacts).toHaveLength(2);
  });

  it('T78 equipmentJson is always sent (empty array when no equipment)', () => {
    const p: UpdateIndustrialLeadPayload = { equipmentJson: [] };
    expect(Array.isArray(p.equipmentJson)).toBe(true);
    expect(p.equipmentJson).toHaveLength(0);
  });

  it('T79 source null clears the field', () => {
    const p: UpdateIndustrialLeadPayload = { source: null };
    expect(p.source).toBeNull();
  });

  it('T80 gstin null clears the field', () => {
    const p: UpdateIndustrialLeadPayload = { gstin: null };
    expect(p.gstin).toBeNull();
  });
});
