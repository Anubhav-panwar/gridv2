jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
import { setCsrfToken } from '../src/lib/api';
import {
  buildHeroSubtitle,
  buildTodayInbox,
  buildWeekStrip,
  formatPeriodDescription,
  formatSavingCrore,
  getDashboard,
  getToday,
  groupTeamToday,
  sortTeamEngineers,
  type TodayPayload,
} from '../src/services/dashboard';
import { completeTask } from '../src/services/tasks';

const response = (body: unknown, status = 200) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body } as Response);

const sampleToday: TodayPayload = {
  date: '2026-12-15',
  period: {
    range: 'today',
    from: '2026-12-15',
    to: '2026-12-15',
    previousFrom: '2026-12-14',
    previousTo: '2026-12-14',
  },
  sales: {
    leadsCreated: { value: 4, previous: 2, percent: 100 },
    proposalsSent: { value: 2, previous: 1, percent: 100 },
    won: { value: 1, previous: 0, percent: null },
    annualSaving: { value: 24500000, previous: 12000000, percent: 104 },
  },
  leadSeries: [],
  pipelineByStage: [
    { id: 'st-1', name: 'New', count: 10 },
    { id: 'st-2', name: 'Won', count: 2 },
  ],
  operations: {
    tasksOverdue: { count: 2, owners: ['Sneha'] },
    followUpsOverdue: { count: 1, owners: ['Sneha'] },
    attendance: { checkedIn: 2, total: 3, late: 1, onLeave: 0, absent: 1 },
    approvals: { total: 2, leave: 1, appeals: 1, compOff: 0, items: 0, inventory: 0 },
  },
  taskStatuses: [],
  upcomingLeaves: [],
  team: [
    { id: 'e2', name: 'Sneha Verma', state: 'Telangana', leads: 12, proposals: 4, won: 3, winRate: 25, visits: 5 },
    { id: 'e3', name: 'Amit Patil', state: 'Maharashtra', leads: 8, proposals: 2, won: 4, winRate: 50, visits: 2 },
  ],
  openLeadCount: 9,
  taskCount: 6,
  leads: { total: 11, open: 9 },
  tasks: { total: 8, due: 3, myDue: 1 },
  dueTasks: [
    { id: 't1', title: 'Call client', status: 'todo', dueDate: '2026-12-14', priorityId: 'p1', assigneeIds: ['e2'], version: 1 },
  ],
  myTasks: [
    { id: 't1', title: 'Call client', status: 'todo', dueDate: '2026-12-14', priorityId: 'p1', assigneeIds: ['e2'], version: 1 },
  ],
  dueFollowups: [
    { id: 'l1', companyName: 'SLMI Infra', leadTypeId: 'lt-ind', stageId: 'st-1', ownerId: 'e2', followUpDate: '2026-12-15' },
  ],
  myFollowups: [
    { id: 'l1', companyName: 'SLMI Infra', leadTypeId: 'lt-ind', stageId: 'st-1', ownerId: 'e2', followUpDate: '2026-12-15' },
  ],
  announcements: [],
  pendingLeaves: [
    { id: 'lv1', employeeId: 'e2', leaveTypeId: 'lt-casual', fromDate: '2026-12-18', toDate: '2026-12-19', days: 2, reason: 'Family travel', status: 'Pending' },
  ],
  appeals: [
    { id: 'lv2', employeeId: 'e3', leaveTypeId: 'lt-casual', fromDate: '2026-12-20', toDate: '2026-12-20', days: 1, appealReason: 'Covered by teammate', status: 'Appealed' },
  ],
  lateAttendance: [
    {
      employee: { id: 'e2', fullName: 'Sneha Verma', officeId: 'off1' },
      result: { employeeId: 'e2', date: '2026-12-15', status: 'late', lateMinutes: 18, checkInAt: '2026-12-15T04:18:00.000Z', schedule: { startTime: '09:30', endTime: '18:30', graceMinutes: 15 } },
    },
  ],
  absences: [
    {
      employee: { id: 'e3', fullName: 'Amit Patil', officeId: 'off1' },
      result: { employeeId: 'e3', date: '2026-12-15', status: 'absent', schedule: { startTime: '09:30', endTime: '18:30', graceMinutes: 15 } },
    },
  ],
  attendance: [
    {
      employee: { id: 'e1', fullName: 'Dhiraj', officeId: 'off1' },
      result: { employeeId: 'e1', date: '2026-12-15', status: 'present', checkInAt: '2026-12-15T03:45:00.000Z', schedule: { startTime: '09:30', endTime: '18:30', graceMinutes: 15 } },
    },
    {
      employee: { id: 'e2', fullName: 'Sneha Verma', officeId: 'off1' },
      result: { employeeId: 'e2', date: '2026-12-15', status: 'late', lateMinutes: 18, checkInAt: '2026-12-15T04:18:00.000Z', schedule: { startTime: '09:30', endTime: '18:30', graceMinutes: 15 } },
    },
    {
      employee: { id: 'e3', fullName: 'Amit Patil', officeId: 'off1' },
      result: { employeeId: 'e3', date: '2026-12-15', status: 'absent', schedule: { startTime: '09:30', endTime: '18:30', graceMinutes: 15 } },
    },
  ],
  upcomingAnnouncements: [],
  upcomingHolidays: [],
  activeVisits: [{ id: 'v1', leadId: 'l1', employeeId: 'e1', checkInAt: '2026-12-15T05:00:00.000Z', status: 'active' }],
  employees: [
    { id: 'e1', fullName: 'Dhiraj', officeId: 'off1' },
    { id: 'e2', fullName: 'Sneha Verma', officeId: 'off1' },
    { id: 'e3', fullName: 'Amit Patil', officeId: 'off1' },
  ],
  offices: [{ id: 'off1', name: 'Head office' }],
  leadRows: [{ id: 'l1', companyName: 'SLMI Infra', leadTypeId: 'lt-ind', stageId: 'st-1', ownerId: 'e2', followUpDate: '2026-12-15' }],
  items: [],
  leaveTypes: [{ id: 'lt-casual', code: 'Casual', name: 'Casual Leave' }],
  priorities: [{ id: 'p1', code: 'High', name: 'High' }],
  pendingItemRequests: [{ id: 'ir1', name: 'Valve', purchaseCost: 4500, status: 'pending', ownerId: 'e2' }],
  inventoryApprovals: [],
};

