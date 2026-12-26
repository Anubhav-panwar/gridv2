import { request } from '../lib/api';
import type { AuthUser } from '../auth/store';

export type NotificationRecord = {
  id: string;
  title?: string;
  message?: string;
  readAt?: string | null;
  createdAt?: string;
  recipientIds?: string[];
  ownerId?: string;
  entityId?: string;
  entityType?: string;
  kind?: string;
  type?: string;
  eventKey?: NotificationEventKey;
  urgent?: boolean;
};

export type NotificationChannelKey = 'App' | 'Email' | 'WhatsApp';

export type NotificationEventKey =
  | 't_assign'
  | 't_remind'
  | 't_due'
  | 't_over'
  | 't_ment'
  | 'l_assign'
  | 'l_fu'
  | 'l_stage'
  | 'v_apply'
  | 'v_dec'
  | 'v_app'
  | 'a_late'
  | 'a_sig'
  | 'a_stop'
  | 'n_new'
  | 'n_unread';

export type NotificationEventCategory =
  | 'Tasks'
  | 'Leads'
  | 'Leave'
  | 'Attendance & field'
  | 'Announcements';

export type NotificationEventCatalogEntry = {
  key: NotificationEventKey;
  category: NotificationEventCategory;
  label: string;
  who: string;
  defaultChannels: Record<NotificationChannelKey, boolean>;
  urgent?: boolean;
};

export const NOTIFICATION_EVENT_CATALOG: NotificationEventCatalogEntry[] = [
  // Tasks
  {
    key: 't_assign',
    category: 'Tasks',
    label: 'Task assigned to you',
    who: 'The assignee',
    defaultChannels: { App: true, Email: true, WhatsApp: false },
  },
  {
    key: 't_remind',
    category: 'Tasks',
    label: 'Reminder sent by a manager',
    who: 'The person reminded',
    defaultChannels: { App: true, Email: false, WhatsApp: true },
  },
  {
    key: 't_due',
    category: 'Tasks',
    label: 'Task due today',
    who: 'The assignee',
    defaultChannels: { App: true, Email: false, WhatsApp: false },
  },
  {
    key: 't_over',
    category: 'Tasks',
    label: 'Task overdue',
    who: 'The assignee and their manager',
    defaultChannels: { App: true, Email: true, WhatsApp: false },
    urgent: true,
  },
  {
    key: 't_ment',
    category: 'Tasks',
    label: '@mention in a comment',
    who: 'The person mentioned',
    defaultChannels: { App: true, Email: true, WhatsApp: false },
  },
  // Leads
  {
    key: 'l_assign',
    category: 'Leads',
    label: 'Lead assigned to you',
    who: 'The sales engineer',
    defaultChannels: { App: true, Email: true, WhatsApp: false },
  },
  {
    key: 'l_fu',
    category: 'Leads',
    label: 'Follow-up due',
    who: 'The lead owner',
    defaultChannels: { App: true, Email: false, WhatsApp: true },
  },
  {
    key: 'l_stage',
    category: 'Leads',
    label: 'Lead stage changed',
    who: 'The lead owner’s manager',
    defaultChannels: { App: true, Email: false, WhatsApp: false },
  },
  // Leave
  {
    key: 'v_apply',
    category: 'Leave',
    label: 'Leave applied',
    who: 'The approver',
    defaultChannels: { App: true, Email: true, WhatsApp: false },
  },
  {
    key: 'v_dec',
    category: 'Leave',
    label: 'Leave approved or rejected',
    who: 'The member',
    defaultChannels: { App: true, Email: true, WhatsApp: true },
  },
  {
    key: 'v_app',
    category: 'Leave',
    label: 'Appeal against a rejected leave',
    who: 'The approver and admins',
    defaultChannels: { App: true, Email: true, WhatsApp: false },
    urgent: true,
  },
  // Attendance & field
  {
    key: 'a_late',
    category: 'Attendance & field',
    label: 'Late check-in',
    who: 'The person’s manager',
    defaultChannels: { App: true, Email: false, WhatsApp: false },
  },
  {
    key: 'a_sig',
    category: 'Attendance & field',
    label: 'No location for 30 min while on duty',
    who: 'The person’s manager',
    defaultChannels: { App: true, Email: false, WhatsApp: true },
    urgent: true,
  },
  {
    key: 'a_stop',
    category: 'Attendance & field',
    label: 'Unplanned stop over 20 min',
    who: 'The person’s manager',
    defaultChannels: { App: true, Email: false, WhatsApp: false },
  },
  // Announcements
  {
    key: 'n_new',
    category: 'Announcements',
    label: 'New announcement',
    who: 'Everyone in the audience',
    defaultChannels: { App: true, Email: true, WhatsApp: true },
  },
  {
    key: 'n_unread',
    category: 'Announcements',
    label: 'Still unread after 24 h',
    who: 'People who haven’t read it',
    defaultChannels: { App: true, Email: false, WhatsApp: true },
  },
];

