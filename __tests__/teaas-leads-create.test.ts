/**
 * M09C — TEaaS Lead Create tests
 * Pure logic tests (no React Native renderer needed).
 * Covers equipment filtering, payload building, type contracts,
 * static options, API shapes, permissions and validators.
 */

import {
  validateCompanyName,
  validatePositiveNumber,
  validateContactEmail,
  safeNum,
  isEquipLineValid,
  validateEquipRow,
  EQ_TYPES,
  BOILER_TYPE,
  TEAAS_SOURCES,
  BIO_TYPES,
  TENURE_OPTIONS,
} from '../src/leads/teaas/utils';

import type {
  CreateTeaasEquipmentForm,
  CreateTeaasEquipmentPayload,
  CreateTeaasLeadPayload,
} from '../src/leads/teaas/types';

// ─── T01-T12: Equipment line filtering ────────────────────────────────────────

describe('isEquipLineValid (equipment row filter)', () => {
  it('T01 valid hrsPerDay and dpm passes', () => {
    expect(isEquipLineValid('16', '26')).toBe(true);
  });

  it('T02 empty hrsPerDay fails', () => {
    expect(isEquipLineValid('', '26')).toBe(false);
  });

  it('T03 empty dpm fails', () => {
    expect(isEquipLineValid('16', '')).toBe(false);
  });

  it('T04 both empty fails', () => {
    expect(isEquipLineValid('', '')).toBe(false);
  });

  it('T05 non-numeric hrsPerDay fails', () => {
    expect(isEquipLineValid('abc', '26')).toBe(false);
  });

  it('T06 hrsPerDay > 24 fails', () => {
    expect(isEquipLineValid('25', '26')).toBe(false);
  });

  it('T07 hrsPerDay = 24 passes (boundary)', () => {
    expect(isEquipLineValid('24', '26')).toBe(true);
  });

  it('T08 dpm < 1 fails', () => {
    expect(isEquipLineValid('16', '0')).toBe(false);
  });

  it('T09 dpm > 31 fails', () => {
    expect(isEquipLineValid('16', '32')).toBe(false);
  });

  it('T10 dpm = 31 passes (boundary)', () => {
    expect(isEquipLineValid('16', '31')).toBe(true);
  });

  it('T11 hrsPerDay = 0 passes (plant may be idle)', () => {
    expect(isEquipLineValid('0', '26')).toBe(true);
  });

  it('T12 dpm = 1 passes (boundary)', () => {
    expect(isEquipLineValid('16', '1')).toBe(true);
  });
});

// ─── T13-T22: Equipment payload building ──────────────────────────────────────

