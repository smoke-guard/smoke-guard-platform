import { API_BASE } from './config.js';

const ACCESS = 'sg.accessToken';
const REFRESH = 'sg.refreshToken';

const storage = {
  get: (key) => {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set: (key, value) => {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch { /* private mode: the session simply ends with the tab */ }
  },
};

let accessToken = storage.get(ACCESS);
let refreshing = null;
let onSignedOut = () => {};

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const getAccessToken = () => accessToken;
export const hasSession = () => Boolean(storage.get(REFRESH));
export const whenSignedOut = (callback) => { onSignedOut = callback; };

function saveTokens(access, refresh) {
  accessToken = access;
  storage.set(ACCESS, access);
  if (refresh !== undefined) storage.set(REFRESH, refresh);
}

async function send(method, path, body, token) {
  const res = await fetch(API_BASE + path, {
    method,
    headers: {
      ...(body !== undefined && { 'content-type': 'application/json' }),
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return { status: 204, json: null };
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

// Several requests can expire at once; they all wait for the same refresh.
export function refreshAccessToken() {
  refreshing ??= (async () => {
    const refresh = storage.get(REFRESH);
    if (!refresh) throw new ApiError(401, 'Not signed in');
    const { status, json } = await send('POST', '/auth/token', { token: refresh });
    if (status !== 200) throw new ApiError(status, json?.message || 'Session expired');
    saveTokens(json.data.accessToken);
    return json.data.accessToken;
  })().finally(() => { refreshing = null; });
  return refreshing;
}

export async function request(method, path, body) {
  let result = await send(method, path, body, accessToken);
  // The server answers 401 without a token and 403 for an expired one.
  if ((result.status === 401 || result.status === 403) && /token/i.test(result.json?.message ?? '')) {
    try {
      await refreshAccessToken();
    } catch {
      signOutLocally();
      throw new ApiError(401, 'Phiên đăng nhập đã hết hạn');
    }
    result = await send(method, path, body, accessToken);
  }
  if (result.status >= 400) throw new ApiError(result.status, result.json?.message || `HTTP ${result.status}`);
  return result.json?.data ?? null;
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body = {}) => request('POST', path, body),
  patch: (path, body) => request('PATCH', path, body),
  del: (path) => request('DELETE', path),
};

export async function login(email, password) {
  const { status, json } = await send('POST', '/auth/login', { email, password });
  if (status !== 200) throw new ApiError(status, json?.message || 'Login failed');
  saveTokens(json.data.accessToken, json.data.refreshToken);
  return json.data.user;
}

function signOutLocally(expired = true) {
  saveTokens(null, null);
  onSignedOut(expired);
}

export async function logout(expired = false) {
  const refresh = storage.get(REFRESH);
  if (refresh && !expired) await send('DELETE', '/auth/logout', { token: refresh }).catch(() => {});
  signOutLocally(expired);
}
