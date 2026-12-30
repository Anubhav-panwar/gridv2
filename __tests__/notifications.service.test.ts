const secureStoreMemory: Record<string, string> = {};

jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => secureStoreMemory[key] ?? null),
  setItemAsync: jest.fn(async (key: string, val: string) => {
    secureStoreMemory[key] = val;
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    delete secureStoreMemory[key];
  }),
}));

const mockConstants = {
  appOwnership: null as string | null,
  executionEnvironment: 'bare',
  expoConfig: { extra: { eas: { projectId: '778677f5-ac0e-4178-8330-f4efce2d9f98' } } },
};

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: mockConstants,
}));

const mockRegisterTaskAsync = jest.fn(async () => undefined);
const mockUnregisterTaskAsync = jest.fn(async () => undefined);

jest.mock('expo-task-manager', () => ({
  defineTask: jest.fn(),
}));

const mockScheduleNotificationAsync = jest.fn(async () => 'local-id-1');
const mockSetNotificationChannelAsync = jest.fn(async () => undefined);
const mockGetPermissionsAsync = jest.fn(async () => ({ status: 'granted', canAskAgain: true }));
const mockRequestPermissionsAsync = jest.fn(async () => ({ status: 'granted', canAskAgain: true }));
const mockGetExpoPushTokenAsync = jest.fn(async () => ({ data: 'ExponentPushToken[test-token-123]' }));
const mockSetBadgeCountAsync = jest.fn(async () => undefined);
const mockAddReceivedListener = jest.fn(() => ({ remove: jest.fn() }));
const mockAddResponseListener = jest.fn(() => ({ remove: jest.fn() }));
const mockGetLastResponseAsync = jest.fn(async () => null);

jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4, MAX: 5 },
  AndroidNotificationVisibility: { PUBLIC: 1 },
  IosAuthorizationStatus: { PROVISIONAL: 3 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: mockSetNotificationChannelAsync,
  getPermissionsAsync: mockGetPermissionsAsync,
  requestPermissionsAsync: mockRequestPermissionsAsync,
  getExpoPushTokenAsync: mockGetExpoPushTokenAsync,
  scheduleNotificationAsync: mockScheduleNotificationAsync,
  setBadgeCountAsync: mockSetBadgeCountAsync,
  addNotificationReceivedListener: mockAddReceivedListener,
  addNotificationResponseReceivedListener: mockAddResponseListener,
  getLastNotificationResponseAsync: mockGetLastResponseAsync,
  registerTaskAsync: mockRegisterTaskAsync,
  unregisterTaskAsync: mockUnregisterTaskAsync,
}));

jest.mock('../src/lib/api', () => ({ request: jest.fn() }));

import { Platform } from 'react-native';
import { request } from '../src/lib/api';
import {
  clearPushBridgeMemory,
  getNotificationPermissionSummary,
  recordReceivedPushFingerprint,
  registerExpoPushToken,
  showLocalNotification,
  subscribeNotificationTap,
  unregisterExpoPushToken,
  wasPushRecentlyReceived,
} from '../src/lib/notificationsBridge';
import {
  clearNotificationEventsCache,
  deriveMockupInboxEvents,
  extractMentionedEmployees,
  fireOnceForDerivedEvents,
  markDerivedNotificationRead,
  notifyCommentMentions,
  notifyLateCheckIn,
  notifyLeadAssigned,
  notifyLeadStageChanged,
  notifyTaskAssigned,
} from '../src/services/notificationEvents';
import {
  NOTIFICATION_EVENT_CATALOG,
  getMyNotifications,
  isEventChannelEnabled,
  isWithinQuietHours,
  markNotificationRead,
  normalizeNotificationSettings,
  serializeNotificationSettings,
} from '../src/services/notifications';

const mockRequest = request as jest.Mock;
const user = {
  id: 'user-1',
  employeeId: 'employee-1',
  email: 'sneha@clearenergy.ai',
  displayName: 'Sneha Verma',
  role: { key: 'MEMBER', name: 'Member' },
};

