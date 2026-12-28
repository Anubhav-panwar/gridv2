import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { request } from './api';
import { getDeviceIdentity } from './deviceIdentity';

const PUSH_TOKEN_KEY = 'grid.push.registered_token.v1';

let handlerConfigured = false;
let lastRegisteredToken: string | null = null;
const handledResponseIds = new Set<string>();
const recentRemoteFingerprints = new Map<string, number>();

export type PushNotificationTapPayload = {
  entityType?: string;
  entityId?: string;
  type?: string;
  title?: string;
  segment?: string;
  eventKey?: string;
};

export function normalizePushFingerprint(params: {
  title?: string;
  body?: string;
  entityType?: string;
  entityId?: string;
}): string {
  const t = String(params.title || '').trim().toLowerCase();
  const b = String(params.body || '').replace(/\*\*/g, '').trim().toLowerCase().slice(0, 100);
  const et = String(params.entityType || '').trim().toLowerCase();
  const ei = String(params.entityId || '').trim();
  return `${et}|${ei}|${t}|${b}`;
}

export function recordReceivedPushFingerprint(params: {
  title?: string;
  body?: string;
  entityType?: string;
  entityId?: string;
}): void {
  const fp = normalizePushFingerprint(params);
  const now = Date.now();
  recentRemoteFingerprints.set(fp, now);
  // Trim stale fingerprints older than 10 minutes
  for (const [k, ts] of recentRemoteFingerprints.entries()) {
    if (now - ts > 10 * 60 * 1000) recentRemoteFingerprints.delete(k);
  }
}

export function wasPushRecentlyReceived(
  params: { title?: string; body?: string; entityType?: string; entityId?: string },
  windowMs = 5 * 60 * 1000,
): boolean {
  const fp = normalizePushFingerprint(params);
  const ts = recentRemoteFingerprints.get(fp);
  if (!ts) return false;
  return Date.now() - ts <= windowMs;
}

export function clearPushBridgeMemory() {
  lastRegisteredToken = null;
  handledResponseIds.clear();
  recentRemoteFingerprints.clear();
}

export function configureNotificationHandler() {
  if (handlerConfigured || Platform.OS === 'web') return;
  handlerConfigured = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });
  } catch {
    // Ignore in environments without native notification module (e.g. Jest)
  }
}

export async function ensureNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  configureNotificationHandler();
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Grid Notifications',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        vibrationPattern: [0, 200, 120, 200],
      });
      await Notifications.setNotificationChannelAsync('urgent', {
        name: 'Urgent Alerts',
        importance: Notifications.AndroidImportance.MAX,
        sound: 'default',
        vibrationPattern: [0, 250, 150, 250],
      });
    }
    const existing = await Notifications.getPermissionsAsync();
    if (existing.status === 'granted') return true;
    const requested = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
      },
    });
    return requested.status === 'granted';
  } catch {
    return false;
  }
}

export async function getNotificationPermissionSummary(): Promise<{
  granted: boolean;
  token: string | null;
  platform: string;
}> {
  if (Platform.OS === 'web') {
    return { granted: false, token: null, platform: 'web' };
  }
  let granted = false;
  try {
    const perm = await Notifications.getPermissionsAsync();
    granted = perm.status === 'granted';
  } catch {
    granted = false;
  }
  let token = lastRegisteredToken;
  if (!token) {
    try {
      token = await SecureStore.getItemAsync(PUSH_TOKEN_KEY);
    } catch {
      token = null;
    }
  }
  return { granted, token, platform: Platform.OS };
}

export async function showLocalNotification(params: {
  title: string;
  body?: string;
  data?: Record<string, unknown>;
  urgent?: boolean;
}) {
  if (Platform.OS === 'web') return;
  const fp = normalizePushFingerprint({
    title: params.title,
    body: params.body,
    entityType: typeof params.data?.entityType === 'string' ? params.data.entityType : undefined,
    entityId: typeof params.data?.entityId === 'string' ? params.data.entityId : undefined,
  });
  if (wasPushRecentlyReceived({
    title: params.title,
    body: params.body,
    entityType: typeof params.data?.entityType === 'string' ? params.data.entityType : undefined,
    entityId: typeof params.data?.entityId === 'string' ? params.data.entityId : undefined,
  })) {
    return;
  }
  recentRemoteFingerprints.set(fp, Date.now());
  configureNotificationHandler();
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: params.title,
        body: params.body || undefined,
        sound: 'default',
        data: params.data || {},
        ...(Platform.OS === 'android' ? { channelId: params.urgent ? 'urgent' : 'default' } : {}),
      },
      trigger: null,
    });
  } catch {
    // Best-effort local notification banner
  }
}