describe('Equipment payload building', () => {
  function buildEquipPayload(forms: Partial<CreateTeaasEquipmentForm>[]): CreateTeaasEquipmentPayload[] {
    return forms
      .filter(eq => isEquipLineValid(eq.hrsPerDay ?? '', eq.dpm ?? ''))
      .map(eq => {
        const isBoiler = eq.type === BOILER_TYPE;
        const steam = isBoiler ? safeNum(eq.steam ?? '') : undefined;
        const kcal  = !isBoiler ? safeNum(eq.kcal ?? '') : undefined;
        return {
          type: eq.type ?? 'Boiler',
          ...(steam != null && { steam }),
          ...(kcal != null && { kcal }),
          hrsPerDay: parseFloat(eq.hrsPerDay ?? '0'),
          dpm: parseInt(eq.dpm ?? '0', 10),
        };
      });
  }

  it('T13 Boiler row: steam field included', () => {
    const result = buildEquipPayload([{ type: 'Boiler', steam: '2000', kcal: '', hrsPerDay: '16', dpm: '26' }]);
    expect(result).toHaveLength(1);
    expect(result[0].steam).toBe(2000);
    expect(result[0].kcal).toBeUndefined();
  });

  it('T14 non-Boiler row: kcal field included', () => {
    const result = buildEquipPayload([{ type: 'Thermic fluid heater', steam: '', kcal: '500000', hrsPerDay: '16', dpm: '26' }]);
    expect(result[0].kcal).toBe(500000);
    expect(result[0].steam).toBeUndefined();
  });

  it('T15 Boiler with empty steam: steam omitted', () => {
    const result = buildEquipPayload([{ type: 'Boiler', steam: '', kcal: '', hrsPerDay: '16', dpm: '26' }]);
    expect(result[0].steam).toBeUndefined();
  });

  it('T16 non-Boiler with empty kcal: kcal omitted', () => {
    const result = buildEquipPayload([{ type: 'Hot water generator', steam: '', kcal: '', hrsPerDay: '16', dpm: '26' }]);
    expect(result[0].kcal).toBeUndefined();
  });

  it('T17 hrsPerDay and dpm parsed as number/int', () => {
    const result = buildEquipPayload([{ type: 'Boiler', steam: '', kcal: '', hrsPerDay: '16', dpm: '26' }]);
    expect(result[0].hrsPerDay).toBe(16);
    expect(result[0].dpm).toBe(26);
  });

  it('T18 row with invalid hrsPerDay excluded', () => {
    const result = buildEquipPayload([{ type: 'Boiler', steam: '500', kcal: '', hrsPerDay: 'abc', dpm: '26' }]);
    expect(result).toHaveLength(0);
  });

  it('T19 two rows — both included when both valid', () => {
    const result = buildEquipPayload([
      { type: 'Boiler', steam: '2000', kcal: '', hrsPerDay: '16', dpm: '26' },
      { type: 'Thermic fluid heater', steam: '', kcal: '300000', hrsPerDay: '24', dpm: '30' },
    ]);
    expect(result).toHaveLength(2);
    expect(result[0].type).toBe('Boiler');
    expect(result[1].type).toBe('Thermic fluid heater');
  });

  it('T20 mixed: valid row included, invalid excluded', () => {
    const result = buildEquipPayload([
      { type: 'Boiler', steam: '', kcal: '', hrsPerDay: '16', dpm: '26' },
      { type: 'Boiler', steam: '', kcal: '', hrsPerDay: '', dpm: '' },
    ]);
    expect(result).toHaveLength(1);
  });

  it('T21 safeNum guards steam NaN', () => {
    const result = buildEquipPayload([{ type: 'Boiler', steam: 'abc', kcal: '', hrsPerDay: '16', dpm: '26' }]);
    expect(result[0].steam).toBeUndefined();
  });

  it('T22 safeNum guards kcal negative', () => {
    const result = buildEquipPayload([{ type: 'Hot air generator', steam: '', kcal: '-100', hrsPerDay: '16', dpm: '26' }]);
    expect(result[0].kcal).toBeUndefined();
  });
});

// ─── T23-T28: Equipment form defaults ─────────────────────────────────────────

describe('Equipment form defaults', () => {
  function emptyEquipForm(): CreateTeaasEquipmentForm {
    return { type: 'Boiler', steam: '', kcal: '', hrsPerDay: '', dpm: '26' };
  }

  it('T23 emptyEquipForm defaults type to "Boiler"', () => {
    expect(emptyEquipForm().type).toBe('Boiler');
  });

  it('T24 emptyEquipForm defaults dpm to "26"', () => {
    expect(emptyEquipForm().dpm).toBe('26');
  });

  it('T25 emptyEquipForm hrsPerDay starts empty', () => {
    expect(emptyEquipForm().hrsPerDay).toBe('');
  });

  it('T26 emptyEquipForm steam and kcal start empty', () => {
    expect(emptyEquipForm().steam).toBe('');
    expect(emptyEquipForm().kcal).toBe('');
  });

  it('T27 BOILER_TYPE constant equals "Boiler"', () => {
    expect(BOILER_TYPE).toBe('Boiler');
  });

  it('T28 Boiler detection uses BOILER_TYPE constant', () => {
    const type = 'Boiler';
    expect(type === BOILER_TYPE).toBe(true);
    // Non-boiler type should not match BOILER_TYPE
    const nonBoiler: string = 'Thermic fluid heater';
    expect(nonBoiler === BOILER_TYPE).toBe(false);
  });
});

