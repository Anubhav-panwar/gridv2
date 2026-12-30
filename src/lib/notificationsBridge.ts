import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { request } from './api';
import { getDeviceIdentity } from './deviceIdentity';

const PUSH_TOKEN_KEY = 'grid.push.registered_token.v1';
const BACKGROUND_NOTIFICATION_TASK = 'BACKGROUND-NOTIFICATION-TASK';

let handlerConfigured = false;
let channelsConfigured = false;
let lastRegisteredToken: string | null = null;
let lastPushError: string | null = null;
let backgroundTaskRegistered = false;
const handledResponseIds = new Set<string>();
const recentRemoteFingerprints = new Map<string, number>();

export type NotificationPermissionSummary = {
  granted: boolean;
  canAskAgain: boolean;
  token: string | null;
  platform: string;
  lastError: string | null;
  isExpoGoAndroid: boolean;
  backgroundTaskRegistered: boolean;
};

export function isExpoGoAndroidRuntime(): boolean {
  if (Platform.OS !== 'android') return false;
  const c = Constants as unknown as {
    appOwnership?: string | null;
    executionEnvironment?: string | null;
  };
  return c?.appOwnership === 'expo' || c?.executionEnvironment === 'storeClient';
}

// Must be defined at module level before any background notification can arrive.
// Required by expo-notifications SDK 51+ to receive notifications when the app
// is backgrounded or killed.
if (Platform.OS !== 'web') {
  try {
    TaskManager.defineTask(BACKGROUND_NOTIFICATION_TASK, async ({ data, error }: TaskManager.TaskManagerTaskBody) => {
      if (error) return;
      try {
        const notification = (data as { notification?: Notifications.Notification })?.notification;
        const content = notification?.request?.content;
        if (!content) return;
        const d = (content.data || {}) as Record<string, unknown>;
        recordReceivedPushFingerprint({
          title: typeof content.title === 'string' ? content.title : undefined,
          body: typeof content.body === 'string' ? content.body : undefined,
          entityType: typeof d.entityType === 'string' ? d.entityType : undefined,
          entityId: typeof d.entityId === 'string' ? d.entityId : undefined,
        });
      } catch {}
    });
  } catch {}
}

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
  lastPushError = null;
  backgroundTaskRegistered = false;
  channelsConfigured = false;
  handledResponseIds.clear();
  recentRemoteFingerprints.clear();
}

export async function ensureAndroidNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const publicVis = Notifications.AndroidNotificationVisibility?.PUBLIC;
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Grid Notifications',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 200, 120, 200],
      enableVibrate: true,
      enableLights: true,
      lightColor: '#0F4A3A',
      showBadge: true,
      ...(publicVis !== undefined ? { lockscreenVisibility: publicVis } : {}),
    });
    await Notifications.setNotificationChannelAsync('urgent', {
      name: 'Urgent Alerts',
      importance: Notifications.AndroidImportance.MAX,
      sound: 'default',
      vibrationPattern: [0, 250, 150, 250],
      enableVibrate: true,
      enableLights: true,
      lightColor: '#B8332A',
      showBadge: true,
      bypassDnd: true,
      ...(publicVis !== undefined ? { lockscreenVisibility: publicVis } : {}),
    });
    channelsConfigured = true;
  } catch {
    // Non-fatal in test/web environments
  }
}

export function configureNotificationHandler() {
  if (Platform.OS === 'web') return;
  if (Platform.OS === 'android' && !channelsConfigured) {
    void ensureAndroidNotificationChannels();
  }
  if (handlerConfigured) return;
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
  await ensureAndroidNotificationChannels();
  try {
    const existing = await Notifications.getPermissionsAsync();
    const iosProv = Notifications.IosAuthorizationStatus?.PROVISIONAL;
    const isExistingGranted =
      existing.status === 'granted' ||
      (Platform.OS === 'ios' && iosProv !== undefined && existing.ios?.status === iosProv);
    if (isExistingGranted) {
      lastPushError = null;
      return true;
    }
    const requested = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
      },
    });
    const isReqGranted =
      requested.status === 'granted' ||
      (Platform.OS === 'ios' && iosProv !== undefined && requested.ios?.status === iosProv);
    if (!isReqGranted) {
      lastPushError = 'Notification permission is off. Enable notifications in phone Settings.';
    } else {
      lastPushError = null;
    }
    return isReqGranted;
  } catch (err) {
    lastPushError = err instanceof Error ? err.message : 'Unable to request notification permission.';
    return false;
  }
}