export async function syncBadgeCount(count: number) {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.setBadgeCountAsync(Math.max(0, count));
  } catch {
    // Ignore if unsupported on current runtime
  }
}

export async function registerExpoPushToken(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  const granted = await ensureNotificationPermissions();
  if (!granted) return null;
  try {
    const projectId =
      (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ||
      (Constants as unknown as { easConfig?: { projectId?: string } }).easConfig?.projectId;
    const tokenRes = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    const token = tokenRes?.data?.trim();
    if (!token) return null;
    const device = await getDeviceIdentity();
    await request('/notifications/push-token', {
      method: 'POST',
      body: JSON.stringify({
        token,
        platform: device.platform,
        deviceId: device.deviceId,
        deviceName: device.deviceName,
        model: device.model,
        manufacturer: device.manufacturer,
        osVersion: device.osVersion,
        appVersion: device.appVersion,
        appBuild: device.appBuild,
      }),
    });
    lastRegisteredToken = token;
    await SecureStore.setItemAsync(PUSH_TOKEN_KEY, token).catch(() => undefined);
    return token;
  } catch (err) {
    console.warn('[push] token registration failed:', err instanceof Error ? err.message : String(err));
    return null;
  }
}

export async function unregisterExpoPushToken(): Promise<void> {
  if (Platform.OS === 'web') return;
  let token = lastRegisteredToken;
  if (!token) {
    try {
      token = await SecureStore.getItemAsync(PUSH_TOKEN_KEY);
    } catch {
      token = null;
    }
  }
  lastRegisteredToken = null;
  await SecureStore.deleteItemAsync(PUSH_TOKEN_KEY).catch(() => undefined);
  if (!token) return;
  try {
    await request(`/notifications/push-token?token=${encodeURIComponent(token)}`, {
      method: 'DELETE',
    });
  } catch {
    // Non-fatal during offline sign-out
  }
}

export function subscribeNotificationReceived(): () => void {
  if (Platform.OS === 'web') return () => {};
  try {
    const sub = Notifications.addNotificationReceivedListener(notification => {
      const reqContent = notification.request?.content;
      const data = (reqContent?.data || {}) as Record<string, unknown>;
      recordReceivedPushFingerprint({
        title: typeof reqContent?.title === 'string' ? reqContent.title : undefined,
        body: typeof reqContent?.body === 'string' ? reqContent.body : undefined,
        entityType: typeof data.entityType === 'string' ? data.entityType : undefined,
        entityId: typeof data.entityId === 'string' ? data.entityId : undefined,
      });
    });
    return () => sub.remove();
  } catch {
    return () => {};
  }
}

export function subscribeNotificationTap(
  onTap: (data: PushNotificationTapPayload) => void,
): () => void {
  if (Platform.OS === 'web') return () => {};
  const deliverResponse = (response: Notifications.NotificationResponse | null | undefined) => {
    if (!response) return;
    const reqId = response.notification?.request?.identifier;
    if (reqId && handledResponseIds.has(reqId)) return;
    if (reqId) handledResponseIds.add(reqId);
    const content = response.notification?.request?.content;
    const data = (content?.data || {}) as PushNotificationTapPayload;
    onTap({
      ...data,
      title: data.title || (typeof content?.title === 'string' ? content.title : undefined),
    });
  };

  try {
    if (typeof Notifications.getLastNotificationResponseAsync === 'function') {
      void Notifications.getLastNotificationResponseAsync()
        .then(deliverResponse)
        .catch(() => undefined);
    }
    const sub = Notifications.addNotificationResponseReceivedListener(deliverResponse);
    return () => sub.remove();
  } catch {
    return () => {};
  }
}