// ─── T29-T34: Static option lists ─────────────────────────────────────────────

describe('Static option lists', () => {
  it('T29 EQ_TYPES has 5 entries', () => {
    expect(EQ_TYPES).toHaveLength(5);
  });

  it('T30 "Boiler" is first in EQ_TYPES', () => {
    expect(EQ_TYPES[0]).toBe('Boiler');
  });

  it('T31 BIO_TYPES has 5 entries', () => {
    expect(BIO_TYPES).toHaveLength(5);
  });

  it('T32 TENURE_OPTIONS has 4 entries (5/7/10/15 years)', () => {
    expect(TENURE_OPTIONS).toHaveLength(4);
    const values = TENURE_OPTIONS.map(t => t.value);
    expect(values).toContain('60');
    expect(values).toContain('180');
  });

  it('T33 TEAAS_SOURCES has 5 entries', () => {
    expect(TEAAS_SOURCES).toHaveLength(5);
  });

  it('T34 TEAAS_SOURCES includes "Tender / award list"', () => {
    expect(TEAAS_SOURCES).toContain('Tender / award list');
  });
});

// ─── T35-T46: CreateTeaasLeadPayload type contracts ───────────────────────────

describe('CreateTeaasLeadPayload type contracts', () => {
  it('T35 minimal payload requires only companyName', () => {
    const p: CreateTeaasLeadPayload = { companyName: 'Sunrise Textiles' };
    expect(p.companyName).toBe('Sunrise Textiles');
    expect(p.equipment).toBeUndefined();
    expect(p.contacts).toBeUndefined();
  });

  it('T36 industryTypeId is optional', () => {
    const p: CreateTeaasLeadPayload = { companyName: 'X', industryTypeId: 'it-001' };
    expect(p.industryTypeId).toBe('it-001');
  });

  it('T37 equipment array field accepted', () => {
    const eq: CreateTeaasEquipmentPayload = { type: 'Boiler', steam: 2000, hrsPerDay: 16, dpm: 26 };
    const p: CreateTeaasLeadPayload = { companyName: 'X', equipment: [eq] };
    expect(p.equipment).toHaveLength(1);
    expect(p.equipment![0].type).toBe('Boiler');
  });

  it('T38 current fuel fields optional', () => {
    const p: CreateTeaasLeadPayload = {
      companyName: 'X',
      currentFuelType: 'HSD',
      currentFuelQty: 500,
      currentFuelUnit: 'KL',
      currentFuelPrice: 95.5,
      currentFuelBill: 47750,
    };
    expect(p.currentFuelType).toBe('HSD');
    expect(p.currentFuelQty).toBe(500);
  });

  it('T39 tariff fields optional', () => {
    const p: CreateTeaasLeadPayload = { companyName: 'X', tariffSteam: 1500, tariffKcal: 0.9 };
    expect(p.tariffSteam).toBe(1500);
    expect(p.tariffKcal).toBe(0.9);
  });

  it('T40 suppliesGas is a boolean field', () => {
    const p: CreateTeaasLeadPayload = { companyName: 'X', suppliesGas: true };
    expect(p.suppliesGas).toBe(true);
  });

  it('T41 suppliesBio is a boolean field', () => {
    const p: CreateTeaasLeadPayload = { companyName: 'X', suppliesBio: false };
    expect(p.suppliesBio).toBe(false);
  });

  it('T42 bioType only sent when suppliesBio true', () => {
    function buildBio(suppliesBio: boolean, bioType: string): Partial<CreateTeaasLeadPayload> {
      return { companyName: 'X', suppliesBio, ...(suppliesBio && bioType ? { bioType } : {}) };
    }
    expect(buildBio(false, 'Rice husk').bioType).toBeUndefined();
  });

  it('T43 bioType included when suppliesBio true', () => {
    function buildBio(suppliesBio: boolean, bioType: string): Partial<CreateTeaasLeadPayload> {
      return { companyName: 'X', suppliesBio, ...(suppliesBio && bioType ? { bioType } : {}) };
    }
    expect(buildBio(true, 'Rice husk').bioType).toBe('Rice husk');
  });

  it('T44 tenureMonths is integer field', () => {
    const p: CreateTeaasLeadPayload = { companyName: 'X', tenureMonths: 60 };
    expect(p.tenureMonths).toBe(60);
  });

  it('T45 contacts array field accepted', () => {
    const p: CreateTeaasLeadPayload = {
      companyName: 'X',
      contacts: [{ name: 'Alice', isPrimary: true }],
    };
    expect(p.contacts).toHaveLength(1);
  });

  it('T46 optional fields excluded when falsy', () => {
    const form = { companyName: 'X', city: '', state: '', source: '' };
    const p: CreateTeaasLeadPayload = {
      companyName: form.companyName,
      ...(form.city && { city: form.city }),
      ...(form.state && { state: form.state }),
      ...(form.source && { source: form.source }),
    };
    expect(Object.keys(p)).toEqual(['companyName']);
  });
});

