jest.mock('../src/lib/api', () => ({ request: jest.fn() }));
import { request } from '../src/lib/api';
import { getMyNotifications, markNotificationRead } from '../src/services/notifications';

const mockRequest = request as jest.Mock;
const user = { id: 'user-1', employeeId: 'employee-1', email: null, displayName: 'User', role: { key: 'ADMIN', name: 'Admin' } };
beforeEach(() => mockRequest.mockReset());

test('loads all pages and excludes other recipients when the backend returns admin-visible notifications', async () => {
  mockRequest.mockResolvedValueOnce({ data: [{ id: 'n1', recipientIds: ['employee-1'] }, { id: 'n2', recipientIds: ['other'] }], meta: { page: 1, pageSize: 2, total: 3 } });
  mockRequest.mockResolvedValueOnce({ data: [{ id: 'n3', ownerId: 'user-1' }], meta: { page: 2, pageSize: 2, total: 3 } });
  const rows = await getMyNotifications(user);
  expect(rows.map(row => row.id)).toEqual(['n1', 'n3']);
  expect(mockRequest).toHaveBeenCalledTimes(2);
  expect(mockRequest.mock.calls[1][0]).toContain('page=2');
});
test('marks the chosen notification read through the server', async () => {
  mockRequest.mockResolvedValue({ data: { id: 'n/1', readAt: '2026-01-01' } });
  await markNotificationRead('n/1');
  expect(mockRequest).toHaveBeenCalledWith('/notifications/n%2F1/read', { method: 'POST' });
});
