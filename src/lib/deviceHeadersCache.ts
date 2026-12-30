export type DeviceIdentity = {
  deviceId: string;
  platform: 'android' | 'ios' | 'web' | 'unknown';
  deviceName: string | null;
  model: string | null;
  manufacturer: string | null;
  osVersion: string | null;
  appVersion: string | null;
  appBuild: string | null;
};

let cachedIdentity: DeviceIdentity | null = null;

export function setCachedDeviceIdentity(identity: DeviceIdentity | null): void {
  cachedIdentity = identity;
}

export function getCachedDeviceIdentity(): DeviceIdentity | null {
  return cachedIdentity;
}

export function getCachedDeviceHeaders(): Record<string, string> {
  const id = cachedIdentity;
  if (!id) return {};
  const headers: Record<string, string> = {
    'X-Device-Id': id.deviceId,
    'X-Device-Platform': id.platform,
  };
  if (id.deviceName) headers['X-Device-Name'] = id.deviceName;
  if (id.model) headers['X-Device-Model'] = id.model;
  if (id.manufacturer) headers['X-Device-Manufacturer'] = id.manufacturer;
  if (id.osVersion) headers['X-Device-Os-Version'] = id.osVersion;
  if (id.appVersion) headers['X-App-Version'] = id.appVersion;
  if (id.appBuild) headers['X-App-Build'] = id.appBuild;
  return headers;
}
