jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

import {
  computePeopleAttendanceKpis,
  computePersonAssessment,
  enrichDirectoryEmployees,
  fetchPeopleDirectoryBundle,
  fetchPersonProfileBundle,
  filterDirectoryEntries,
  sortDirectoryEntries,
  updateEmployeeProfile,
} from '../src/services/directory';
import { setBearerToken, setCsrfToken } from '../src/lib/api';

const okJson = (body: unknown, status = 200) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as Response;

beforeEach(async () => {
  jest.clearAllMocks();
  await setBearerToken('tok-test');
  await setCsrfToken('csrf-test');
});

describe('People Directory & Profile Reconciliation', () => {
  const roles = [
    { id: 'r-admin', code: 'Admin', name: 'Admin' },
    { id: 'r-mgr', code: 'Manager', name: 'Manager' },
    { id: 'r-mem', code: 'Member', name: 'Member' },
  ];
  const offices = [
    { id: 'off-1', name: 'Head office · LB Nagar', city: 'Hyderabad', timezone: 'Asia/Kolkata' },
    { id: 'off-2', name: 'Pune branch', city: 'Pune', timezone: 'Asia/Kolkata' },
  ];
  const departments = [{ id: 'dep-sales', name: 'Sales' }];
  const designations = [
    { id: 'des-mgr', name: 'Sales Manager' },
    { id: 'des-fse', name: 'Field Sales Engineer' },
  ];
  const employees = [
    {
      id: 'emp-mgr',
      fullName: 'Priya',
      workEmail: 'priya@clearenergy.ai',
      phone: '+91 90000 10004',
      roleId: 'r-mgr',
      officeId: 'off-1',
      departmentId: 'dep-sales',
      designationId: 'des-mgr',
      active: true,
      version: 2,
    },
    {
      id: 'emp-1',
      fullName: 'Sneha Verma',
      workEmail: 'sneha@clearenergy.ai',
      phone: '+91 90000 10005',
      roleId: 'r-mem',
      officeId: 'off-1',
      departmentId: 'dep-sales',
      designationId: 'des-fse',
      reportingManagerId: 'emp-mgr',
      baseLocation: 'Hyderabad, Telangana',
      active: true,
      version: 3,
    },
    {
      id: 'emp-2',
      fullName: 'Amit Patil',
      workEmail: 'amit@clearenergy.ai',
      roleId: 'r-mem',
      officeId: 'off-2',
      designationId: 'des-fse',
      reportingManagerId: 'emp-mgr',
      active: true,
      version: 1,
    },
  ];

  test('enrichDirectoryEmployees resolves hierarchy, attendance, KPIs, and filters', () => {
    const entries = enrichDirectoryEmployees({
      employees,
      roles,
      offices,
      departments,
      designations,
      attendance: [
        { employeeId: 'emp-mgr', date: '2026-12-25', status: 'present', checkInAt: '2026-12-25T03:45:00Z' },
        { employeeId: 'emp-1', date: '2026-12-25', status: 'late', lateMinutes: 18, checkInAt: '2026-12-25T04:33:00Z' },
        { employeeId: 'emp-2', date: '2026-12-25', status: 'absent' },
      ],
      leaveRequests: [],
      timezone: 'Asia/Kolkata',
    });

    expect(entries).toHaveLength(3);
    const priya = entries.find(e => e.id === 'emp-mgr')!;
    const sneha = entries.find(e => e.id === 'emp-1')!;
    const amit = entries.find(e => e.id === 'emp-2')!;

    expect(priya.directReportsCount).toBe(2);
    expect(priya.role.bucket).toBe('Manager');
    expect(sneha.managerName).toBe('Priya');
    expect(sneha.attendance.key).toBe('late');
    expect(sneha.attendance.label).toBe('Late · 18m');
    expect(amit.attendance.key).toBe('absent');

    const kpis = computePeopleAttendanceKpis(entries);
    expect(kpis).toEqual({ checkedIn: 2, late: 1, leave: 0, absent: 1, total: 3 });

    expect(
      filterDirectoryEntries(entries, { tab: 'dir', officeId: 'off-2' }).map(e => e.id),
    ).toEqual(['emp-2']);
    expect(
      filterDirectoryEntries(entries, { tab: 'att', attFilter: 'in' }).map(e => e.id),
    ).toEqual(['emp-mgr', 'emp-1']);
    expect(
      filterDirectoryEntries(entries, { tab: 'dir', query: 'Priya', roleFilter: 'Member' }).map(e => e.id),
    ).toEqual(['emp-2', 'emp-1']);
  });

  test('computePersonAssessment matches Leads, LQI, Tasks, Visits, and Attendance 1:1', () => {
    const assessment = computePersonAssessment({
      employeeIds: ['emp-1', 'user-1'],
      leads: [
        {
          id: 'L1',
          companyName: 'K2 Infragen Ltd',
          leadTypeId: 'lt-ind',
          sourceId: 's1',
          stageId: 'st-won',
          ownerId: 'emp-1',
          score: 90,
          calculation: { lpgKgPerMonth: 120000, monthlySavings: 4000000 },
          version: 1,
        },
        {
          id: 'L2',
          companyName: 'Deccan Alloys',
          leadTypeId: 'lt-ind',
          sourceId: 's1',
          stageId: 'st-open',
          ownerId: 'emp-1',
          followUpDate: '2026-12-20', // overdue vs 2026-12-25
          score: 70,
          calculation: { monthlySavings: 500000 },
          version: 1,
        },
        {
          id: 'L3',
          companyName: 'Metro Bakery',
          leadTypeId: 'lt-ind',
          sourceId: 's1',
          stageId: 'st-lost',
          ownerId: 'emp-1',
          score: 50,
          version: 1,
        },
        {
          id: 'L-OTHER',
          companyName: 'Other Rep Lead',
          leadTypeId: 'lt-ind',
          sourceId: 's1',
          stageId: 'st-open',
          ownerId: 'emp-2',
          score: 20,
          version: 1,
        },
      ],
      tasks: [
        { id: 'T1', title: 'Send BOQ', status: 'done', priorityId: 'p1', dueDate: '2026-12-24', assigneeIds: ['emp-1'], version: 1 },
        { id: 'T2', title: 'Survey report', status: 'todo', priorityId: 'p1', dueDate: '2026-12-24', assigneeIds: ['emp-1'], version: 1 },
        { id: 'T3', title: 'Follow up call', status: 'prog', priorityId: 'p2', dueDate: '2026-12-28', ownerId: 'emp-1', assigneeIds: [], version: 1 },
        { id: 'T-OTHER', title: 'Not mine', status: 'todo', priorityId: 'p2', dueDate: '2026-12-28', assigneeIds: ['emp-2'], version: 1 },
      ],
      visits: [
        {
          id: 'V1',
          leadId: 'L1',
          employeeId: 'emp-1',
          checkInAt: '2026-12-24T05:00:00Z',
          checkOutAt: '2026-12-24T05:45:00Z',
          status: 'completed',
          insideRadius: true,
          version: 1,
        },
        {
          id: 'V2',
          leadId: 'L2',
          employeeId: 'emp-1',
          checkInAt: '2026-12-25T06:00:00Z',
          status: 'active',
          insideRadius: false,
          version: 1,
        },
      ],
      proposals: [
        { id: 'P1', companyName: 'K2 Infragen Ltd', ownerId: 'emp-1' } as any,
      ],
      attendanceHistory: [
        { employeeId: 'emp-1', date: '2026-12-24', status: 'present' },
        { employeeId: 'emp-1', date: '2026-12-25', status: 'late', lateMinutes: 10 },
      ],
      leadOptions: {
        'lead-types': [{ id: 'lt-ind', code: 'industrial', name: 'Industrial' }],
        'lead-sources': [],
        'lead-stages': [
          { id: 'st-open', code: 'Negotiation', name: 'Negotiation', closesLead: false },
          { id: 'st-won', code: 'Won', name: 'Won', closesLead: true, terminalOutcome: 'Won' },
          { id: 'st-lost', code: 'Lost', name: 'Lost', closesLead: true, terminalOutcome: 'Lost' },
        ],
      },
      todayDate: '2026-12-25',
      serverReportScore: 70,
    });

    // Leads + LQI exact match
    expect(assessment.leads.ownedCount).toBe(3);
    expect(assessment.leads.openCount + assessment.leads.wonCount + assessment.leads.lostCount).toBe(3);
    expect(assessment.leads.wonCount).toBe(1);
    expect(assessment.leads.followUpsOverdueCount).toBe(1);
    expect(assessment.leads.proposalsCount).toBe(1);
    expect(assessment.leads.avgLqi).toBe(70); // (90 + 70 + 50) / 3
    expect(assessment.leads.lqiBand).toBe('High');
    expect(assessment.leads.bandCounts).toEqual({ high: 2, medium: 1, low: 0, unscored: 0 });
    expect(assessment.leads.wonLpgKgPerMonth).toBe(120000);

    // Tasks exact match (T1 done, T2 overdue open, T3 open)
    expect(assessment.tasks.total).toBe(3);
    expect(assessment.tasks.done).toBe(1);
    expect(assessment.tasks.open).toBe(2);
    expect(assessment.tasks.overdue).toBe(1);
    expect(assessment.tasks.done + assessment.tasks.open).toBe(assessment.tasks.total);

    // Visits exact match
    expect(assessment.visits.total).toBe(2);
    expect(assessment.visits.completed).toBe(1);
    expect(assessment.visits.active).toBe(1);
    expect(assessment.visits.insideRadius).toBe(1);
    expect(assessment.visits.insideRadiusPct).toBe(50);
    expect(assessment.visits.totalMinutes).toBe(45);

    // Grid score equals exact sum of 4 pillars
    const pillarSum = assessment.gridScore.pillars.reduce((sum, p) => sum + p.score, 0);
    expect(assessment.gridScore.score).toBe(pillarSum);
    expect(assessment.gridScore.serverReportScore).toBe(70);
  });

  test('fetchPeopleDirectoryBundle and fetchPersonProfileBundle handle endpoints and 403 scopes cleanly', async () => {
    const fetchMock = jest.fn(async (url: string) => {
      if (url.includes('/settings/organisation')) return okJson({ data: { timezone: 'Asia/Kolkata' } });
      if (url.includes('/employees/emp-1/profile') || url.includes('/employees/emp-1?')) {
        return okJson({ data: employees[1] });
      }
      if (url.includes('/employees/emp-1/leave-balances')) {
        return okJson({ error: { message: 'Forbidden' } }, 403);
      }
      if (url.includes('/employees?')) return okJson({ data: employees, meta: { page: 1, pageSize: 200, total: 3 } });
      if (url.includes('/roles')) return okJson({ data: roles, meta: { page: 1, pageSize: 200, total: 3 } });
      if (url.includes('/offices')) return okJson({ data: offices, meta: { page: 1, pageSize: 200, total: 2 } });
      if (url.includes('/organisation/chart')) {
        return okJson({ data: [{ id: 'emp-1', name: 'Sneha Verma', reportingManagerId: 'emp-mgr', officeId: 'off-1' }] });
      }
      if (url.includes('/attendance/summary')) return okJson({ data: { date: '2026-12-25', total: 3, present: 2, late: 1, leave: 0, absent: 1 } });
      if (url.includes('/attendance?')) return okJson({ data: [{ employeeId: 'emp-1', date: '2026-12-25', status: 'present' }] });
      if (url.includes('/reporting-timings')) {
        return okJson({ data: [{ employeeId: 'emp-1', startTime: '09:30', endTime: '18:30', graceMinutes: 15 }] });
      }
      if (url.includes('/leads/form-options')) {
        return okJson({ data: { 'lead-types': [], 'lead-sources': [], 'lead-stages': [] } });
      }
      if (url.includes('/leads')) return okJson({ error: { message: 'Forbidden' } }, 403);
      if (url.includes('/tasks')) return okJson({ error: { message: 'Forbidden' } }, 403);
      if (url.includes('/visits')) return okJson({ error: { message: 'Forbidden' } }, 403);
      if (url.includes('/proposals')) return okJson({ error: { message: 'Forbidden' } }, 403);
      return okJson({ data: [], meta: { page: 1, pageSize: 200, total: 0 } });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const dir = await fetchPeopleDirectoryBundle();
    expect(dir.entries).toHaveLength(3);
    expect(dir.entries.find(e => e.id === 'emp-mgr')?.directReportsCount).toBe(2);

    const profile = await fetchPersonProfileBundle('emp-1');
    expect(profile.employee.fullName).toBe('Sneha Verma');
    expect(profile.entry.managerName).toBe('Priya');
    expect(profile.timing?.startTime).toBe('09:30');
    expect(profile.assessment.leads.status).toBe('restricted');
    expect(profile.assessment.tasks.status).toBe('restricted');
    expect(profile.assessment.visits.status).toBe('restricted');
    expect(profile.leaveBalancesStatus).toBe('restricted');
  });

  test('updateEmployeeProfile sends PATCH /employees/:id with version', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce(
      okJson({ data: { ...employees[1], phone: '+91 99999 00000', version: 4 } }),
    );
    const updated = await updateEmployeeProfile('emp-1', { phone: '+91 99999 00000' }, 3);
    expect(updated.data.version).toBe(4);
    const [url, opts] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toContain('/employees/emp-1');
    expect(opts.method).toBe('PATCH');
    expect(JSON.parse(opts.body as string)).toEqual({ phone: '+91 99999 00000', version: 3 });
  });

  test('sortDirectoryEntries and filterDirectoryEntries sort by Name, Status, Check-in, and Office', () => {
    const entries = enrichDirectoryEmployees({
      employees,
      roles,
      offices,
      departments,
      designations,
      attendance: [
        { employeeId: 'emp-mgr', date: '2026-12-25', status: 'late', lateMinutes: 12, checkInAt: '2026-12-25T04:15:00Z' },
        { employeeId: 'emp-1', date: '2026-12-25', status: 'present', checkInAt: '2026-12-25T03:30:00Z' },
        { employeeId: 'emp-2', date: '2026-12-25', status: 'absent' },
      ],
      leaveRequests: [],
      timezone: 'Asia/Kolkata',
    });

    expect(sortDirectoryEntries(entries, 'name', 'asc').map(e => e.id)).toEqual(['emp-2', 'emp-mgr', 'emp-1']);
    expect(sortDirectoryEntries(entries, 'name', 'desc').map(e => e.id)).toEqual(['emp-1', 'emp-mgr', 'emp-2']);
    expect(sortDirectoryEntries(entries, 'status', 'asc').map(e => e.id)).toEqual(['emp-1', 'emp-mgr', 'emp-2']);
    expect(sortDirectoryEntries(entries, 'checkin', 'asc').map(e => e.id)).toEqual(['emp-1', 'emp-mgr', 'emp-2']);
    expect(
      filterDirectoryEntries(entries, { tab: 'dir', sortBy: 'office', sortDir: 'asc' }).map(e => e.id),
    ).toEqual(['emp-mgr', 'emp-1', 'emp-2']);
  });
});