export async function getNotificationPermissionSummary(): Promise<NotificationPermissionSummary> {
  const isExpoGoAndroid = isExpoGoAndroidRuntime();
  if (Platform.OS === 'web') {
    return {
      granted: false,
      canAskAgain: false,
      token: null,
      platform: 'web',
      lastError: null,
      isExpoGoAndroid: false,
      backgroundTaskRegistered: false,
    };
  }
  let granted = false;
  let canAskAgain = true;
  try {
    const perm = await Notifications.getPermissionsAsync();
    const iosProv = Notifications.IosAuthorizationStatus?.PROVISIONAL;
    granted =
      perm.status === 'granted' ||
      (Platform.OS === 'ios' && iosProv !== undefined && perm.ios?.status === iosProv);
    if (typeof perm.canAskAgain === 'boolean') canAskAgain = perm.canAskAgain;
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
  return {
    granted,
    canAskAgain,
    token,
    platform: Platform.OS,
    lastError: lastPushError,
    isExpoGoAndroid,
    backgroundTaskRegistered,
  };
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

async function ensureBackgroundNotificationTaskRegistered(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    if (typeof Notifications.registerTaskAsync === 'function') {
      await Notifications.registerTaskAsync(BACKGROUND_NOTIFICATION_TASK);
      backgroundTaskRegistered = true;
    }
  } catch {
    backgroundTaskRegistered = false;
  }
}

async function postPushTokenWithRetry(token: string, device?: Awaited<ReturnType<typeof getDeviceIdentity>> | null): Promise<void> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await request('/notifications/push-token', {
        method: 'POST',
        body: JSON.stringify({
          token,
          platform: device?.platform ?? Platform.OS,
          ...(device ? {
            deviceId: device.deviceId,
            deviceName: device.deviceName,
            model: device.model,
            manufacturer: device.manufacturer,
            osVersion: device.osVersion,
            appVersion: device.appVersion,
            appBuild: device.appBuild,
          } : {}),
        }),
      });
      return;
    } catch (err) {
      lastErr = err;
      if (attempt === 0) {
        await new Promise(resolve => setTimeout(resolve, 400));
      }
    }
  }
  throw lastErr;
}

export async function registerExpoPushToken(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  await ensureBackgroundNotificationTaskRegistered();
  const granted = await ensureNotificationPermissions();
  if (!granted) return null;
  try {
    const projectId =
      (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ||
      (Constants as unknown as { easConfig?: { projectId?: string } }).easConfig?.projectId;
    const tokenRes = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    const token = tokenRes?.data?.trim();
    if (!token) {
      lastPushError = 'Device did not return an Expo push token.';
      return null;
    }
    const device = await getDeviceIdentity().catch(() => null);
    await postPushTokenWithRetry(token, device);
    lastRegisteredToken = token;
    lastPushError = null;
    await SecureStore.setItemAsync(PUSH_TOKEN_KEY, token).catch(() => undefined);
    await ensureBackgroundNotificationTaskRegistered();
    return token;
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err || '');
    if (__DEV__) console.warn('[push] token registration failed:', rawMsg);
    if (isExpoGoAndroidRuntime()) {
      lastPushError =
        'Android remote push is disabled inside Expo Go (SDK 53+). Install a preview/development APK build to receive notifications when the app is closed.';
    } else if (rawMsg) {
      lastPushError = rawMsg;
    } else {
      lastPushError = 'Unable to register device push token.';
    }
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
  lastPushError = null;
  backgroundTaskRegistered = false;
  await SecureStore.deleteItemAsync(PUSH_TOKEN_KEY).catch(() => undefined);
  if (typeof Notifications.unregisterTaskAsync === 'function') {
    await Notifications.unregisterTaskAsync(BACKGROUND_NOTIFICATION_TASK).catch(() => undefined);
  }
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
