jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
import { setCsrfToken } from '../src/lib/api';
import {
  addCommentReaction,
  cancelReminder,
  createComment,
  createNote,
  createReminder,
  deleteComment,
  deleteNote,
  listComments,
  listNotes,
  listReminders,
  mapServerCommentsToUi,
  pinComment,
  removeCommentReaction,
  updateComment,
  updateNote,
} from '../src/services/collaboration';
import { markAllNotificationsRead } from '../src/services/notifications';
import {
  completeTask,
  createTask,
  deleteTask,
  getTaskReferenceLookups,
  listAllTasks,
  listCrossLeadFollowUps,
  markTaskRead,
  normalizePriorityName,
  normalizeTaskStatusCol,
  taskAgeDaysFrom,
  updateTask,
  updateTaskAssignees,
  updateTaskDueDate,
  updateTaskStatus,
} from '../src/services/tasks';

const response = (body: unknown, status = 200) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body } as Response);

describe('Task 4 services — Tasks, Follow-ups, Comments, Notes, Reminders & Notifications', () => {
  beforeEach(() => {
    setCsrfToken('csrf-task4');
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  test('normalize helpers map statuses, priorities, and age accurately', () => {
    expect(normalizeTaskStatusCol('todo')).toBe('todo');
    expect(normalizeTaskStatusCol('week')).toBe('week');
    expect(normalizeTaskStatusCol('prog')).toBe('prog');
    expect(normalizeTaskStatusCol('in_progress')).toBe('prog');
    expect(normalizeTaskStatusCol('done')).toBe('done');
    expect(normalizeTaskStatusCol('completed')).toBe('done');

    expect(normalizePriorityName('Urgent')).toBe('Urgent');
    expect(normalizePriorityName('HIGH')).toBe('High');
    expect(normalizePriorityName('Low')).toBe('Low');
    expect(normalizePriorityName('Other')).toBe('Medium');

    expect(taskAgeDaysFrom('2026-12-01T08:00:00Z', '2026-12-16')).toBe(15);
    expect(taskAgeDaysFrom('2026-12-18', '2026-12-16')).toBe(0);
  });

  test('tasks endpoints send expected methods, query strings, and strict JSON bodies', async () => {
    const fetchMock = global.fetch as jest.Mock;
    fetchMock.mockResolvedValue(response({ data: { id: 't1', version: 2 } }));

    await createTask({
      title: 'Send revised offer',
      priorityId: 'pri-1',
      dueDate: '2026-12-20',
      assigneeIds: ['emp-1'],
      leadId: 'lead-1',
    });
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/tasks$/);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).leadId).toBe('lead-1');

    await updateTask('t1', { title: 'Updated offer', version: 2 });
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/tasks\/t1$/);
    expect(fetchMock.mock.calls[1][1].method).toBe('PATCH');

    await deleteTask('t1', 2);
    expect(fetchMock.mock.calls[2][0]).toMatch(/\/tasks\/t1\?version=2$/);
    expect(fetchMock.mock.calls[2][1].method).toBe('DELETE');
    expect(fetchMock.mock.calls[2][1].body).toBeUndefined();

    await updateTaskStatus('t1', 'st-prog', 2, 'Started');
    await updateTaskAssignees('t1', ['emp-2'], 3);
    await updateTaskDueDate('t1', '2026-12-24', 4, 'Customer requested');
    await completeTask('t1', 5, 'Done');
    await markTaskRead('t1');
    await listCrossLeadFollowUps({ overdueOnly: true, ownerId: 'emp-1' });

    expect(fetchMock.mock.calls[3][0]).toMatch(/\/tasks\/t1\/status$/);
    expect(fetchMock.mock.calls[4][1].method).toBe('PUT');
    expect(fetchMock.mock.calls[5][0]).toMatch(/\/tasks\/t1\/due-date$/);
    expect(fetchMock.mock.calls[6][0]).toMatch(/\/tasks\/t1\/complete$/);
    expect(fetchMock.mock.calls[7][0]).toMatch(/\/tasks\/t1\/read$/);
    expect(fetchMock.mock.calls[8][0]).toContain('/follow-ups?page=1&pageSize=200&ownerId=emp-1&overdueOnly=true');
  });

  test('listAllTasks paginates and getTaskReferenceLookups falls back gracefully on Member', async () => {
    const fetchMock = global.fetch as jest.Mock;
    fetchMock
      .mockResolvedValueOnce(
        response({ data: [{ id: 't1', title: 'One', status: 'todo', priorityId: 'p1', dueDate: '2026-12-17', assigneeIds: ['e1'], version: 1 }], meta: { page: 1, pageSize: 1, total: 2 } }),
      )
      .mockResolvedValueOnce(
        response({ data: [{ id: 't2', title: 'Two', status: 'week', priorityId: 'p1', dueDate: '2026-12-18', assigneeIds: ['e1'], version: 1 }], meta: { page: 2, pageSize: 1, total: 2 } }),
      );

    const all = await listAllTasks({});
    expect(all.data.map(x => x.id)).toEqual(['t1', 't2']);

    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes('/today')) {
        return response({
          data: {
            date: '2026-12-16',
            employees: [{ id: 'e1', fullName: 'Sneha Verma' }],
            priorities: [{ id: 'p1', name: 'High' }],
            leadRows: [{ id: 'l1', companyName: 'SLMI Infra', leadTypeId: 'lt-1', sourceId: 's1', version: 1 }],
          },
        });
      }
      return response({ error: { code: 'FORBIDDEN' } }, 403);
    });

    const lookups = await getTaskReferenceLookups(
      [{ moduleCode: 'today', actions: ['read'], scope: 'own' }],
      'MEMBER',
    );
    expect(lookups.employees).toEqual([{ id: 'e1', fullName: 'Sneha Verma' }]);
    expect(lookups.priorities).toEqual([{ id: 'p1', name: 'High' }]);
    expect(lookups.leads).toHaveLength(1);
    expect(lookups.todayDate).toBe('2026-12-16');
  });

  test('comments, notes, and reminders endpoints & threaded comment mapper', async () => {
    const fetchMock = global.fetch as jest.Mock;
    fetchMock.mockResolvedValue(response({ data: { id: 'item-1', version: 1 } }));

    await listComments('tasks', 't1');
    await createComment({ entityType: 'tasks', entityId: 't1', text: 'Please expedite', internal: true });
    await updateComment('c1', { text: 'Edited', version: 1 });
    await deleteComment('c1', 1);
    await pinComment('c1', true, 1);
    await addCommentReaction('c1', '👍');
    await removeCommentReaction('c1', '👍');

    await listNotes('tasks', 't1');
    await createNote({ entityType: 'tasks', entityId: 't1', text: 'Site verified' });
    await updateNote('n1', { text: 'Site verified v2', version: 1 });
    await deleteNote('n1', 1);

    await listReminders('tasks', 't1');
    await createReminder({
      entityType: 'tasks',
      entityId: 't1',
      recipientIds: ['e1'],
      channels: ['App', 'WhatsApp'],
      message: 'Due today',
      scheduleType: 'daily',
      repeatTime: '10:00',
      repeatUntil: '2026-12-30',
    });
    await cancelReminder('r1', 1, 'Closed');

    expect(fetchMock.mock.calls[3][0]).toMatch(/\/comments\/c1\?version=1$/);
    expect(fetchMock.mock.calls[10][0]).toMatch(/\/notes\/n1\?version=1$/);
    expect(fetchMock.mock.calls[13][0]).toMatch(/\/reminders\/r1\/cancel$/);

    const mapped = mapServerCommentsToUi(
      [
        {
          id: 'c1',
          entityType: 'tasks',
          entityId: 't1',
          text: 'Top comment',
          ownerId: 'e1',
          createdAt: '2026-12-16T09:00:00Z',
          version: 1,
          reactions: [{ code: '👍', createdBy: 'e2' }],
        },
        {
          id: 'c2',
          entityType: 'tasks',
          entityId: 't1',
          parentCommentId: 'c1',
          text: 'Child reply',
          ownerId: 'e2',
          createdAt: '2026-12-16T09:15:00Z',
          version: 1,
          reactions: [],
        },
      ],
      new Map([
        ['e1', 'Dhiraj'],
        ['e2', 'Sneha Verma'],
      ]),
    );

    expect(mapped).toHaveLength(1);
    expect(mapped[0].by).toBe('Dhiraj');
    expect(mapped[0].re).toEqual({ '👍': ['Sneha Verma'] });
    expect(mapped[0].rp).toHaveLength(1);
    expect(mapped[0].rp?.[0].text).toBe('Child reply');
  });

  test('markAllNotificationsRead marks only unread notifications', async () => {
    const fetchMock = global.fetch as jest.Mock;
    fetchMock.mockResolvedValue(response({ data: { id: 'n1', readAt: '2026-12-16T00:00:00Z' } }));

    await markAllNotificationsRead([
      { id: 'n1', readAt: null },
      { id: 'n2', readAt: '2026-12-15T10:00:00Z' },
      { id: 'n3' },
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/notifications\/n1\/read$/);
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/notifications\/n3\/read$/);
  });
});