export type NotificationEventSettingItem = {
  key: NotificationEventKey | string;
  label?: string;
  App?: boolean;
  Email?: boolean;
  WhatsApp?: boolean;
  channels?: string[];
};

export type NotificationSettings = {
  events?: Array<NotificationEventSettingItem | string>;
  quietHoursEnabled?: boolean;
  quietFrom?: string | null;
  quietUntil?: string | null;
  urgentBypass?: boolean;
  digestEnabled?: boolean;
  digestTime?: string | null;
  version?: number;
};

export type NormalizedNotificationEventRule = {
  key: NotificationEventKey;
  category: NotificationEventCategory;
  label: string;
  who: string;
  urgent: boolean;
  App: boolean;
  Email: boolean;
  WhatsApp: boolean;
};

export type NormalizedNotificationSettings = {
  events: NormalizedNotificationEventRule[];
  quietHoursEnabled: boolean;
  quietFrom: string;
  quietUntil: string;
  urgentBypass: boolean;
  digestEnabled: boolean;
  digestTime: string;
  version: number;
};

export function defaultNotificationSettings(): NormalizedNotificationSettings {
  return {
    events: NOTIFICATION_EVENT_CATALOG.map(c => ({
      key: c.key,
      category: c.category,
      label: c.label,
      who: c.who,
      urgent: Boolean(c.urgent),
      App: c.defaultChannels.App,
      Email: c.defaultChannels.Email,
      WhatsApp: c.defaultChannels.WhatsApp,
    })),
    quietHoursEnabled: true,
    quietFrom: '21:00',
    quietUntil: '08:00',
    urgentBypass: true,
    digestEnabled: true,
    digestTime: '08:30',
    version: 1,
  };
}

export function normalizeNotificationSettings(raw?: NotificationSettings | null): NormalizedNotificationSettings {
  const base = defaultNotificationSettings();
  if (!raw || typeof raw !== 'object') return base;

  const rawEvents = Array.isArray(raw.events) ? raw.events : [];
  const byKey = new Map<string, NotificationEventSettingItem>();
  const stringSet = new Set<string>();
  for (const item of rawEvents) {
    if (typeof item === 'string') {
      stringSet.add(item);
    } else if (item && typeof item === 'object' && item.key) {
      byKey.set(String(item.key), item);
    }
  }

  const normalizedEvents: NormalizedNotificationEventRule[] = base.events.map(def => {
    const obj = byKey.get(def.key);
    if (obj) {
      const chans = Array.isArray(obj.channels) ? new Set(obj.channels) : null;
      return {
        ...def,
        App: typeof obj.App === 'boolean' ? obj.App : chans ? chans.has('App') : def.App,
        Email: typeof obj.Email === 'boolean' ? obj.Email : chans ? chans.has('Email') : def.Email,
        WhatsApp: typeof obj.WhatsApp === 'boolean' ? obj.WhatsApp : chans ? chans.has('WhatsApp') : def.WhatsApp,
      };
    }
    if (rawEvents.length > 0 && stringSet.size > 0 && !byKey.size) {
      // Legacy string-list encoding (e.g. ["t_assign", "n_new"] or ["t_assign.App"])
      const hasAnyChannelPrefix = [...stringSet].some(s => s.includes('.'));
      if (hasAnyChannelPrefix) {
        return {
          ...def,
          App: stringSet.has(`${def.key}.App`) || stringSet.has(def.key),
          Email: stringSet.has(`${def.key}.Email`),
          WhatsApp: stringSet.has(`${def.key}.WhatsApp`),
        };
      }
      return {
        ...def,
        App: stringSet.has(def.key),
      };
    }
    return def;
  });

  return {
    events: normalizedEvents,
    quietHoursEnabled: typeof raw.quietHoursEnabled === 'boolean' ? raw.quietHoursEnabled : base.quietHoursEnabled,
    quietFrom: raw.quietFrom || base.quietFrom,
    quietUntil: raw.quietUntil || base.quietUntil,
    urgentBypass: typeof raw.urgentBypass === 'boolean' ? raw.urgentBypass : base.urgentBypass,
    digestEnabled: typeof raw.digestEnabled === 'boolean' ? raw.digestEnabled : base.digestEnabled,
    digestTime: raw.digestTime || base.digestTime,
    version: typeof raw.version === 'number' && raw.version > 0 ? raw.version : 1,
  };
}

