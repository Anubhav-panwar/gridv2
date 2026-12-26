jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

import * as SecureStore from 'expo-secure-store';
import { setBearerToken, setCsrfToken } from '../src/lib/api';
import {
  buildAnnouncementReceiptSummary,
  cancelAnnouncementSchedule,
  createAndSendAnnouncement,
  createAnnouncementDraft,
  deleteAnnouncement,
  formatAudienceSummary,
  getAnnouncementDeliveries,
  getAnnouncementReadStatus,
  listAnnouncements,
  loadLocalReadReceipts,
  markAnnouncementRead,
  matchingEmployeesForAudience,
  normalizeScheduledIso,
  persistLocalReadReceipt,
  publishAnnouncement,
  remindUnreadRecipients,
  sanitizeAnnouncementPayload,
  scheduleAnnouncement,
  updateAnnouncementDraft,
} from '../src/services/announcements';
import { buildTodayInbox, type TodayPayload } from '../src/services/dashboard';

const okJson = (body: unknown, status = 200) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as Response;

beforeEach(async () => {
  jest.clearAllMocks();
  await setBearerToken('tok-ann');
  await setCsrfToken('csrf-ann');
});

describe('Announcements Service & Deep-Link Helpers', () => {
  test('normalizeScheduledIso validates future dates and adds local timezone offset', () => {
    expect(() => normalizeScheduledIso('')).toThrow(/scheduled date/i);
    expect(() => normalizeScheduledIso('not-a-date')).toThrow(/YYYY-MM-DD/i);
    expect(() => normalizeScheduledIso('2020-01-01T09:00')).toThrow(/future/i);

    const futureYear = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).getUTCFullYear();
    const localResult = normalizeScheduledIso(`${futureYear}-06-15 09:30`);
    expect(localResult).toMatch(new RegExp(`^${futureYear}-06-15T09:30:00(?:Z|[+-]\\d{2}:\\d{2})$`));

    const zoned = normalizeScheduledIso(`${futureYear}-06-15T09:30:00+05:30`);
    expect(zoned).toBe(`${futureYear}-06-15T09:30:00+05:30`);
  });

  test('sanitizeAnnouncementPayload enforces strict Zod keys per audienceType', () => {
    const payloadAll = sanitizeAnnouncementPayload({
      title: '  Safety Circular  ',
      content: '  Wear helmets on site.  ',
      audienceType: 'all',
      audienceRoleIds: ['r-1'],
      audienceOfficeIds: ['off-1'],
      audienceUserIds: ['u-1'],
      channels: ['App', 'Email', 'App'],
    });
    expect(payloadAll).toEqual({
      title: 'Safety Circular',
      content: 'Wear helmets on site.',
      audienceType: 'all',
      channels: ['App', 'Email'],
    });

    const payloadRoles = sanitizeAnnouncementPayload({
      title: 'Managers Call',
      content: 'Monthly review',
      audienceType: 'roles',
      audienceRoleIds: ['r-mgr', 'r-mgr', ' '],
      audienceOfficeIds: ['off-1'],
      channels: ['App'],
      attachmentIds: ['f-1', 'f-1'],
      remindUnreadAfterHours: '24',
    });
    expect(payloadRoles).toEqual({
      title: 'Managers Call',
      content: 'Monthly review',
      audienceType: 'roles',
      audienceRoleIds: ['r-mgr'],
      channels: ['App'],
      attachmentIds: ['f-1'],
      remindUnreadAfterHours: '24',
    });

    const patchPayload = sanitizeAnnouncementPayload(
      { title: 'Updated Title', audienceType: 'offices', audienceOfficeIds: ['off-2'] },
      { isPatch: true, version: 3 },
    );
    expect(patchPayload).toEqual({
      title: 'Updated Title',
      audienceType: 'offices',
      audienceOfficeIds: ['off-2'],
      version: 3,
    });
  });

  test('createAnnouncementDraft validates required fields before calling API', async () => {
    global.fetch = jest.fn();
    await expect(
      createAnnouncementDraft({ title: '  ', content: 'Body', audienceType: 'all', channels: ['App'] }),
    ).rejects.toThrow(/title and message/i);

    await expect(
      createAnnouncementDraft({ title: 'Notice', content: 'Body', audienceType: 'all', channels: [] }),
    ).rejects.toThrow(/channel/i);

    await expect(
      createAnnouncementDraft({
        title: 'Notice',
        content: 'Body',
        audienceType: 'roles',
        audienceRoleIds: [],
        channels: ['App'],
      }),
    ).rejects.toThrow(/target role/i);

    await expect(
      createAnnouncementDraft({
        title: 'Notice',
        content: 'Body',
        audienceType: 'offices',
        channels: ['App'],
      }),
    ).rejects.toThrow(/target office/i);

    await expect(
      createAnnouncementDraft({
        title: 'Notice',
        content: 'Body',
        audienceType: 'people',
        channels: ['App'],
      }),
    ).rejects.toThrow(/recipient/i);

    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('createAndSendAnnouncement handles draft, now (publish), and schedule flows', async () => {
    const draftRecord = {
      id: 'ann-1',
      title: 'Q4 Kickoff',
      content: 'All hands on Friday',
      audienceType: 'all',
      channels: ['App', 'Email'],
      status: 'draft',
      version: 1,
    };

    // 1) Draft only
    global.fetch = jest.fn().mockResolvedValueOnce(okJson({ data: draftRecord }));
    const dRes = await createAndSendAnnouncement(
      { title: 'Q4 Kickoff', content: 'All hands on Friday', audienceType: 'all', channels: ['App', 'Email'] },
      'draft',
    );
    expect(dRes.status).toBe('draft');
    expect(global.fetch).toHaveBeenCalledTimes(1);

    // 2) Publish now -> POST /announcements then POST /announcements/ann-1/publish
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(okJson({ data: draftRecord }))
      .mockResolvedValueOnce(okJson({ data: { ...draftRecord, status: 'published', version: 2 } }));
    const pubRes = await createAndSendAnnouncement(
      { title: 'Q4 Kickoff', content: 'All hands on Friday', audienceType: 'all', channels: ['App', 'Email'] },
      'now',
    );
    expect(pubRes.status).toBe('published');
    expect(pubRes.version).toBe(2);
    const [urlCreate, optsCreate] = (global.fetch as jest.Mock).mock.calls[0];
    const [urlPub, optsPub] = (global.fetch as jest.Mock).mock.calls[1];
    expect(urlCreate).toMatch(/\/announcements$/);
    expect(optsCreate.method).toBe('POST');
    expect(urlPub).toMatch(/\/announcements\/ann-1\/publish$/);
    expect(optsPub.method).toBe('POST');
    expect(JSON.parse(optsPub.body as string)).toEqual({ version: 1 });

    // 3) Schedule -> POST /announcements then POST /announcements/ann-1/schedule
    const futureYear = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).getUTCFullYear();
    const scheduledIso = `${futureYear}-07-01T10:00:00+05:30`;
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(okJson({ data: { ...draftRecord, id: 'ann-2', scheduledAt: scheduledIso } }))
      .mockResolvedValueOnce(
        okJson({ data: { ...draftRecord, id: 'ann-2', status: 'scheduled', scheduledAt: scheduledIso, version: 2 } }),
      );
    const schedRes = await createAndSendAnnouncement(
      {
        title: 'Scheduled Circular',
        content: 'Heads up',
        audienceType: 'all',
        channels: ['App'],
        scheduledAt: scheduledIso,
      },
      'schedule',
    );
    expect(schedRes.status).toBe('scheduled');
    const [urlSched, optsSched] = (global.fetch as jest.Mock).mock.calls[1];
    expect(urlSched).toMatch(/\/announcements\/ann-2\/schedule$/);
    expect(JSON.parse(optsSched.body as string)).toEqual({ scheduledAt: scheduledIso, version: 1 });
  });

  test('lifecycle endpoints (patch, publish, schedule, cancel-schedule, delete) call exact routes', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(okJson({ data: { id: 'ann-1', title: 'Edited', version: 2 } }))
      .mockResolvedValueOnce(okJson({ data: { id: 'ann-1', status: 'published', version: 3 } }))
      .mockResolvedValueOnce(okJson({ data: { id: 'ann-1', status: 'scheduled', version: 4 } }))
      .mockResolvedValueOnce(okJson({ data: { id: 'ann-1', status: 'draft', version: 5 } }))
      .mockResolvedValueOnce(okJson({ ok: true }));

    await updateAnnouncementDraft('ann-1', { title: 'Edited' }, 1);
    await publishAnnouncement('ann-1', 2);
    const futureYear = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).getUTCFullYear();
    await scheduleAnnouncement('ann-1', `${futureYear}-08-10T09:00:00+05:30`, 3);
    await cancelAnnouncementSchedule('ann-1', 4);
    await deleteAnnouncement('ann-1', 5);

    const calls = (global.fetch as jest.Mock).mock.calls;
    expect(calls[0][0]).toMatch(/\/announcements\/ann-1$/);
    expect(calls[0][1].method).toBe('PATCH');
    expect(JSON.parse(calls[0][1].body as string)).toEqual({ title: 'Edited', version: 1 });

    expect(calls[1][0]).toMatch(/\/announcements\/ann-1\/publish$/);
    expect(calls[2][0]).toMatch(/\/announcements\/ann-1\/schedule$/);
    expect(calls[3][0]).toMatch(/\/announcements\/ann-1\/cancel-schedule$/);
    expect(JSON.parse(calls[3][1].body as string)).toEqual({ version: 4 });

    expect(calls[4][0]).toContain('/announcements/ann-1?version=5');
    expect(calls[4][1].method).toBe('DELETE');
  });

  test('markAnnouncementRead sends zero body under backend strict Zod and fetches paginated receipts/deliveries/remind', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(okJson({ data: { id: 'rec-1', employeeId: 'emp-1', readAt: '2026-12-25T10:00:00Z' } }))
      .mockResolvedValueOnce(
        okJson({
          data: [{ id: 'rec-1', employeeId: 'emp-1', readAt: '2026-12-25T10:00:00Z' }],
          meta: { page: 1, pageSize: 200, total: 1 },
        }),
      )
      .mockResolvedValueOnce(
        okJson({
          data: [{ id: 'del-1', channel: 'App', recipientId: 'emp-1', status: 'delivered' }],
          meta: { page: 1, pageSize: 200, total: 1 },
        }),
      )
      .mockResolvedValueOnce(okJson({ data: { remindedCount: 2 } }));

    const receipt = await markAnnouncementRead('ann-9');
    expect(receipt.readAt).toBe('2026-12-25T10:00:00Z');
    const [readUrl, readOpts] = (global.fetch as jest.Mock).mock.calls[0];
    expect(readUrl).toMatch(/\/announcements\/ann-9\/read$/);
    expect(readOpts.method).toBe('POST');
    expect(readOpts.body).toBeUndefined();

    const readRows = await getAnnouncementReadStatus('ann-9');
    expect(readRows).toHaveLength(1);

    const deliveries = await getAnnouncementDeliveries('ann-9');
    expect(deliveries).toHaveLength(1);

    await remindUnreadRecipients('ann-9', ['App', 'WhatsApp'], 'Please acknowledge today');
    const [remUrl, remOpts] = (global.fetch as jest.Mock).mock.calls[3];
    expect(remUrl).toMatch(/\/announcements\/ann-9\/remind-unread$/);
    expect(JSON.parse(remOpts.body as string)).toEqual({
      channels: ['App', 'WhatsApp'],
      message: 'Please acknowledge today',
    });
  });

  test('listAnnouncements sorts newest published/scheduled/created first across pages', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce(
      okJson({
        data: [
          { id: 'old', title: 'Old', content: 'A', audienceType: 'all', channels: ['App'], status: 'published', publishedAt: '2026-12-01T08:00:00Z', version: 1 },
          { id: 'new', title: 'New', content: 'B', audienceType: 'all', channels: ['App'], status: 'published', publishedAt: '2026-12-25T08:00:00Z', version: 1 },
        ],
        meta: { page: 1, pageSize: 200, total: 2 },
      }),
    );

    const rows = await listAnnouncements();
    expect(rows.map(r => r.id)).toEqual(['new', 'old']);
  });

  test('local read receipt SecureStore persistence loads, saves, and tolerates bad JSON', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce('{bad json');
    expect(await loadLocalReadReceipts('u-1')).toEqual({});

    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce(
      JSON.stringify({ 'ann-1': '2026-12-24T09:00:00Z' }),
    );
    const updated = await persistLocalReadReceipt('u-1', 'ann-2', '2026-12-25T10:00:00Z');
    expect(updated).toEqual({
      'ann-1': '2026-12-24T09:00:00Z',
      'ann-2': '2026-12-25T10:00:00Z',
    });
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      'grid.ann.read.v1.u-1',
      JSON.stringify(updated),
    );
  });

  test('audience matching, summary formatting, and receipt summary reconciles App/Email/WhatsApp accurately', () => {
    const employees = [
      { id: 'e1', userId: 'u1', fullName: 'Anita Rao', workEmail: 'anita@ce.ai', roleId: 'r-mgr', officeId: 'off-hq', active: true },
      { id: 'e2', userId: 'u2', fullName: 'Bala Nair', workEmail: 'bala@ce.ai', roleId: 'r-mem', officeId: 'off-pune', active: true },
      { id: 'e3', userId: 'u3', fullName: 'Inactive', workEmail: 'inact@ce.ai', roleId: 'r-mem', officeId: 'off-hq', active: false },
    ];
    const lookups = {
      employees,
      roles: [
        { id: 'r-mgr', code: 'Manager', name: 'Manager' },
        { id: 'r-mem', code: 'Member', name: 'Member' },
      ],
      offices: [
        { id: 'off-hq', name: 'Head Office' },
        { id: 'off-pune', name: 'Pune' },
      ],
    };

    expect(matchingEmployeesForAudience({ audienceType: 'all' }, employees).map(e => e.id)).toEqual(['e1', 'e2']);
    expect(matchingEmployeesForAudience({ audienceType: 'roles', audienceRoleIds: ['r-mgr'] }, employees).map(e => e.id)).toEqual(['e1']);
    expect(matchingEmployeesForAudience({ audienceType: 'offices', audienceOfficeIds: ['off-pune'] }, employees).map(e => e.id)).toEqual(['e2']);
    expect(matchingEmployeesForAudience({ audienceType: 'people', audienceUserIds: ['u2'] }, employees).map(e => e.id)).toEqual(['e2']);

    expect(formatAudienceSummary({ audienceType: 'all' }, lookups)).toBe('Everyone (2)');
    expect(formatAudienceSummary({ audienceType: 'roles', audienceRoleIds: ['r-mgr'] }, lookups)).toBe('Manager (1)');
    expect(formatAudienceSummary({ audienceType: 'offices', audienceOfficeIds: ['off-pune'] }, lookups)).toBe('Pune (1)');
    expect(formatAudienceSummary({ audienceType: 'people', audienceUserIds: ['u2'] }, lookups)).toBe('Bala Nair (1)');

    const summary = buildAnnouncementReceiptSummary(
      { channels: ['App', 'Email'] },
      [
        { id: 'rs-1', employeeId: 'e1', readAt: '2026-12-25T09:15:00Z' },
        { id: 'rs-2', employeeId: 'e2', readAt: null },
      ],
      [
        { id: 'd1', channel: 'App', recipientId: 'e1', status: 'delivered' },
        { id: 'd2', channel: 'Email', recipientId: 'e1', status: 'delivered' },
        { id: 'd3', channel: 'App', recipientId: 'e2', status: 'pending' },
        { id: 'd4', channel: 'Email', recipientId: 'e2', status: 'failed' },
      ],
      employees,
    );

    expect(summary.totalRecipients).toBe(2);
    expect(summary.readCount).toBe(1);
    expect(summary.unreadCount).toBe(1);
    expect(summary.readPercent).toBe(50);

    const anita = summary.recipients.find(r => r.employeeId === 'e1')!;
    const bala = summary.recipients.find(r => r.employeeId === 'e2')!;
    expect(anita.channelState).toEqual({ App: 'read', Email: 'delivered', WhatsApp: 'off' });
    expect(bala.channelState).toEqual({ App: 'pending', Email: 'failed', WhatsApp: 'off' });

    const waStat = summary.channelStats.find(c => c.channel === 'WhatsApp')!;
    expect(waStat.enabled).toBe(false);
    const emailStat = summary.channelStats.find(c => c.channel === 'Email')!;
    expect(emailStat.deliveredCount).toBe(1);
    expect(emailStat.failedCount).toBe(1);
  });

  test('buildTodayInbox surfaces published announcements and deep-links matching notifications to announcementId', () => {
    const emptyToday: TodayPayload = {
      date: '2026-12-25',
      period: { range: 'today', from: '2026-12-25', to: '2026-12-25', previousFrom: '2026-12-24', previousTo: '2026-12-24' },
      sales: {
        leadsCreated: { value: 0, previous: 0, percent: null },
        proposalsSent: { value: 0, previous: 0, percent: null },
        won: { value: 0, previous: 0, percent: null },
        annualSaving: { value: 0, previous: 0, percent: null },
      },
      leadSeries: [],
      pipelineByStage: [],
      operations: {
        tasksOverdue: { count: 0, owners: [] },
        followUpsOverdue: { count: 0, owners: [] },
        attendance: { checkedIn: 0, total: 1, late: 0, onLeave: 0, absent: 0 },
        approvals: { total: 0, leave: 0, appeals: 0, compOff: 0, items: 0, inventory: 0 },
      },
      taskStatuses: [],
      upcomingLeaves: [],
      team: [],
      openLeadCount: 0,
      taskCount: 0,
      leads: { total: 0, open: 0 },
      tasks: { total: 0, due: 0, myDue: 0 },
      dueTasks: [],
      myTasks: [],
      dueFollowups: [],
      myFollowups: [],
      announcements: [
        { id: 'ann-pub', title: 'Year-End Leave Policy', content: 'Please check holiday roster', status: 'published', createdBy: 'e1' },
        { id: 'ann-draft', title: 'Internal Draft Only', content: 'Hidden draft', status: 'draft', createdBy: 'e1' },
      ],
      pendingLeaves: [],
      appeals: [],
      lateAttendance: [],
      absences: [],
      attendance: [],
      upcomingAnnouncements: [],
      upcomingHolidays: [],
      activeVisits: [],
      employees: [{ id: 'e1', fullName: 'Dhiraj', officeId: 'off1' }],
      offices: [],
      leadRows: [],
      items: [],
      leaveTypes: [],
      priorities: [],
      pendingItemRequests: [],
      inventoryApprovals: [],
    };

    const notifs = [
      { id: 'n1', userId: 'u2', title: 'Year-End Leave Policy', message: 'Please check holiday roster', createdAt: '2026-12-25T09:00:00Z' },
    ];

    const inbox = buildTodayInbox(emptyToday, notifs, { id: 'u2', email: 'mem@ce.ai', displayName: 'Member', employeeId: 'e2', role: { key: 'MEMBER', name: 'Member' } }, false, false);

    expect(inbox.find(i => i.id === 'notif-n1')?.route).toEqual({
      kind: 'announcements',
      announcementId: 'ann-pub',
    });
    expect(inbox.find(i => i.id === 'ann-ann-pub')?.route).toEqual({
      kind: 'announcements',
      announcementId: 'ann-pub',
    });
    expect(inbox.find(i => i.id === 'ann-ann-draft')).toBeUndefined();
  });
});
