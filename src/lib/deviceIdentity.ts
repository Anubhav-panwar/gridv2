import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import {
  getCachedDeviceHeaders,
  getCachedDeviceIdentity,
  setCachedDeviceIdentity,
  type DeviceIdentity,
} from './deviceHeadersCache';

export type { DeviceIdentity };
export { getCachedDeviceHeaders, getCachedDeviceIdentity };

const DEVICE_ID_KEY = 'grid.device.id.v1';

let pendingPromise: Promise<DeviceIdentity> | null = null;

function generateUuidV4(): string {
  const cryptoObj = (globalThis as { crypto?: { randomUUID?: () => string; getRandomValues?: (arr: Uint8Array) => Uint8Array } }).crypto;
  if (typeof cryptoObj?.randomUUID === 'function') {
    return cryptoObj.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof cryptoObj?.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function readHardwareMeta() {
  const platform: DeviceIdentity['platform'] =
    Platform.OS === 'android' || Platform.OS === 'ios' || Platform.OS === 'web' ? Platform.OS : 'unknown';
  const rnConstants = (Platform.constants || {}) as Record<string, unknown>;
  const model =
    typeof rnConstants.Model === 'string' && rnConstants.Model.trim()
      ? rnConstants.Model.trim().slice(0, 120)
      : typeof rnConstants.model === 'string' && rnConstants.model.trim()
        ? rnConstants.model.trim().slice(0, 120)
        : null;
  const manufacturer =
    typeof rnConstants.Manufacturer === 'string' && rnConstants.Manufacturer.trim()
      ? rnConstants.Manufacturer.trim().slice(0, 120)
      : typeof rnConstants.Brand === 'string' && rnConstants.Brand.trim()
        ? rnConstants.Brand.trim().slice(0, 120)
        : platform === 'ios'
          ? 'Apple'
          : null;
  const deviceNameRaw =
    typeof Constants.deviceName === 'string' && Constants.deviceName.trim()
      ? Constants.deviceName.trim()
      : model
        ? [manufacturer, model].filter(Boolean).join(' ')
        : null;
  const osVersion = Platform.Version != null ? String(Platform.Version).slice(0, 64) : null;
  const appVersion =
    (typeof Constants.expoConfig?.version === 'string' && Constants.expoConfig.version.trim()) ||
    (typeof (Constants as unknown as { nativeAppVersion?: string }).nativeAppVersion === 'string' &&
      (Constants as unknown as { nativeAppVersion?: string }).nativeAppVersion!.trim()) ||
    '0.1.0';
  const buildRaw =
    platform === 'android'
      ? Constants.expoConfig?.android?.versionCode
      : platform === 'ios'
        ? Constants.expoConfig?.ios?.buildNumber
        : undefined;
  const nativeBuild = (Constants as unknown as { nativeBuildVersion?: string }).nativeBuildVersion;
  const appBuild = buildRaw != null ? String(buildRaw).slice(0, 64) : nativeBuild ? String(nativeBuild).slice(0, 64) : null;

  return {
    platform,
    deviceName: deviceNameRaw ? deviceNameRaw.slice(0, 120) : null,
    model,
    manufacturer,
    osVersion,
    appVersion: appVersion.slice(0, 64),
    appBuild,
  };
}

export async function getDeviceIdentity(): Promise<DeviceIdentity> {
  const existing = getCachedDeviceIdentity();
  if (existing) return existing;
  if (pendingPromise) return pendingPromise;

  pendingPromise = (async () => {
    const meta = readHardwareMeta();
    let storedId: string | null = null;
    if (Platform.OS !== 'web') {
      try {
        storedId = await SecureStore.getItemAsync(DEVICE_ID_KEY);
      } catch {
        storedId = null;
      }
    } else if (typeof localStorage !== 'undefined') {
      try {
        storedId = localStorage.getItem(DEVICE_ID_KEY);
      } catch {
        storedId = null;
      }
    }
    const cleanStored = storedId && storedId.trim() && !['android', 'ios', 'web'].includes(storedId.trim().toLowerCase())
      ? storedId.trim().slice(0, 191)
      : null;
    const deviceId = cleanStored || `${meta.platform}-${generateUuidV4()}`;
    if (!cleanStored) {
      if (Platform.OS !== 'web') {
        await SecureStore.setItemAsync(DEVICE_ID_KEY, deviceId).catch(() => undefined);
      } else if (typeof localStorage !== 'undefined') {
        try { localStorage.setItem(DEVICE_ID_KEY, deviceId); } catch {}
      }
    }
    const resolved: DeviceIdentity = { deviceId, ...meta };
    setCachedDeviceIdentity(resolved);
    return resolved;
  })().finally(() => {
    pendingPromise = null;
  });

  return pendingPromise;
}

export async function getDeviceId(): Promise<string> {
  return (await getDeviceIdentity()).deviceId;
}
