export interface ZohoAuthRuntimeInfo {
  platform: string;
  appOwnership?: string | null;
  executionEnvironment?: string | null;
  hasExpoGoConfig?: boolean;
  canHandleCallbackUrl?: boolean;
}

const DEFAULT_WEB_PORTAL_HOSTS = new Set([
  'gridv2.clearenergy.ai',
  'www.gridv2.clearenergy.ai',
  'gridv2.com',
  'www.gridv2.com',
]);

/**
 * Standard Chrome Mobile User-Agent for Android in-app WebView so federated SSO
 * providers (including Google Sign-In inside Zoho Directory) do not reject "; wv".
 */
export const ANDROID_CHROME_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

/**
 * Determines whether Zoho sign-in should run inside an embedded in-app WebView
 * instead of an external browser / Chrome Custom Tabs.
 *
 * On iOS, ASWebAuthenticationSession intercepts gridv2:// callbacks cleanly without
 * needing Info.plist scheme registration in Expo Go.
 * On Android, external Chrome / Custom Tabs visibly open the API/web origin first and
 * can fail to hand gridv2://auth/callback back to the app (both in Expo Go and across
 * Android OEM browsers), leaving the user on the browser/website. Running Zoho login
 * inside the in-app WebView on Android keeps the entire flow inside the app.
 */
export function shouldUseEmbeddedWebViewForZoho(runtime: ZohoAuthRuntimeInfo): boolean {
  return runtime.platform === 'android';
}

/**
 * Detects when an OAuth flow inside the mobile WebView lands on the Grid web portal
 * (for example if the backend fell back to `webUrl` on an expired/invalid OAuth state)
 * so the mobile app intercepts it instead of rendering the website inside the modal.
 */
export function parseWebPortalFallbackUrl(
  rawUrl: string,
  extraHosts: string[] = [],
): {
  isWebFallback: boolean;
  error?: string;
  domain?: string;
} {
  if (!rawUrl || typeof rawUrl !== 'string') return { isWebFallback: false };
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { isWebFallback: false };
    }
    const host = parsed.hostname.toLowerCase();
    const isLocalWebFallback =
      (host === 'localhost' || host === '127.0.0.1') && parsed.port === '3000';
    const matchesExtra = extraHosts.some(h => h.toLowerCase() === host);
    if (!DEFAULT_WEB_PORTAL_HOSTS.has(host) && !isLocalWebFallback && !matchesExtra) {
      return { isWebFallback: false };
    }
    return {
      isWebFallback: true,
      error: parsed.searchParams.get('error')?.trim() || undefined,
      domain: parsed.searchParams.get('domain')?.trim() || undefined,
    };
  } catch {
    return { isWebFallback: false };
  }
}