beforeEach(() => {
  jest.clearAllMocks();
  for (const k of Object.keys(secureStoreMemory)) delete secureStoreMemory[k];
  clearPushBridgeMemory();
  clearNotificationEventsCache();
  (Platform as { OS: string }).OS = 'android';
  mockConstants.appOwnership = null;
  mockConstants.executionEnvironment = 'bare';
  mockRequest.mockReset();
});

test('loads all pages, deduplicates IDs, and excludes other recipients when admin-visible notifications return', async () => {
  mockRequest.mockResolvedValueOnce({
    data: [
      { id: 'n1', recipientIds: ['employee-1'], createdAt: '2026-12-25T08:00:00Z' },
      { id: 'n2', recipientIds: ['other'], createdAt: '2026-12-25T08:01:00Z' },
    ],
    meta: { page: 1, pageSize: 2, total: 3 },
  });
  mockRequest.mockResolvedValueOnce({
    data: [
      { id: 'n1', recipientIds: ['employee-1'], createdAt: '2026-12-25T08:00:00Z' },
      { id: 'n3', ownerId: 'user-1', createdAt: '2026-12-25T09:00:00Z' },
    ],
    meta: { page: 2, pageSize: 2, total: 3 },
  });
  const rows = await getMyNotifications({
    ...user,
    role: { key: 'ADMIN', name: 'Admin' },
  });
  expect(rows.map(row => row.id)).toEqual(['n3', 'n1']);
  expect(mockRequest).toHaveBeenCalledTimes(2);
  expect(mockRequest.mock.calls[1][0]).toContain('page=2');
});

test('marks the chosen notification read through the server', async () => {
  mockRequest.mockResolvedValue({ data: { id: 'n/1', readAt: '2026-01-01' } });
  await markNotificationRead('n/1');
  expect(mockRequest).toHaveBeenCalledWith('/notifications/n%2F1/read', { method: 'POST' });
});

test('catalog covers all 16 mockup events and normalizes/serializes rules cleanly', () => {
  expect(NOTIFICATION_EVENT_CATALOG.map(e => e.key)).toEqual([
    't_assign',
    't_remind',
    't_due',
    't_over',
    't_ment',
    'l_assign',
    'l_fu',
    'l_stage',
    'v_apply',
    'v_dec',
    'v_app',
    'a_late',
    'a_sig',
    'a_stop',
    'n_new',
    'n_unread',
  ]);

  const norm = normalizeNotificationSettings({
    events: [{ key: 't_due', App: false, Email: true, WhatsApp: false }],
    quietHoursEnabled: true,
    quietFrom: '22:00',
    quietUntil: '07:00',
    urgentBypass: false,
    digestEnabled: true,
    digestTime: '08:30',
    version: 3,
  });

  expect(isEventChannelEnabled(norm, 't_due', 'App')).toBe(false);
  expect(isEventChannelEnabled(norm, 't_due', 'Email')).toBe(true);
  expect(isEventChannelEnabled(norm, 'n_new', 'App')).toBe(true);

  const wire = serializeNotificationSettings(norm);
  expect(wire.version).toBe(3);
  expect(wire.events).toHaveLength(16);

  // Quiet hours cross-midnight check (UTC 17:00 = IST 22:30 -> quiet; UTC 05:00 = IST 10:30 -> awake)
  expect(isWithinQuietHours(norm, new Date('2026-12-25T17:00:00Z'), 'Asia/Kolkata')).toBe(true);
  expect(isWithinQuietHours(norm, new Date('2026-12-25T05:00:00Z'), 'Asia/Kolkata')).toBe(false);
});

