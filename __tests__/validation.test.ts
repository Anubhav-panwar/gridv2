import {
  isValidEmail,
  isValidGstin,
  isValidHsn,
  isValidIsoDate,
  isValidPan,
  isValidPhone,
  validateAnnouncementCompose,
  validateDateRange,
  validateIndustrialStep1,
  validateIndustrialStep2,
  validateItemRequestInput,
  validateProposalAllSteps,
  validateProposalStepInput,
  validateTimeRange,
  validateVendorStep1Input,
  validateVendorStep2Input,
} from '../src/utils/validation';

describe('V101 mockup field validations', () => {
  test('validates primitive GSTIN, PAN, HSN, email, phone, date and time formats', () => {
    expect(isValidGstin('36AABCV1234A1Z5')).toBe(true);
    expect(isValidGstin('INVALID')).toBe(false);
    expect(isValidPan('AAPFS1234A')).toBe(true);
    expect(isValidPan('1234')).toBe(false);
    expect(isValidHsn('84213990')).toBe(true);
    expect(isValidHsn('84213')).toBe(false);
    expect(isValidEmail('sales@clearenergy.in')).toBe(true);
    expect(isValidEmail('bad-email')).toBe(false);
    expect(isValidPhone('+91 98765 43210')).toBe(true);
    expect(isValidPhone('12345')).toBe(false);
    expect(isValidIsoDate('2026-12-25')).toBe(true);
    expect(isValidIsoDate('2026-02-31')).toBe(false);
    expect(validateDateRange('2026-12-10', '2026-12-01')).toContain('earlier');
    expect(validateDateRange('2025-01-01', '2026-12-01', 366)).toContain('366');
    expect(validateTimeRange('18:30', '09:30')).toContain('later');
    expect(validateTimeRange('09:30', '18:30')).toBeNull();
  });

  test('validates Industrial Lead steps 1 & 2 per V101 mockups', () => {
    expect(
      validateIndustrialStep1({
        company: '',
        plantSelected: true,
        requirePhoneOrEmail: true,
        phone: '9876543210',
      }),
    ).toContain('Company');
    expect(
      validateIndustrialStep1({
        company: 'Acme Steels',
        plantSelected: true,
        isOtherPlant: true,
        otherPlant: '',
        requirePhoneOrEmail: true,
        phone: '9876543210',
      }),
    ).toContain('plant type');
    expect(
      validateIndustrialStep1({
        company: 'Acme Steels',
        plantSelected: true,
        requirePhoneOrEmail: true,
        phone: '',
        email: '',
      }),
    ).toContain('mobile number or an email');
    expect(
      validateIndustrialStep2({
        fuelSelected: true,
        hours: '25',
      }),
    ).toContain('between 1 and 24');
    expect(
      validateIndustrialStep2({
        fuelSelected: true,
        hours: '10',
        dailyUse: '100',
        monthlyUse: '4000',
      }),
    ).toContain('> 31');
  });

  test('validates Proposal Builder step rules & full validation', () => {
    expect(
      validateProposalStepInput(0, { company: '', fuel: 'LDO', hours: 10, dailyL: 5000, monthlyL: 150000 }),
    ).toContain('company name');
    expect(
      validateProposalStepInput(2, { company: 'KNR', fuel: 'LDO', hours: 10, dailyL: 1000, monthlyL: 35000 }),
    ).toContain('35.0 days');
    expect(
      validateProposalAllSteps({ company: 'KNR', fuel: 'LDO', hours: 10, dailyL: 5000, monthlyL: 130000 }),
    ).toBeNull();
  });

  test('validates Vendor steps, New Item requests, and Announcements compose', () => {
    expect(validateVendorStep1Input({ name: 'Balaji Gas', hasCategory: false })).toContain('Category');
    expect(validateVendorStep1Input({ name: 'Balaji Gas', hasCategory: true, pan: 'BAD' })).toContain('PAN');
    expect(validateVendorStep2Input({ email: 'not-email' })).toContain('email');
    expect(
      validateItemRequestInput({
        name: 'Gas filter',
        hasCategory: true,
        hasSubcategory: true,
        hasUnit: true,
        cost: 0,
      }),
    ).toContain('Cost');
    expect(
      validateItemRequestInput({
        name: 'Gas filter',
        hasCategory: true,
        hasSubcategory: true,
        hasUnit: true,
        cost: 4150,
        hsn: '84',
      }),
    ).toContain('HSN');
    expect(
      validateAnnouncementCompose({
        title: 'Safety drill',
        body: '4 PM',
        audienceType: 'roles',
        roleIds: [],
        officeIds: [],
        userIds: [],
        channels: ['App'],
        mode: 'now',
      }),
    ).toContain('role');
    expect(
      validateAnnouncementCompose({
        title: 'Safety drill',
        body: '4 PM',
        audienceType: 'all',
        roleIds: [],
        officeIds: [],
        userIds: [],
        channels: [],
        mode: 'now',
      }),
    ).toContain('channel');
  });
});