export function serializeNotificationSettings(norm: NormalizedNotificationSettings) {
  return {
    events: norm.events.map(e => ({
      key: e.key,
      label: e.label,
      App: e.App,
      Email: e.Email,
      WhatsApp: e.WhatsApp,
      channels: (['App', 'Email', 'WhatsApp'] as NotificationChannelKey[]).filter(c => e[c]),
    })),
    quietHoursEnabled: norm.quietHoursEnabled,
    quietFrom: norm.quietFrom,
    quietUntil: norm.quietUntil,
    urgentBypass: norm.urgentBypass,
    digestEnabled: norm.digestEnabled,
    digestTime: norm.digestTime,
    version: norm.version,
  };
}

export function isEventChannelEnabled(
  settings: NotificationSettings | NormalizedNotificationSettings | null | undefined,
  eventKey: NotificationEventKey,
  channel: NotificationChannelKey = 'App',
): boolean {
  const norm =
    settings && Array.isArray((settings as NormalizedNotificationSettings).events) &&
    (settings as NormalizedNotificationSettings).events.every(e => typeof e === 'object' && 'App' in e && 'category' in e)
      ? (settings as NormalizedNotificationSettings)
      : normalizeNotificationSettings(settings as NotificationSettings | null | undefined);
  const found = norm.events.find(e => e.key === eventKey);
  return found ? Boolean(found[channel]) : true;
}

export function isWithinQuietHours(
  settings: NotificationSettings | NormalizedNotificationSettings | null | undefined,
  now = new Date(),
  timeZone = 'Asia/Kolkata',
): boolean {
  const norm =
    settings && 'quietHoursEnabled' in settings && typeof settings.quietHoursEnabled === 'boolean' && typeof settings.quietFrom === 'string'
      ? (settings as NormalizedNotificationSettings)
      : normalizeNotificationSettings(settings as NotificationSettings | null | undefined);
  if (!norm.quietHoursEnabled) return false;
  const from = norm.quietFrom || '21:00';
  const until = norm.quietUntil || '08:00';
  let hhmm = '12:00';
  try {
    hhmm = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);
  } catch {
    hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  }
  return from > until ? hhmm >= from || hhmm < until : hhmm >= from && hhmm < until;
}

type Page = { data: NotificationRecord[]; meta: { page: number; pageSize: number; total: number } };

export async function getMyNotifications(user: AuthUser, signal?: AbortSignal): Promise<NotificationRecord[]> {
  const items: NotificationRecord[] = [];
  let page = 1;
  for (;;) {
    const result = await request<Page>(`/notifications?page=${page}&pageSize=200`, { signal });
    if (!Array.isArray(result.data) || !result.meta) throw new Error('Invalid notifications response.');
    items.push(...result.data);
    if (items.length >= result.meta.total || result.data.length === 0) break;
    page++;
  }
  // The backend returns all visible notifications for Admin; scope strictly to the signed-in recipient and deduplicate IDs.
  const ids = new Set([user.id, user.employeeId].filter((x): x is string => Boolean(x)));
  const seen = new Set<string>();
  const filtered: NotificationRecord[] = [];
  for (const n of items) {
    if (!n?.id || seen.has(n.id)) continue;
    const isForMe = n.recipientIds?.some(id => ids.has(id)) || (Boolean(n.ownerId) && ids.has(String(n.ownerId)));
    if (!isForMe) continue;
    seen.add(n.id);
    filtered.push(n);
  }
  return filtered.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

export function markNotificationRead(id: string) {
  return request<{ data: NotificationRecord }>(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });
}

export async function markAllNotificationsRead(notifications: NotificationRecord[]): Promise<NotificationRecord[]> {
  const unread = notifications.filter(n => !n.readAt);
  if (!unread.length) return [];
  const results = await Promise.all(unread.map(n => markNotificationRead(n.id)));
  return results.map(r => r.data);
}

export function getNotificationSettings(signal?: AbortSignal) {
  return request<{ data: NotificationSettings }>('/settings/notifications', { signal });
}

export function updateNotificationSettings(
  body: Omit<NotificationSettings, 'events' | 'version'> & {
    events: Array<NotificationEventSettingItem | string>;
    version: number;
  },
) {
  return request<{ data: NotificationSettings }>('/settings/notifications', {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export function unregisterPushTokenRequest(token: string) {
  return request<{ data: { unregistered: boolean } }>(
    `/notifications/push-token?token=${encodeURIComponent(token)}`,
    { method: 'DELETE' },
  );
}
