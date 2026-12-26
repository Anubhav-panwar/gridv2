import { request } from '../src/lib/api';
import {
  Role,
  canOpenRoute,
  canViewSystemActivity,
  hasModuleAccess,
} from '../src/auth/roles';
import {
  SIX_ACCESS_LEVELS,
  classifyGrantLevel,
  computeLateCutoff,
  formatActivityModuleLabel,
  formatShiftDuration,
  grantForAccessLevel,
  sanitizeActivityChanges,
  validateOfficeDraft,
} from '../src/services/admin';
import { listTrash, permanentlyDelete, restoreFromTrash } from '../src/services/files';
import { createPlantEquipmentMapping } from '../src/services/masters';
import {
  recalculatePriorityRules,
  updateFollowUpRule,
  updatePriceBasis,
  updatePriorityRule,
} from '../src/services/priceBases';
import {
  commitLeadsImport,
  exportLeadsFile,
  previewLeadsImport,
} from '../src/services/leads';
import type { ModulePermission } from '../src/services/auth';

jest.mock('../src/lib/api', () => ({
  API_BASE: 'https://gridv2api.clearenergy.ai/api/v1',
  getBearerTokenSync: () => 'tok-test',
  request: jest.fn(),
}));

const mockedRequest = request as jest.MockedFunction<typeof request>;

beforeEach(() => {
  mockedRequest.mockReset();
  mockedRequest.mockResolvedValue({ data: {} } as never);
});

describe('Phase 1 Role Gating & Custom Role Page Visibility', () => {
  const customPerms: ModulePermission[] = [
    { moduleCode: 'today', scope: 'own', actions: ['read'] },
    { moduleCode: 'leads', scope: 'own', actions: ['read', 'write'] },
    { moduleCode: 'vendors', scope: 'none', actions: [] },
    { moduleCode: 'reports', scope: 'team', actions: ['read', 'export'] },
    { moduleCode: 'activity', scope: 'all', actions: ['read'] }, // missing approve
  ];

  it('hides pages where scope is none or permission is missing for non-Admin', () => {
    expect(canOpenRoute(customPerms, Role.MEMBER, 'leads')).toBe(true);
    expect(canOpenRoute(customPerms, Role.MEMBER, 'reports')).toBe(true);
    expect(canOpenRoute(customPerms, Role.MEMBER, 'vendors')).toBe(false);
    expect(canOpenRoute(customPerms, Role.MEMBER, 'offices')).toBe(false);
    expect(canOpenRoute(customPerms, Role.MEMBER, 'settings')).toBe(false);
    expect(canOpenRoute(customPerms, Role.MEMBER, 'masters')).toBe(false);
  });

  it('allows Admin across all modules, settings, offices, and activity', () => {
    expect(canOpenRoute([], Role.ADMIN, 'vendors')).toBe(true);
    expect(canOpenRoute([], Role.ADMIN, 'offices')).toBe(true);
    expect(canOpenRoute([], Role.ADMIN, 'settings')).toBe(true);
    expect(canOpenRoute([], Role.ADMIN, 'activity')).toBe(true);
    expect(canOpenRoute([], Role.ADMIN, 'trash')).toBe(true);
  });

  it('requires both read and approve actions for non-Admin System Activity access', () => {
    expect(canViewSystemActivity(customPerms, Role.MEMBER)).toBe(false);
    const granted: ModulePermission[] = [
      { moduleCode: 'activity', scope: 'all', actions: ['read', 'approve'] },
    ];
    expect(canViewSystemActivity(granted, Role.MANAGER)).toBe(true);
    expect(canOpenRoute(granted, Role.MANAGER, 'activity')).toBe(true);
    expect(hasModuleAccess(granted, Role.MANAGER, 'activity', 'read')).toBe(true);
  });
});

