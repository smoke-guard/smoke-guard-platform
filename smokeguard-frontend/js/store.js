import { api } from './api.js';
import { isActiveLog } from './format.js';

export const state = {
  me: null,
  universities: [],
  buildings: [],
  gateways: [],
  devices: [],
  logs: [],
  users: [],
  stats: null,
  loaded: false,

  page: '',
  siteId: null,
  sel: null,
  range: '30m',
  series: null,
  q: '',
  sq: '',
  devStatus: '',
  devSite: '',
  pageNo: 1,
  newKey: null,
  editUserId: null,

  online: false,
  lastSync: null,
  offSince: null,
  notify: false,
};

const LOG_LIMIT = 500;

export async function loadAll() {
  const role = state.me.role;
  const requests = {
    me: api.get('/users/me'),
    universities: api.get('/universities'),
    buildings: api.get('/buildings'),
    gateways: api.get('/gateways'),
    devices: api.get('/devices'),
    logs: api.get(`/smoke-logs?days=30&limit=${LOG_LIMIT}`),
    users: role === 'supervisor' ? Promise.resolve([]) : api.get('/users'),
    stats: role === 'manager' ? api.get('/smoke-logs/stats?days=30') : Promise.resolve(null),
  };
  const entries = await Promise.all(Object.entries(requests).map(async ([key, promise]) => [key, await promise]));
  Object.assign(state, Object.fromEntries(entries), { loaded: true, lastSync: Date.now() });
}

export async function reloadStats() {
  if (state.me.role === 'manager') state.stats = await api.get('/smoke-logs/stats?days=30');
}

// ----- lookups -----
export const university = (id) => state.universities.find((u) => u.id === id);
export const building = (id) => state.buildings.find((b) => b.id === id);
export const device = (id) => state.devices.find((d) => d.id === id);
export const gateway = (id) => state.gateways.find((g) => g.id === id);
export const buildingsOf = (universityId) => state.buildings.filter((b) => b.universityId === universityId);

// Supervisors with no zones look after the whole site.
export const myZones = () => (state.me.role === 'supervisor' ? state.me.zones : []);
export const inMyZones = (place) => {
  const zones = myZones();
  return !zones.length || zones.some((z) => z.buildingId === place.buildingId && z.floor === place.floor);
};

export const activeLogs = () => state.logs.filter(isActiveLog);

export function where(place) {
  const parts = [place.name];
  if (place.buildingName) parts.push(`${place.buildingName} tầng ${place.floor}`);
  else if (place.location) parts.push(place.location);
  return parts.join(', ');
}

export const latestFirmware = () =>
  state.devices.map((d) => d.firmwareVersion).filter(Boolean)
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0] ?? null;

// ----- realtime -----
function upsertLog(log) {
  const i = state.logs.findIndex((l) => l.id === log.id);
  if (i >= 0) state.logs[i] = log;
  else state.logs.unshift(log);

  const d = device(log.device.id);
  if (!d) return;
  if (isActiveLog(log)) d.activeSmokeLog = { id: log.id, status: log.status, createdAt: log.createdAt };
  else if (d.activeSmokeLog?.id === log.id) d.activeSmokeLog = null;
}

// Returns what the UI should tell the person, if anything.
export function applyEvent({ type, data }) {
  state.lastSync = Date.now();

  if (type === 'READING') {
    const d = device(data.deviceId);
    if (!d) return null;
    d.latestReading = { ...d.latestReading, ...data };
    d.lastSeenAt = data.createdAt;
    if (d.connection !== 'inactive') d.connection = 'online';
    if (state.series?.deviceId === d.id && state.series.range === '30m') {
      state.series.points.push({ time: data.createdAt, pm25: data.pm25, smoke: data.prediction === 'smoke' });
    }
    return { quiet: true };
  }

  if (type === 'DEVICE_STATUS') {
    const d = device(data.deviceId);
    if (d) Object.assign(d, { connection: data.connection, lastSeenAt: data.lastSeenAt });
    return d && (data.connection === 'offline' || data.connection === 'gateway_offline') ? { offline: d } : null;
  }

  if (type === 'SMOKE_ALERT' || type === 'SMOKE_LOG_UPDATED' || type === 'SMOKE_ESCALATED') {
    const log = data.smokeLog;
    // Supervisors only keep their own floors; the server still sends them updates of those floors.
    if (state.me.role === 'supervisor' && !inMyZones(log.device)) return null;
    upsertLog(log);
    if (type === 'SMOKE_ALERT') return { alert: log };
    if (type === 'SMOKE_ESCALATED') return { escalated: log };
    return { changed: log };
  }
  return null;
}