test('push registration creates Android/iOS channels, registers token, unregisters on sign-out, and deduplicates tap/push banners', async () => {
  mockRequest.mockResolvedValue({ data: { registered: true } });

  const token = await registerExpoPushToken();
  expect(token).toBe('ExponentPushToken[test-token-123]');
  expect(mockSetNotificationChannelAsync).toHaveBeenCalledWith('default', expect.anything());
  expect(mockSetNotificationChannelAsync).toHaveBeenCalledWith('urgent', expect.anything());
  expect(mockRequest).toHaveBeenCalledWith(
    '/notifications/push-token',
    expect.objectContaining({ method: 'POST' }),
  );

  // Remote push arrival suppresses duplicate local banner within window
  recordReceivedPushFingerprint({
    title: 'Reminder',
    body: 'Call client today',
    entityType: 'tasks',
    entityId: 't1',
  });
  expect(
    wasPushRecentlyReceived({ title: 'Reminder', body: 'Call client today', entityType: 'tasks', entityId: 't1' }),
  ).toBe(true);
  await showLocalNotification({
    title: 'Reminder',
    body: 'Call client today',
    data: { entityType: 'tasks', entityId: 't1' },
  });
  expect(mockScheduleNotificationAsync).not.toHaveBeenCalled();

  // Distinct banner fires cleanly once with Android urgent channel
  await showLocalNotification({
    title: 'Task overdue',
    body: 'Review BOQ immediately',
    urgent: true,
    data: { entityType: 'tasks', entityId: 't2' },
  });
  expect(mockScheduleNotificationAsync).toHaveBeenCalledTimes(1);

  // Sign-out unregisters token cleanly on iOS & Android
  mockRequest.mockClear();
  await unregisterExpoPushToken();
  expect(mockRequest).toHaveBeenCalledWith(
    '/notifications/push-token?token=ExponentPushToken%5Btest-token-123%5D',
    { method: 'DELETE' },
  );

  // Cold-start notification response triggers tap callback once
  (Platform as { OS: string }).OS = 'ios';
  mockGetLastResponseAsync.mockResolvedValueOnce({
    notification: {
      request: {
        identifier: 'req-cold-1',
        content: { title: 'Task due', data: { entityType: 'tasks', entityId: 't99' } },
      },
    },
  });
  const onTap = jest.fn();
  subscribeNotificationTap(onTap);
  await new Promise(r => setTimeout(r, 10));
  expect(onTap).toHaveBeenCalledWith({ entityType: 'tasks', entityId: 't99', title: 'Task due' });
});

