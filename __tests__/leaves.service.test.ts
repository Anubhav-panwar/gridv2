jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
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

import { setCsrfToken } from '../src/lib/api';
import {
  appealLeaveRequest,
  approveCompOffClaim,
  approveLeaveRequest,
  buildApprovalJourney,
  buildLeaveWorkflowNotifications,
  cancelLeaveRequest,
  createCompOffClaim,
  createLeaveRequest,
  estimateWorkingDays,
  getLeaveAppealEligibility,
  keepLeaveRejection,
  notifyLeaveWorkflowEvent,
  reapproveLeaveRequest,
  rejectCompOffClaim,
  rejectLeaveRequest,
  resolveApproverRecipients,
  updateLeaveRequest,
  type LeaveEmployeeLookup,
  type ServerLeaveRequest,
} from '../src/services/leaves';

const jsonRes = (body: unknown, status = 200) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body } as Response);

const employees: LeaveEmployeeLookup[] = [
  { id: 'emp-mem', userId: 'usr-mem', fullName: 'Sneha Verma', roleCode: 'Member', officeId: 'off-hyd', reportingManagerId: 'emp-mgr', active: true },
  { id: 'emp-mgr', userId: 'usr-mgr', fullName: 'Dhiraj Kumar', roleCode: 'Manager', officeId: 'off-hyd', active: true },
  { id: 'emp-adm', userId: 'usr-adm', fullName: 'Rajender Reddy', roleCode: 'Admin', officeId: 'off-hyd', active: true },
];