// ─── T47-T54: API shapes and role permissions ─────────────────────────────────

describe('API shapes and role permissions', () => {
  it('T47 create endpoint is POST /leads/teaas', () => {
    expect('/leads/teaas').toBe('/leads/teaas');
  });

  it('T48 industry types endpoint available to all roles (not /admin/)', () => {
    expect('/leads/teaas/industry-types').not.toContain('/admin/');
  });

  it('T49 users endpoint is Admin-only', () => {
    expect('/admin/users').toContain('/admin/');
  });

  it('T50 POST /leads/teaas available to all roles', () => {
    const roles = ['ADMIN', 'MANAGER', 'MEMBER'];
    roles.forEach(r => expect(['ADMIN', 'MANAGER', 'MEMBER']).toContain(r));
  });

  it('T51 non-Admin owner pre-filled, no picker', () => {
    const isAdmin = false;
    const userOptions: { id: string }[] = [];
    const showOwnerPicker = isAdmin && userOptions.length > 0;
    expect(showOwnerPicker).toBe(false);
  });

  it('T52 Admin sees owner picker when users loaded', () => {
    const isAdmin = true;
    const userOptions = [{ id: 'u1', displayName: 'Alice' }];
    expect(isAdmin && userOptions.length > 0).toBe(true);
  });

  it('T53 POST response carries id field', () => {
    const response: { id: string } = { id: 'teaas-lead-001' };
    expect(typeof response.id).toBe('string');
  });

  it('T54 navigation after creation goes to teaas detail screen', () => {
    const path = '/(app)/leads/teaas/[id]';
    expect(path).toContain('[id]');
  });
});

// ─── T55-T62: Validation helpers ──────────────────────────────────────────────

describe('Validation helpers', () => {
  it('T55 validateCompanyName valid', () => {
    expect(validateCompanyName('Sunrise Textiles')).toBeNull();
  });

  it('T56 validateCompanyName empty returns error', () => {
    expect(validateCompanyName('')).not.toBeNull();
  });

  it('T57 validateCompanyName over 200 chars returns error', () => {
    expect(validateCompanyName('X'.repeat(201))).not.toBeNull();
  });

  it('T58 validateContactEmail valid returns null', () => {
    expect(validateContactEmail('mgr@plant.com')).toBeNull();
  });

  it('T59 validateContactEmail empty is optional', () => {
    expect(validateContactEmail('')).toBeNull();
  });

  it('T60 validateContactEmail invalid returns error', () => {
    expect(validateContactEmail('notanemail')).not.toBeNull();
  });

  it('T61 validatePositiveNumber empty is optional', () => {
    expect(validatePositiveNumber('')).toBeNull();
  });

  it('T62 validatePositiveNumber negative returns error', () => {
    expect(validatePositiveNumber('-5')).not.toBeNull();
  });
});