beforeEach(async () => {
  jest.clearAllMocks();
  await setCsrfToken(null);
});

test('getToday and getDashboard call exact backend routes with query params', async () => {
  global.fetch = jest.fn().mockResolvedValue(response({ data: sampleToday }));
  await getToday();
  expect((global.fetch as jest.Mock).mock.calls[0][0]).toContain('/today');

  global.fetch = jest.fn().mockResolvedValue(response({ data: sampleToday }));
  await getDashboard('6');
  expect((global.fetch as jest.Mock).mock.calls[0][0]).toContain('/dashboard?range=6');
});

test('completeTask posts to /tasks/{id}/complete with version and CSRF token', async () => {
  await setCsrfToken('csrf-task');
  global.fetch = jest.fn().mockResolvedValue(response({ data: { id: 't1', status: 'done', version: 2 } }));
  await completeTask('t1', 1);
  const call = (global.fetch as jest.Mock).mock.calls[0];
  expect(call[0]).toContain('/tasks/t1/complete');
  expect(call[1].method).toBe('POST');
  expect(call[1].headers.get('X-CSRF-Token')).toBe('csrf-task');
  expect(JSON.parse(call[1].body)).toEqual({ version: 1 });
});

test('dashboard formatters and team sorting work across ranges and currencies', () => {
  expect(formatSavingCrore(0)).toBe('₹0.0 Cr');
  expect(formatSavingCrore(691000000)).toBe('₹69.1 Cr');
  expect(formatSavingCrore(450000)).toBe('₹4.5 L');

  expect(formatPeriodDescription({
    range: '6',
    from: '2026-06-01',
    to: '2026-11-30',
    previousFrom: '2025-12-01',
    previousTo: '2026-05-31',
  })).toEqual({
    title: 'Jun 26 – Nov 26 (last 6 full months)',
    vs: 'vs previous 6 months',
  });

  expect(sortTeamEngineers(sampleToday.team, 'leads')[0].name).toBe('Sneha Verma');
  expect(sortTeamEngineers(sampleToday.team, 'won')[0].name).toBe('Amit Patil');
  expect(sortTeamEngineers(sampleToday.team, 'name')[0].name).toBe('Amit Patil');
  expect(sortTeamEngineers(sampleToday.team, 'state')[0].state).toBe('Maharashtra');
});

test('today helpers build hero subtitle, inbox, week strip, and team groups cleanly', () => {
  const managerUser = { id: 'u1', email: 'dhiraj@example.test', displayName: 'Dhiraj', employeeId: 'e1', role: { key: 'MANAGER', name: 'Manager' } };
  expect(buildHeroSubtitle(sampleToday, managerUser, false)).toContain('Head office');
  expect(buildHeroSubtitle(sampleToday, managerUser, false)).toContain('reporting 09:30 am, grace 15 min');

  const inboxMgr = buildTodayInbox(sampleToday, [], managerUser, true, false);
  expect(inboxMgr.map(i => i.id)).toEqual(['lv-p-lv1', 'lv-a-lv2', 'att-l-e2', 'att-a-e3']);

  const inboxAdmin = buildTodayInbox(sampleToday, [], managerUser, true, true);
  expect(inboxAdmin.some(i => i.id === 'ni-ir1')).toBe(true);

  const grouped = groupTeamToday(sampleToday);
  expect(grouped.presentCount).toBe(2);
  expect(grouped.totalCount).toBe(3);
  expect(grouped.groups.find(g => g.title.startsWith('Late'))?.list).toHaveLength(1);
  expect(grouped.groups.find(g => g.title.startsWith('In the field'))?.list).toHaveLength(1);

  const week = buildWeekStrip('2026-12-15', sampleToday.myTasks, sampleToday.myFollowups);
  expect(week).toHaveLength(7);
  expect(week[0].iso).toBe('2026-12-14');
  expect(week[1].iso).toBe('2026-12-15');
  expect(week[1].dot).toBe(true);
});
