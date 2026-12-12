import { WS_URL } from './config.js';
import { getAccessToken, refreshAccessToken } from './api.js';

// Short cap: a guard's screen should not stay disconnected long after the server is back.
const MAX_DELAY_MS = 10000;

// Keeps one WebSocket open and reconnects with backoff when the network or server drops.
export function connectRealtime({ onEvent, onStatus, onSessionEnded }) {
  let socket = null;
  let attempt = 0;
  let timer = null;
  let stopped = false;
  let needsFreshToken = false;

  const schedule = () => {
    if (stopped || timer) return;
    const delay = Math.min(1000 * 2 ** attempt, MAX_DELAY_MS);
    attempt += 1;
    timer = setTimeout(() => { timer = null; open(); }, delay);
  };

  async function open() {
    if (stopped || socket) return;
    try {
      // The socket checks the token only when it connects, so an old one is refreshed first.
      if (needsFreshToken || attempt > 0) await refreshAccessToken();
    } catch (err) {
      // A refused refresh token will never work again; anything else is the network.
      if (err.status === 401 || err.status === 403) {
        onSessionEnded();
        return;
      }
      schedule();
      return;
    }
    needsFreshToken = false;

    const ws = new WebSocket(`${WS_URL}?token=${encodeURIComponent(getAccessToken() ?? '')}`);
    socket = ws;
    ws.onopen = () => {
      attempt = 0;
      onStatus(true);
    };
    ws.onmessage = (message) => {
      try {
        onEvent(JSON.parse(message.data));
      } catch (err) {
        console.error('Bad realtime message', err);
      }
    };
    ws.onclose = (event) => {
      if (socket === ws) socket = null;
      if (event.code === 1008) needsFreshToken = true;
      if (stopped) return;
      onStatus(false);
      schedule();
    };
  }

  const reconnectNow = () => {
    if (stopped || socket?.readyState === WebSocket.OPEN) return;
    clearTimeout(timer);
    timer = null;
    attempt = Math.min(attempt, 1);
    socket?.close();
    socket = null;
    open();
  };

  window.addEventListener('online', reconnectNow);
  window.addEventListener('offline', () => {
    onStatus(false);
    socket?.close();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') reconnectNow();
  });

  open();

  return {
    stop() {
      stopped = true;
      clearTimeout(timer);
      socket?.close();
      socket = null;
    },
  };
}