test('action event dispatchers extract @mentions cleanly and send one notification to right recipients only', async () => {
  const employees = [
    { id: 'emp-1', userId: 'u-1', fullName: 'Sneha Verma', reportingManagerId: 'emp-mgr', roleCode: 'Member', active: true },
    { id: 'emp-2', userId: 'u-2', fullName: 'Dhiraj Kumar', reportingManagerId: 'emp-adm', roleCode: 'Manager', active: true },
    { id: 'emp-mgr', userId: 'u-mgr', fullName: 'Priya Nair', reportingManagerId: 'emp-adm', roleCode: 'Manager', active: true },
    { id: 'emp-adm', userId: 'u-adm', fullName: 'Rajender Reddy', reportingManagerId: null, roleCode: 'Admin', active: true },
  ];

  const mentions = extractMentionedEmployees(
    'Hi @Dhiraj Kumar and @Priya please check with @Sneha Verma',
    employees,
    'u-1',
    'emp-1',
  );
  expect(mentions.map(m => m.id)).toEqual(['emp-2', 'emp-mgr']);

  mockRequest.mockImplementation(async (path: string) => {
    if (path === '/settings/notifications') {
      return { data: normalizeNotificationSettings(null) };
    }
    return { data: { id: 'rem-1' } };
  });

  // Task assigned: notifies assignee (excluding actor) and deduplicates identical repeat
  const sent1 = await notifyTaskAssigned({
    taskId: 't-100',
    taskTitle: 'Send proposal',
    dueDate: '2026-12-26',
    assigneeIds: ['emp-1', 'emp-2'],
    actorName: 'Sneha Verma',
    actorUserId: 'u-1',
    actorEmployeeId: 'emp-1',
  });
  const sent1Repeat = await notifyTaskAssigned({
    taskId: 't-100',
    taskTitle: 'Send proposal',
    dueDate: '2026-12-26',
    assigneeIds: ['emp-1', 'emp-2'],
    actorName: 'Sneha Verma',
    actorUserId: 'u-1',
    actorEmployeeId: 'emp-1',
  });
  expect(sent1).toBe(true);
  expect(sent1Repeat).toBe(false);
  const assignCall = mockRequest.mock.calls.find(c => c[0] === '/reminders');
  expect(JSON.parse(assignCall[1].body)).toMatchObject({
    entityType: 'tasks',
    entityId: 't-100',
    recipientIds: ['emp-2'],
    channels: ['App'],
    scheduleType: 'now',
  });

  // @mention comment triggers one reminder to mentioned recipients
  const mentSent = await notifyCommentMentions({
    entityType: 'leads',
    entityId: 'lead-5',
    recordTitle: 'SLMI Infra',
    commentText: 'Please review @Dhiraj Kumar',
    employees,
    actorName: 'Sneha Verma',
    actorUserId: 'u-1',
    actorEmployeeId: 'emp-1',
    commentId: 'cmt-1',
  });
  expect(mentSent).toBe(true);

  // Lead assigned triggers one reminder to lead owner (excluding self)
  expect(
    await notifyLeadAssigned({
      leadId: 'lead-5',
      companyName: 'SLMI Infra',
      ownerId: 'emp-2',
      actorName: 'Rajender Reddy',
      actorUserId: 'u-adm',
      actorEmployeeId: 'emp-adm',
      version: 1,
    }),
  ).toBe(true);

  // Lead stage changed notifies owner's manager (`emp-mgr`)
  await notifyLeadStageChanged({
    leadId: 'lead-5',
    companyName: 'SLMI Infra',
    stageName: 'Proposal Sent',
    ownerId: 'emp-1',
    employees,
    actorName: 'Sneha Verma',
    actorUserId: 'u-1',
    actorEmployeeId: 'emp-1',
    version: 2,
  });
  const stageCall = mockRequest.mock.calls.filter(c => c[0] === '/reminders').at(-1);
  expect(JSON.parse(stageCall[1].body)).toMatchObject({
    entityType: 'leads',
    entityId: 'lead-5',
    recipientIds: ['emp-mgr'],
  });

  // Late check-in notifies reporting manager once per day
  expect(
    await notifyLateCheckIn({
      employeeId: 'emp-1',
      employeeName: 'Sneha Verma',
      date: '2026-12-25',
      lateMinutes: 22,
      employees,
      actorUserId: 'u-1',
      actorEmployeeId: 'emp-1',
    }),
  ).toBe(true);
  expect(
    await notifyLateCheckIn({
      employeeId: 'emp-1',
      employeeName: 'Sneha Verma',
      date: '2026-12-25',
      lateMinutes: 22,
      employees,
      actorUserId: 'u-1',
      actorEmployeeId: 'emp-1',
    }),
  ).toBe(false);
});