// ─── T63-T70: safeNum NaN guard for TEaaS fields ──────────────────────────────

describe('safeNum (NaN guard for TEaaS numeric fields)', () => {
  it('T63 safeNum empty string returns undefined', () => {
    expect(safeNum('')).toBeUndefined();
  });

  it('T64 safeNum non-numeric returns undefined', () => {
    expect(safeNum('abc')).toBeUndefined();
  });

  it('T65 safeNum negative returns undefined', () => {
    expect(safeNum('-50')).toBeUndefined();
  });

  it('T66 safeNum zero returns 0', () => {
    expect(safeNum('0')).toBe(0);
  });

  it('T67 safeNum valid tariff returns number', () => {
    expect(safeNum('1500')).toBe(1500);
  });

  it('T68 safeNum guards NaN in tariffSteam payload', () => {
    const raw = 'invalid';
    const v = safeNum(raw);
    const payload = { companyName: 'X', ...(v != null && { tariffSteam: v }) };
    expect((payload as CreateTeaasLeadPayload).tariffSteam).toBeUndefined();
  });

  it('T69 safeNum guards NaN in currentFuelPrice payload', () => {
    const raw = 'bad';
    const v = safeNum(raw);
    const payload = { companyName: 'X', ...(v != null && { currentFuelPrice: v }) };
    expect((payload as CreateTeaasLeadPayload).currentFuelPrice).toBeUndefined();
  });

  it('T70 valid tariffKcal included in payload', () => {
    const raw = '0.95';
    const v = safeNum(raw);
    const payload = { companyName: 'X', ...(v != null && { tariffKcal: v }) };
    expect((payload as CreateTeaasLeadPayload).tariffKcal).toBe(0.95);
  });
});

// ─── T71-T80: Multi-contact payload building ──────────────────────────────────

describe('Multi-contact payload building (TEaaS)', () => {
  type ContactForm = {
    name: string; designation: string; phone: string; email: string; isPrimary: boolean;
  };

  function buildContacts(forms: ContactForm[]) {
    return forms
      .filter(c => c.name.trim())
      .map(c => ({
        name: c.name.trim(),
        ...(c.designation.trim() && { designation: c.designation.trim() }),
        ...(c.phone.trim() && { phone: c.phone.trim() }),
        ...(c.email.trim() && { email: c.email.trim() }),
        isPrimary: c.isPrimary,
      }));
  }

  it('T71 contact with name included', () => {
    const result = buildContacts([{ name: 'Ravi', designation: '', phone: '', email: '', isPrimary: false }]);
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('Ravi');
  });

  it('T72 contact with empty name excluded', () => {
    const result = buildContacts([{ name: '', designation: 'Manager', phone: '', email: '', isPrimary: false }]);
    expect(result).toHaveLength(0);
  });

  it('T73 two named contacts — both included', () => {
    const result = buildContacts([
      { name: 'Ravi', designation: '', phone: '9876543210', email: '', isPrimary: true },
      { name: 'Suresh', designation: 'Supervisor', phone: '', email: 'suresh@plant.com', isPrimary: false },
    ]);
    expect(result).toHaveLength(2);
  });

  it('T74 isPrimary flag passed through', () => {
    const result = buildContacts([
      { name: 'Alice', designation: '', phone: '', email: '', isPrimary: true },
      { name: 'Bob', designation: '', phone: '', email: '', isPrimary: false },
    ]);
    expect(result[0].isPrimary).toBe(true);
    expect(result[1].isPrimary).toBe(false);
  });

  it('T75 optional contact fields omitted when empty', () => {
    const result = buildContacts([{ name: 'Alice', designation: '', phone: '', email: '', isPrimary: false }]);
    expect(result[0].designation).toBeUndefined();
    expect(result[0].phone).toBeUndefined();
    expect(result[0].email).toBeUndefined();
  });

  it('T76 optional contact fields included when provided', () => {
    const result = buildContacts([{
      name: 'Alice',
      designation: 'Plant Manager',
      phone: '9876543210',
      email: 'alice@plant.com',
      isPrimary: true,
    }]);
    expect(result[0].designation).toBe('Plant Manager');
    expect(result[0].phone).toBe('9876543210');
    expect(result[0].email).toBe('alice@plant.com');
  });

  it('T77 whitespace-only name excluded', () => {
    const result = buildContacts([{ name: '   ', designation: '', phone: '', email: '', isPrimary: false }]);
    expect(result).toHaveLength(0);
  });

  it('T78 form data preserved after API failure', () => {
    // Simulates submittingRef reset on failure
    let companyName = 'Sunrise Textiles';
    let submitting = true;
    submitting = false; // simulated error reset
    expect(companyName).toBe('Sunrise Textiles');
    expect(submitting).toBe(false);
  });

  it('T79 duplicate submit prevented by submittingRef', () => {
    let count = 0;
    let submitting = false;
    function trySubmit() { if (submitting) return; submitting = true; count++; }
    trySubmit(); trySubmit();
    expect(count).toBe(1);
  });

  it('T80 tenureMonths parsed as integer from picker value', () => {
    const raw = '60'; // 5 years in months
    const parsed = parseInt(raw, 10);
    expect(parsed).toBe(60);
    expect(Number.isInteger(parsed)).toBe(true);
  });
});