describe('Leave & Leave Appeals end-to-end service', () => {
  const originalFetch = global.fetch;

  beforeEach(async () => {
    await setCsrfToken('csrf-leave');
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  test('estimates working days excluding Sundays, matching office holidays, and supporting half day', () => {
    const holidays = [
      { id: 'h-1', date: '2026-12-25', name: 'Christmas', officeIds: ['off-hyd'] },
      { id: 'h-2', date: '2026-12-26', name: 'Regional', officeIds: ['off-blr'] },
    ];
    // 2026-12-25 (Fri, HYD holiday), 2026-12-26 (Sat, working for HYD), 2026-12-27 (Sun, off), 2026-12-28 (Mon, working)
    expect(estimateWorkingDays('2026-12-25', '2026-12-28', false, holidays, 'off-hyd')).toBe(2);
    expect(estimateWorkingDays('2026-12-28', '2026-12-28', true, holidays, 'off-hyd')).toBe(0.5);
    expect(estimateWorkingDays('2026-12-27', '2026-12-28', true, holidays, 'off-hyd')).toBe(0); // half day multi-day disallowed
  });

  test('enforces appeal rules: applicant only, 1x limit, and 7-day post-rejection window', () => {
    const baseRejected: ServerLeaveRequest = {
      id: 'lv-1',
      employeeId: 'emp-mem',
      leaveTypeId: 'lt-cl',
      fromDate: '2026-12-28',
      toDate: '2026-12-29',
      days: 2,
      reason: 'Family function',
      status: 'Rejected',
      rejectedDate: '2026-12-20',
      appealCount: 0,
      version: 2,
    };

    expect(getLeaveAppealEligibility(baseRejected, 'emp-mem', '2026-12-27')).toEqual({
      canAppeal: true,
      deadline: '2026-12-27',
    });
    expect(getLeaveAppealEligibility(baseRejected, 'emp-mem', '2026-12-28').canAppeal).toBe(false);
    expect(getLeaveAppealEligibility({ ...baseRejected, appealCount: 1 }, 'emp-mem', '2026-12-22').canAppeal).toBe(false);
    expect(getLeaveAppealEligibility(baseRejected, 'emp-other', '2026-12-22').canAppeal).toBe(false);
  });

  test('resolves reporting manager + admin approvers and builds full appeal journey', () => {
    expect(resolveApproverRecipients('emp-mem', employees)).toEqual(['emp-mgr', 'emp-adm']);

    const appealedLeave: ServerLeaveRequest = {
      id: 'lv-2',
      employeeId: 'emp-mem',
      leaveTypeId: 'lt-cl',
      fromDate: '2026-12-28',
      toDate: '2026-12-28',
      days: 1,
      reason: 'Medical checkup',
      status: 'Re-approved',
      rejectedDate: '2026-12-20',
      appealUsed: true,
      appealCount: 1,
      appealReason: 'Akshay is covering my site visit.',
      attachmentIds: ['file-proof-1'],
      journey: [
        { action: 'reject', by: 'emp-mgr', at: '2026-12-20T10:15:00Z', reason: 'Client demo on same day' },
        { action: 'reapprove', by: 'emp-mgr', at: '2026-12-21T09:30:00Z', note: 'Backup confirmed' },
      ],
      createdAt: '2026-12-19T14:00:00Z',
      updatedAt: '2026-12-21T09:30:00Z',
      version: 4,
    };

    const steps = buildApprovalJourney(appealedLeave, employees);
    expect(steps.map(s => s.action)).toEqual(['applied', 'rejected', 'appeal', 'reapproved']);
    expect(steps[2].attachmentIds).toEqual(['file-proof-1']);
    expect(steps[3].byName).toBe('Dhiraj Kumar');
  });

  test('full Member -> Manager -> Decision -> Appeal -> Re-approve flow with notifications', async () => {
    const calls: Array<{ url: string; method: string; body?: Record<string, unknown> }> = [];
    const fetchMock = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      const s = String(url);
      const parsed = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
      calls.push({ url: s, method: init?.method || 'GET', body: parsed });
      if (s.endsWith('/leave/requests')) {
        return jsonRes({
          data: {
            id: 'lv-flow',
            employeeId: 'emp-mem',
            leaveTypeId: 'lt-cl',
            fromDate: '2026-12-28',
            toDate: '2026-12-29',
            days: 2,
            reason: 'Travel',
            status: 'Pending',
            version: 1,
          },
        }, 201);
      }
      if (s.endsWith('/leave/requests/lv-flow/reject')) {
        return jsonRes({
          data: { id: 'lv-flow', employeeId: 'emp-mem', leaveTypeId: 'lt-cl', fromDate: '2026-12-28', toDate: '2026-12-29', days: 2, reason: 'Travel', status: 'Rejected', rejectedDate: '2026-12-25', version: 2 },
        });
      }
      if (s.endsWith('/leave/requests/lv-flow/appeal')) {
        return jsonRes({
          data: { id: 'lv-flow', employeeId: 'emp-mem', leaveTypeId: 'lt-cl', fromDate: '2026-12-28', toDate: '2026-12-29', days: 2, reason: 'Travel', appealReason: parsed.reason, attachmentIds: parsed.attachmentIds, status: 'Appealed', version: 3 },
        });
      }
      if (s.endsWith('/leave/requests/lv-flow/reapprove')) {
        return jsonRes({
          data: { id: 'lv-flow', employeeId: 'emp-mem', leaveTypeId: 'lt-cl', fromDate: '2026-12-28', toDate: '2026-12-29', days: 2, reason: 'Travel', status: 'Re-approved', version: 4 },
        });
      }
      if (s.endsWith('/leave/requests/lv-flow/approve') || s.endsWith('/keep-rejection') || s.endsWith('/cancel') || s.endsWith('/leave/requests/lv-flow')) {
        return jsonRes({ data: { id: 'lv-flow', version: 5, status: 'Updated' } });
      }
      if (s.endsWith('/reminders')) {
        return jsonRes({ data: { id: 'rem-1' } });
      }
      return jsonRes({ data: {} });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    // 1. Member submits leave & notifies manager/admin
    const created = await createLeaveRequest({
      leaveTypeId: 'lt-cl',
      fromDate: '2026-12-28',
      toDate: '2026-12-29',
      reason: 'Travel',
    });
    const sentApplyNotif = await notifyLeaveWorkflowEvent({
      leave: created,
      event: 'applied',
      actorName: 'Sneha Verma',
      leaveTypeName: 'Casual',
      employees,
    });
    expect(sentApplyNotif).toBe(true);

    // 2. Manager rejects & notifies Member
    const rejected = await rejectLeaveRequest(created.id, created.version, 'Year-end survey conflict');
    expect(rejected.status).toBe('Rejected');
    await notifyLeaveWorkflowEvent({
      leave: rejected,
      event: 'rejected',
      actorName: 'Dhiraj Kumar',
      leaveTypeName: 'Casual',
      employees,
      note: 'Year-end survey conflict',
    });

    // 3. Member appeals with proof file ID & notifies approvers
    const appealed = await appealLeaveRequest(rejected.id, rejected.version, 'Handover approved with Ravi', ['file-99']);
    expect(appealed.status).toBe('Appealed');
    await notifyLeaveWorkflowEvent({
      leave: appealed,
      event: 'appealed',
      actorName: 'Sneha Verma',
      leaveTypeName: 'Casual',
      employees,
    });

    // 4. Manager re-approves & notifies Member
    const reapproved = await reapproveLeaveRequest(appealed.id, appealed.version, 'Approved after handover');
    expect(reapproved.status).toBe('Re-approved');
    await notifyLeaveWorkflowEvent({
      leave: reapproved,
      event: 'reapproved',
      actorName: 'Dhiraj Kumar',
      leaveTypeName: 'Casual',
      employees,
      note: 'Approved after handover',
    });

    const reminderPayloads = calls.filter(c => c.url.endsWith('/reminders')).map(c => c.body!);
    expect(reminderPayloads).toHaveLength(4);
    expect(reminderPayloads[0]).toMatchObject({ entityType: 'leave-requests', entityId: 'lv-flow', recipientIds: ['emp-mgr', 'emp-adm'], channels: ['App'], scheduleType: 'now' });
    expect(reminderPayloads[1]).toMatchObject({ recipientIds: ['emp-mem'] });
    expect(reminderPayloads[2]).toMatchObject({ recipientIds: ['emp-mgr', 'emp-adm'] });
    expect(reminderPayloads[3]).toMatchObject({ recipientIds: ['emp-mem'] });

    // Exercise edit, approve, keep-rejection, cancel API wrappers
    await updateLeaveRequest('lv-flow', { reason: 'Updated', version: 1 });
    await approveLeaveRequest('lv-flow', 1, 'ok');
    await keepLeaveRejection('lv-flow', 2, 'coverage missing');
    await cancelLeaveRequest('lv-flow', 3, 'plans changed');
  });

  test('notification helper degrades safely if /reminders fails and synthesizes deduped alerts', async () => {
    global.fetch = jest.fn(async () => jsonRes({ message: 'Forbidden' }, 403)) as unknown as typeof fetch;

    const sampleLeave: ServerLeaveRequest = {
      id: 'lv-10',
      employeeId: 'emp-mem',
      leaveTypeId: 'lt-cl',
      fromDate: '2026-12-28',
      toDate: '2026-12-28',
      days: 1,
      reason: 'Doctor',
      status: 'Appealed',
      appealReason: 'Afternoon ok',
      version: 2,
    };

    // Never throws even on 403
    const sent = await notifyLeaveWorkflowEvent({
      leave: sampleLeave,
      event: 'appealed',
      actorName: 'Sneha Verma',
      leaveTypeName: 'Casual',
      employees,
    });
    expect(sent).toBe(false);

    // Manager sees Appealed request alert when no matching /notifications record exists
    const mgrAlerts = buildLeaveWorkflowNotifications({
      leaves: [sampleLeave],
      existingNotifications: [],
      user: { id: 'usr-mgr', employeeId: 'emp-mgr', email: null, displayName: 'Dhiraj Kumar', role: { key: 'MANAGER', name: 'Manager' } },
      isManager: true,
      leaveTypes: [{ id: 'lt-cl', name: 'Casual' }],
      employees,
    });
    expect(mgrAlerts).toHaveLength(1);
    expect(mgrAlerts[0]).toMatchObject({ leaveId: 'lv-10', tone: 'appeal' });

    // Dedupes cleanly once backend notification exists
    const deduped = buildLeaveWorkflowNotifications({
      leaves: [sampleLeave],
      existingNotifications: [{ id: 'n-1', entityType: 'leave-requests', entityId: 'lv-10', message: 'Sneha appealed rejected Casual' }],
      user: { id: 'usr-mgr', employeeId: 'emp-mgr', email: null, displayName: 'Dhiraj Kumar', role: { key: 'MANAGER', name: 'Manager' } },
      isManager: true,
      leaveTypes: [{ id: 'lt-cl', name: 'Casual' }],
      employees,
    });
    expect(deduped).toHaveLength(0);
  });

  test('comp-off claim creation, approval, and rejection hit expected endpoints', async () => {
    const calls: Array<{ url: string; body?: Record<string, unknown> }> = [];
    global.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(url),
        body: init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
      });
      return jsonRes({ data: { id: 'co-1', workedDate: '2026-12-27', hoursWorked: 8, status: 'Pending', version: 1 } });
    }) as unknown as typeof fetch;

    await createCompOffClaim({ workedDate: '2026-12-27', hoursWorked: 8, reason: 'Sunday burner commissioning' });
    await approveCompOffClaim('co-1', 1, 1, 'Verified');
    await rejectCompOffClaim('co-1', 2, 'Hours not logged');

    expect(calls[0].url).toContain('/comp-off/claims');
    expect(calls[0].body).toMatchObject({ workedDate: '2026-12-27', hoursWorked: 8 });
    expect(calls[1].url).toContain('/comp-off/claims/co-1/approve');
    expect(calls[1].body).toMatchObject({ creditDays: '1', version: 1 });
    expect(calls[2].url).toContain('/comp-off/claims/co-1/reject');
    expect(calls[2].body).toMatchObject({ reason: 'Hours not logged', version: 2 });
  });

  test('getLeaveLookups falls back to /today leaveTypes when /masters/leave-types returns 403 for non-admin users', async () => {
    const { getLeaveLookups } = await import('../src/services/leaves');
    global.fetch = jest.fn(async (url: RequestInfo | URL) => {
      const s = String(url);
      if (s.includes('/masters/leave-types')) {
        return jsonRes({ error: { message: 'Forbidden' } }, 403);
      }
      if (s.includes('/today')) {
        return jsonRes({
          data: {
            leaveTypes: [
              { id: 'lt-cl', code: 'CL', name: 'Casual Leave', balanceTracked: true },
              { id: 'lt-sl', code: 'SL', name: 'Sick Leave', balanceTracked: true },
            ],
            employees: [{ id: 'emp-1', fullName: 'J D' }],
          },
        });
      }
      return jsonRes({ data: [] });
    }) as unknown as typeof fetch;

    const lookups = await getLeaveLookups();
    expect(lookups.leaveTypes).toHaveLength(2);
    expect(lookups.leaveTypes[0]).toMatchObject({ id: 'lt-cl', name: 'Casual Leave' });
    expect(lookups.employees).toHaveLength(1);
  });

  test('getLeaveLookups falls back to /leave/balances and reports diagnostic when both masters and today fail', async () => {
    const { getLeaveLookups } = await import('../src/services/leaves');
    global.fetch = jest.fn(async (url: RequestInfo | URL) => {
      const s = String(url);
      if (s.includes('/masters/leave-types') || s.includes('/today')) {
        return jsonRes({ error: { message: 'Forbidden' } }, 403);
      }
      if (s.includes('/leave/balances')) {
        return jsonRes({
          data: [
            { leaveTypeId: 'lt-1', entitlement: 6, carryForward: 0, credit: 0, used: 1, remaining: 5 },
          ],
        });
      }
      return jsonRes({ data: [] });
    }) as unknown as typeof fetch;

    const lookups = await getLeaveLookups(undefined, 'emp-1');
    expect(lookups.leaveTypes).toHaveLength(1);
    expect(lookups.leaveTypes[0].id).toBe('lt-1');

    // When all return empty/403, diagnostic explains why
    global.fetch = jest.fn(async (url: RequestInfo | URL) => {
      const s = String(url);
      if (s.includes('/masters/leave-types') || s.includes('/today')) {
        return jsonRes({ error: { message: 'Forbidden' } }, 403);
      }
      return jsonRes({ data: [] });
    }) as unknown as typeof fetch;
    const emptyLookups = await getLeaveLookups(undefined, 'emp-1');
    expect(emptyLookups.leaveTypes).toHaveLength(0);
    expect(emptyLookups.leaveTypesDiagnostic).toContain('Masters: 403');
    expect(emptyLookups.leaveTypesDiagnostic).toContain('Today: 403');
  });
});