test('deriveMockupInboxEvents and fireOnceForDerivedEvents deliver one notification per event to the right people only', async () => {
  const employees = [
    { id: 'emp-1', userId: 'u-1', fullName: 'Sneha Verma', reportingManagerId: 'emp-mgr', roleCode: 'Member', active: true },
    { id: 'emp-other', userId: 'u-other', fullName: 'Ravi Kumar', reportingManagerId: 'emp-other-mgr', roleCode: 'Member', active: true },
    { id: 'emp-mgr', userId: 'u-mgr', fullName: 'Priya Nair', reportingManagerId: 'emp-adm', roleCode: 'Manager', active: true },
    { id: 'emp-other-mgr', userId: 'u-other-mgr', fullName: 'Other Manager', reportingManagerId: 'emp-adm', roleCode: 'Manager', active: true },
  ];

  const todayPayload = {
    date: '2026-12-25',
    employees,
    leaveTypes: [{ id: 'lt-1', name: 'Casual Leave' }],
    myTasks: [
      { id: 't-due-1', title: 'Call plant head', dueDate: '2026-12-25', status: 'todo', assigneeIds: ['emp-1'] },
      { id: 't-over-1', title: 'Upload site survey', dueDate: '2026-12-23', status: 'todo', assigneeIds: ['emp-1'] },
    ],
    dueTasks: [
      { id: 't-due-1', title: 'Call plant head', dueDate: '2026-12-25', status: 'todo', assigneeIds: ['emp-1'] },
      { id: 't-over-1', title: 'Upload site survey', dueDate: '2026-12-23', status: 'todo', assigneeIds: ['emp-1'] },
      { id: 't-other-over', title: 'Other team task', dueDate: '2026-12-22', status: 'todo', assigneeIds: ['emp-other'] },
    ],
    myFollowups: [
      { id: 'l-fu-1', companyName: 'SLMI Infra', followUpDate: '2026-12-25', ownerId: 'emp-1' },
    ],
    lateAttendance: [
      { employee: employees[0], result: { employeeId: 'emp-1', date: '2026-12-25', status: 'late', lateMinutes: 19 } },
      { employee: employees[1], result: { employeeId: 'emp-other', date: '2026-12-25', status: 'late', lateMinutes: 12 } },
    ],
    pendingLeaves: [
      {
        id: 'lv-1',
        employeeId: 'emp-1',
        leaveTypeId: 'lt-1',
        fromDate: '2026-12-28',
        toDate: '2026-12-28',
        days: 1,
        reason: 'Personal',
        status: 'Pending',
        version: 1,
      },
    ],
    appeals: [],
  };

  const fieldReps = [
    {
      employeeId: 'emp-1',
      name: 'Sneha Verma',
      managerId: 'emp-mgr',
      missingSignal: true,
      signalAgeMinutes: 38,
      unplannedStops: [{ from: '2026-12-25T11:00:00Z', to: '2026-12-25T11:25:00Z', minutes: 25 }],
      visits: 0,
      completedVisits: 0,
      insideRadius: 0,
      minutesAtCustomers: 0,
      recordedDistanceKm: 0,
    },
    {
      employeeId: 'emp-other',
      name: 'Ravi Kumar',
      managerId: 'emp-other-mgr',
      missingSignal: true,
      signalAgeMinutes: 45,
      unplannedStops: [],
      visits: 0,
      completedVisits: 0,
      insideRadius: 0,
      minutesAtCustomers: 0,
      recordedDistanceKm: 0,
    },
  ] as unknown as Parameters<typeof deriveMockupInboxEvents>[0]['fieldReps'];

  // 1) Member receives own due task, overdue task, follow-up due — NOT team/field alerts
  const memberDerived = deriveMockupInboxEvents({
    user: { id: 'u-1', employeeId: 'emp-1', email: null, displayName: 'Sneha Verma', role: { key: 'MEMBER', name: 'Member' } },
    isManager: false,
    isAdmin: false,
    today: todayPayload,
    fieldReps,
    existingNotifications: [],
    derivedReadMap: {},
  });
  expect(memberDerived.map(d => d.eventKey)).toEqual(['t_due', 't_over', 'l_fu']);

  // 2) Manager (`emp-mgr`) receives direct report's team overdue, leave request, late check-in, 30m signal, 20m stop — NOT other manager's rep (`emp-other`)
  const mgrDerived = deriveMockupInboxEvents({
    user: { id: 'u-mgr', employeeId: 'emp-mgr', email: null, displayName: 'Priya Nair', role: { key: 'MANAGER', name: 'Manager' } },
    isManager: true,
    isAdmin: false,
    today: todayPayload,
    fieldReps,
    existingNotifications: [],
    derivedReadMap: {},
  });
  expect(mgrDerived.map(d => d.eventKey)).toEqual(['t_over', 'v_apply', 'a_late', 'a_sig', 'a_stop']);
  expect(mgrDerived.every(d => !d.title.includes('Ravi Kumar') && !d.title.includes('Other'))).toBe(true);

  // If server /notifications already delivered leave notification for lv-1, v_apply is NOT duplicated
  const mgrDeduped = deriveMockupInboxEvents({
    user: { id: 'u-mgr', employeeId: 'emp-mgr', email: null, displayName: 'Priya Nair', role: { key: 'MANAGER', name: 'Manager' } },
    isManager: true,
    isAdmin: false,
    today: todayPayload,
    fieldReps,
    existingNotifications: [
      { id: 'srv-lv1', entityType: 'leave-requests', entityId: 'lv-1', title: 'Leave', message: 'Sneha requested 1d Casual Leave' },
    ],
    derivedReadMap: {},
  });
  expect(mgrDeduped.map(d => d.eventKey)).toEqual(['t_over', 'a_late', 'a_sig', 'a_stop']);

  // fireOnceForDerivedEvents fires banners only ONCE across repeat evaluations
  const firedFirst = await fireOnceForDerivedEvents({
    userId: 'u-mgr',
    derived: mgrDeduped,
    policy: normalizeNotificationSettings({ quietHoursEnabled: false, version: 1 }),
  });
  const firedSecond = await fireOnceForDerivedEvents({
    userId: 'u-mgr',
    derived: mgrDeduped,
    policy: normalizeNotificationSettings({ quietHoursEnabled: false, version: 1 }),
  });
  expect(firedFirst).toBe(4);
  expect(firedSecond).toBe(0);

  // Derived read marks persist per user
  const readMap = await markDerivedNotificationRead('u-mgr', mgrDeduped[0].dedupKey);
  expect(readMap[mgrDeduped[0].dedupKey]).toBeTruthy();
});