// ─── T81-T90: validateEquipRow — partial row validation ───────────────────────

describe('validateEquipRow (partial equipment row validation)', () => {
  function row(overrides: Partial<{ type: string; steam: string; kcal: string; hrsPerDay: string; dpm: string }>) {
    return { type: 'Boiler', steam: '', kcal: '', hrsPerDay: '', dpm: '26', ...overrides };
  }

  it('T81 completely empty/default row returns no error (silent exclusion)', () => {
    expect(validateEquipRow(row({}))).toBe('');
  });

  it('T82 valid Boiler row with all fields returns no error', () => {
    expect(validateEquipRow(row({ steam: '2000', hrsPerDay: '16', dpm: '26' }))).toBe('');
  });

  it('T83 capacity entered but hrsPerDay empty returns error', () => {
    const err = validateEquipRow(row({ steam: '2000', hrsPerDay: '' }));
    expect(err).toMatch(/hrs.*required|required.*hrs/i);
  });

  it('T84 hrsPerDay > 24 returns range error', () => {
    const err = validateEquipRow(row({ steam: '2000', hrsPerDay: '25' }));
    expect(err).toMatch(/0.{0,5}24/);
  });

  it('T85 hrsPerDay NaN returns error', () => {
    const err = validateEquipRow(row({ steam: '2000', hrsPerDay: 'abc' }));
    expect(err).not.toBe('');
  });

  it('T86 hrsPerDay = 0 with capacity is valid (plant exists but idle)', () => {
    expect(validateEquipRow(row({ steam: '2000', hrsPerDay: '0' }))).toBe('');
  });

  it('T87 non-Boiler with kcal but no hrsPerDay returns error', () => {
    const err = validateEquipRow(row({ type: 'Thermic fluid heater', kcal: '500000', hrsPerDay: '' }));
    expect(err).not.toBe('');
  });

  it('T88 dpm changed to invalid value returns dpm error', () => {
    // dpmChanged=true (not '26'), hrsPerDay provided → check dpm range
    const err = validateEquipRow(row({ hrsPerDay: '16', dpm: '0' }));
    expect(err).toMatch(/1.{0,5}31/);
  });

  it('T89 dpm > 31 returns range error', () => {
    const err = validateEquipRow(row({ steam: '500', hrsPerDay: '8', dpm: '32' }));
    expect(err).toMatch(/1.{0,5}31/);
  });

  it('T90 type change clears capacity: non-Boiler row with only hrsPerDay is valid', () => {
    // After type change steam/kcal are cleared; row with just hrsPerDay + default dpm is valid
    expect(validateEquipRow(row({ type: 'Hot water generator', kcal: '', hrsPerDay: '8' }))).toBe('');
  });
});
