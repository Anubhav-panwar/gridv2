import { API_BASE, getBearerTokenSync } from '../lib/api';

export type TrackingSocketState = 'live' | 'connecting' | 'polling';

export type TrackingSocketLocationEvent = {
  employeeId: string;
  sessionId?: string;
  latitude: number;
  longitude: number;
  accuracyMetres?: number | null;
  speedMetresPerSecond?: number | null;
  headingDegrees?: number | null;
  capturedAt?: string;
  timestamp?: string;
  status?: string;
};

export type TrackingSocketStatusEvent = {
  employeeId: string;
  status: string;
};

export function resolveTrackingSocketWsUrl(): string {
  const configured = (process.env.EXPO_PUBLIC_SOCKET_URL || '').trim();
  const baseOrigin = configured || API_BASE.replace(/\/api\/v1\/?$/, '');
  const cleanOrigin = baseOrigin.replace(/\/+$/, '');
  const wsOrigin = cleanOrigin
    .replace(/^https:\/\//i, 'wss://')
    .replace(/^http:\/\//i, 'ws://');
  return `${wsOrigin}/socket.io/?EIO=4&transport=websocket`;
}

export function subscribeLiveTrackingSocket(params: {
  enabled: boolean;
  onLocation?: (event: TrackingSocketLocationEvent) => void;
  onStatus?: (event: TrackingSocketStatusEvent) => void;
  onStateChange?: (state: TrackingSocketState) => void;
}): () => void {
  if (!params.enabled || typeof WebSocket === 'undefined') {
    params.onStateChange?.('polling');
    return () => {};
  }

  let closedByCaller = false;
  let socket: WebSocket | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let attempt = 0;

  const scheduleReconnect = () => {
    if (closedByCaller) return;
    params.onStateChange?.('polling');
    const delayMs = Math.min(30_000, 3_000 * Math.pow(2, Math.min(attempt, 3)));
    attempt += 1;
    retryTimer = setTimeout(() => {
      if (!closedByCaller) connect();
    }, delayMs);
  };

  const connect = () => {
    if (closedByCaller) return;
    params.onStateChange?.('connecting');
    try {
      const url = resolveTrackingSocketWsUrl();
      socket = new WebSocket(url);
    } catch {
      scheduleReconnect();
      return;
    }

    socket.onmessage = evt => {
      const raw = typeof evt.data === 'string' ? evt.data : '';
      if (!raw) return;

      // Engine.IO handshake packet
      if (raw.startsWith('0')) {
        const token = getBearerTokenSync();
        const authFrame = token
          ? `40/tracking,${JSON.stringify({ token })}`
          : '40/tracking,';
        try {
          socket?.send(authFrame);
        } catch {
          // Will trigger onclose -> reconnect
        }
        return;
      }

      // Engine.IO ping -> respond with pong
      if (raw === '2') {
        try {
          socket?.send('3');
        } catch {
          // Ignore send failure on closing socket
        }
        return;
      }

      // Socket.IO namespace connect ack
      if (raw.startsWith('40/tracking')) {
        attempt = 0;
        params.onStateChange?.('live');
        return;
      }

      // Socket.IO namespace event packet: 42/tracking,["event", payload]
      if (raw.startsWith('42/tracking,')) {
        try {
          const jsonPart = raw.slice('42/tracking,'.length);
          const parsed = JSON.parse(jsonPart);
          if (!Array.isArray(parsed) || parsed.length < 2) return;
          const [eventName, payload] = parsed;
          if (eventName === 'tracking:connected') {
            attempt = 0;
            params.onStateChange?.('live');
          } else if (eventName === 'tracking:location' && payload && typeof payload === 'object') {
            params.onLocation?.(payload as TrackingSocketLocationEvent);
          } else if (eventName === 'tracking:status' && payload && typeof payload === 'object') {
            params.onStatus?.(payload as TrackingSocketStatusEvent);
          }
        } catch {
          // Ignore malformed event frames
        }
      }
    };

    socket.onerror = () => {
      params.onStateChange?.('polling');
    };

    socket.onclose = () => {
      if (!closedByCaller) {
        scheduleReconnect();
      }
    };
  };

  connect();

  return () => {
    closedByCaller = true;
    if (retryTimer) clearTimeout(retryTimer);
    try {
      socket?.close();
    } catch {
      // Ignore close error
    }
    socket = null;
  };
}