test('background notification task, Android lockscreen channels, POST retry, and Expo Go diagnostics work cleanly', async () => {
  // Retry once on transient network failure during /notifications/push-token POST
  mockRequest
    .mockRejectedValueOnce(new Error('Network timeout'))
    .mockResolvedValueOnce({ data: { registered: true } });

  const token = await registerExpoPushToken();
  expect(token).toBe('ExponentPushToken[test-token-123]');
  expect(mockRegisterTaskAsync).toHaveBeenCalledWith('BACKGROUND-NOTIFICATION-TASK');
  expect(mockSetNotificationChannelAsync).toHaveBeenCalledWith(
    'default',
    expect.objectContaining({ lockscreenVisibility: 1, showBadge: true }),
  );
  expect(mockSetNotificationChannelAsync).toHaveBeenCalledWith(
    'urgent',
    expect.objectContaining({ lockscreenVisibility: 1, bypassDnd: true }),
  );
  expect(
    mockRequest.mock.calls.filter(c => c[0] === '/notifications/push-token'),
  ).toHaveLength(2);

  const okSummary = await getNotificationPermissionSummary();
  expect(okSummary.backgroundTaskRegistered).toBe(true);
  expect(okSummary.lastError).toBeNull();
  expect(okSummary.isExpoGoAndroid).toBe(false);

  // Expo Go on Android surfaces actionable error instead of swallowing failure silently
  clearPushBridgeMemory();
  mockConstants.appOwnership = 'expo';
  mockConstants.executionEnvironment = 'storeClient';
  mockGetExpoPushTokenAsync.mockRejectedValueOnce(new Error('Removed from Expo Go'));
  const expoGoToken = await registerExpoPushToken();
  expect(expoGoToken).toBeNull();
  const expoGoSummary = await getNotificationPermissionSummary();
  expect(expoGoSummary.isExpoGoAndroid).toBe(true);
  expect(expoGoSummary.lastError).toContain('preview/development APK build');

  // All 16 mockup events default App push enabled
  expect(NOTIFICATION_EVENT_CATALOG).toHaveLength(16);
  expect(NOTIFICATION_EVENT_CATALOG.every(ev => ev.defaultChannels.App)).toBe(true);
});
