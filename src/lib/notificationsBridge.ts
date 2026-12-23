import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { request } from './api';

let handlerConfigured = false;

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
      });
    }
    const existing = await Notifications.getPermissionsAsync();
    if (existing.status === 'granted') return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.status === 'granted';
  } catch {
    return false;
  }
}

export async function showLocalNotification(params: {
  title: string;
  body?: string;
  data?: Record<string, unknown>;
}) {
  if (Platform.OS === 'web') return;
  configureNotificationHandler();
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: params.title,
        body: params.body || undefined,
        sound: 'default',
        data: params.data || {},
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
    await request('/notifications/push-token', {
      method: 'POST',
      body: JSON.stringify({ token, platform: Platform.OS }),
    });
    return token;
  } catch {
    return null;
  }
}

export function subscribeNotificationTap(
  onTap: (data: { entityType?: string; entityId?: string }) => void,
): () => void {
  if (Platform.OS === 'web') return () => {};
  try {
    const sub = Notifications.addNotificationResponseReceivedListener(response => {
      const data = (response.notification.request.content.data || {}) as {
        entityType?: string;
        entityId?: string;
      };
      onTap(data);
    });
    return () => sub.remove();
  } catch {
    return () => {};
  }
}