describe('Admin 6 Access Levels, Offices, Timings & Activity Helpers', () => {
  it('defines 6 standard access levels and round-trips module grants', () => {
    expect(SIX_ACCESS_LEVELS).toHaveLength(6);
    const noneGrant = grantForAccessLevel('vendors', 'none');
    expect(noneGrant).toEqual({ moduleCode: 'vendors', scope: 'none', actions: [] });
    expect(classifyGrantLevel(noneGrant)).toBe('none');

    const ownView = grantForAccessLevel('leads', 'own_read');
    expect(classifyGrantLevel(ownView)).toBe('own_read');

    const ownEdit = grantForAccessLevel('leads', 'own_edit');
    expect(classifyGrantLevel(ownEdit)).toBe('own_edit');

    const teamEdit = grantForAccessLevel('tasks', 'team_edit');
    expect(classifyGrantLevel(teamEdit)).toBe('team_edit');

    const allView = grantForAccessLevel('reports', 'all_read');
    expect(classifyGrantLevel(allView)).toBe('all_read');

    const allFull = grantForAccessLevel('leads', 'all_full');
    expect(classifyGrantLevel(allFull)).toBe('all_full');
  });

  it('validates office drafts including coordinates and geofence radius bounds', () => {
    expect(validateOfficeDraft({ name: '' })).toMatch(/name is required/i);
    expect(validateOfficeDraft({ name: 'HQ', geofenceRadiusMetres: '10' })).toMatch(/20 and 50,000/);
    expect(validateOfficeDraft({ name: 'HQ', latitude: '17.44', longitude: '' })).toMatch(/both latitude and longitude/i);
    expect(
      validateOfficeDraft({
        name: 'Hyderabad HQ',
        geofenceRadiusMetres: '200',
        latitude: '17.4486',
        longitude: '78.3908',
      }),
    ).toBeNull();
  });

  it('calculates reporting late cutoff and overnight shift durations accurately', () => {
    expect(computeLateCutoff('09:30', 15)).toBe('09:45');
    expect(computeLateCutoff('23:50', 20)).toBe('00:10');
    expect(formatShiftDuration('09:30', '18:30')).toBe('9h 00m');
    expect(formatShiftDuration('22:00', '06:00')).toBe('8h 00m');
  });

  it('sanitizes sensitive keys in audit diffs and formats module labels', () => {
    const cleaned = sanitizeActivityChanges({
      companyName: 'SLMI Infra',
      internalNetOffPerKg: 2.1,
      monthlyMargin: 50000,
      passwordHash: 'secret',
      token: 'abc',
      nested: { bankAccount: '1234', stage: 'Proposal' },
    }) as Record<string, unknown>;
    expect(cleaned.companyName).toBe('SLMI Infra');
    expect(cleaned.internalNetOffPerKg).toBeUndefined();
    expect(cleaned.monthlyMargin).toBeUndefined();
    expect(cleaned.passwordHash).toBeUndefined();
    expect(cleaned.token).toBeUndefined();
    expect((cleaned.nested as Record<string, unknown>).bankAccount).toBeUndefined();
    expect((cleaned.nested as Record<string, unknown>).stage).toBe('Proposal');
    expect(formatActivityModuleLabel('priority-rules')).toBe('Priority');
  });
});

describe('Admin Trash, Masters, Priority & Leads Import/Export API wiring', () => {
  it('calls backend /trash endpoints cleanly with /permanent for purge', async () => {
    await listTrash('leads', 2);
    expect(mockedRequest.mock.calls[0]?.[0]).toBe('/trash?page=2&pageSize=50&entityType=leads');

    await restoreFromTrash('rec-1', 4);
    expect(mockedRequest.mock.calls[1]?.[0]).toBe('/trash/rec-1/restore');
    expect(mockedRequest.mock.calls[1]?.[1]?.body).toBe(JSON.stringify({ version: 4 }));

    await permanentlyDelete('rec-1', 4);
    expect(mockedRequest.mock.calls[2]?.[0]).toBe('/trash/rec-1/permanent?version=4');
    expect(mockedRequest.mock.calls[2]?.[1]?.method).toBe('DELETE');
  });

  it('wires Masters plant-equipment mapping and Priority recalculation endpoints', async () => {
    await createPlantEquipmentMapping({ plantTypeId: 'pt-1', equipmentTypeId: 'eq-1', sortOrder: 3 });
    expect(mockedRequest.mock.calls[0]?.[0]).toBe('/masters/plant-equipment-mappings');

    await updatePriorityRule('pr-1', 2, { highThreshold: 75, mediumThreshold: 50 });
    expect(mockedRequest.mock.calls[1]?.[0]).toBe('/priority-rules/pr-1');

    await updateFollowUpRule('st-1', { intervalDays: 5, version: 1 });
    expect(mockedRequest.mock.calls[2]?.[0]).toBe('/follow-up-rules/st-1');
    expect(mockedRequest.mock.calls[2]?.[1]?.method).toBe('PUT');

    await recalculatePriorityRules({ leadTypeId: 'lt-ind' });
    expect(mockedRequest.mock.calls[3]?.[0]).toBe('/priority-rules/recalculate');

    await updatePriceBasis('pb-1', 2, { effectiveFrom: '2026-12-01', effectiveUntil: '2026-12-31', lpgPricePerKg: 81 });
    expect(mockedRequest.mock.calls[4]?.[0]).toBe('/price-bases/pb-1');
    expect(mockedRequest.mock.calls[4]?.[1]?.method).toBe('PATCH');
  });

  it('wires Leads export and Excel/CSV import preview + commit', async () => {
    await exportLeadsFile({ format: 'csv', filters: { leadTypeId: 'lt-1' }, sortBy: 'score', sortOrder: 'desc' });
    expect(mockedRequest.mock.calls[0]?.[0]).toBe('/leads/export');

    await previewLeadsImport({ fileId: 'file-1', defaultLeadTypeId: 'lt-1' });
    expect(mockedRequest.mock.calls[1]?.[0]).toBe('/leads/import/preview');

    await commitLeadsImport({ previewId: 'prev-1', duplicateStrategy: 'skip' });
    expect(mockedRequest.mock.calls[2]?.[0]).toBe('/leads/import/commit');
  });
});
