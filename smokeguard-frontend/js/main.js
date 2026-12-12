import { api, login, logout, hasSession, whenSignedOut } from './api.js';
import { connectRealtime } from './realtime.js';
import { state, loadAll, reloadStats, applyEvent, university, device, activeLogs, where } from './store.js';
import { esc, clock, friendlyError, LOG_STATUS, ROLE_NAMES, CUSTOMER_TYPES, responseSeconds } from './format.js';
import { liveHTML, staleHTML, drawChart, logWhere, icon } from './views.js';
import { MENUS, PAGES } from './pages.js';
import { alarm, enableNotify, notifyEnabled, unlockSound } from './alarm.js';
import { initTheme } from './theme.js';

const $ = (id) => document.getElementById(id);
let realtime = null;

// ---------- toast ----------
let toastTimer;
function toast(text, tone = '') {
  const el = $('toast');
  el.textContent = text;
  el.className = `toast ${tone}`;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 5000);
}

// ---------- rendering ----------
const menu = () => MENUS[state.me.role];

function renderLive() {
  $('live').innerHTML = liveHTML();
  $('liveM').innerHTML = liveHTML();
}

function renderChrome() {
  const items = menu();
  const n = activeLogs().length;
  const current = state.page === 'site' ? 'sites' : state.page;
  const link = ([id, label, name]) => `<a href="#${id}" class="${current === id ? 'on' : ''}">${icon(name)}${label}${(id === 'alerts' || id === 'fleet') && n ? `<span class="count">${n}</span>` : ''}</a>`;
  $('nav').innerHTML = items.map(link).join('');
  $('tabs').style.setProperty('--n', items.length);
  $('tabs').innerHTML = items.map(link).join('');
  const me = state.me;
  const site = university(me.universityId);
  $('org').innerHTML = me.role === 'admin'
    ? `<b>SmokeGuard</b><span>${state.universities.length} khách hàng</span>`
    : `<b>${esc(site?.name ?? '')}</b><span>${CUSTOMER_TYPES[site?.type] ?? ''}</span>`;
  $('me').innerHTML = `<b>${esc(me.fullName)}</b><span>${ROLE_NAMES[me.role]}</span>
    <button class="linkbtn out" id="logout">Đăng xuất</button>`;
  renderLive();
}

// Re-rendering replaces the page HTML, so typed values, open pickers and focus are carried over.
function snapshotInputs() {
  const page = $('page');
  const values = [...page.querySelectorAll('input[id], select[id], input[name="zone"]')].map((el) => ({
    id: el.id,
    zone: el.id ? null : el.value,
    value: el.value,
    checked: el.checked,
  }));
  const open = [...page.querySelectorAll('details[id][open]')].map((el) => el.id);
  const active = document.activeElement;
  const focus = page.contains(active) && active.id ? { id: active.id, start: active.selectionStart, end: active.selectionEnd } : null;
  return { values, open, focus };
}

function restoreInputs({ values, open, focus }) {
  const page = $('page');
  for (const { id, zone, value, checked } of values) {
    const el = id ? document.getElementById(id) : page.querySelector(`input[name="zone"][value="${zone}"]`);
    if (!el) continue;
    if (el.type === 'checkbox') el.checked = checked;
    else if (el.tagName === 'SELECT' && ![...el.options].some((o) => o.value === value)) continue;
    else el.value = value;
  }
  for (const id of open) $(id)?.setAttribute('open', '');
  if (focus) {
    const el = $(focus.id);
    el?.focus();
    try { if (focus.start != null) el.setSelectionRange(focus.start, focus.end); } catch { /* not a text field */ }
  }
}

function render({ keepInputs = true } = {}) {
  if (!state.me || !state.loaded) return;
  const pages = menu().map((m) => m[0]);
  if (!pages.includes(state.page) && !(state.page === 'site' && state.me.role === 'admin')) state.page = pages[0];
  renderChrome();
  const saved = keepInputs ? snapshotInputs() : null;
  $('page').innerHTML = (state.online ? '' : staleHTML()) + PAGES[state.page]();
  if (saved) restoreInputs(saved);
  syncZoneSummary();
  drawChart();
}

// Readings arrive every few seconds; one redraw per second is plenty.
let renderTimer = null;
function renderSoon() {
  renderTimer ??= setTimeout(() => { renderTimer = null; render(); }, 1000);
}

function go(page, { site = null } = {}) {
  state.page = page;
  if (site) state.siteId = site;
  const hash = page === 'site' ? `#site/${state.siteId}` : `#${page}`;
  if (location.hash !== hash) history.pushState(null, '', hash);
  state.editUserId = null;
  render({ keepInputs: false });
  scrollTo({ top: 0 });
}

function readHash() {
  const [page, id] = location.hash.slice(1).split('/');
  state.page = page;
  if (page === 'site') state.siteId = Number(id) || null;
}

// ---------- device detail ----------
async function loadSeries() {
  const deviceId = state.sel;
  const range = state.range;
  if (!deviceId) return;
  try {
    const data = await api.get(`/readings/device/${deviceId}/series?range=${range}`);
    if (state.sel === deviceId && state.range === range) {
      state.series = { deviceId, range, points: data.points };
      drawChart();
    }
  } catch (err) {
    toast(friendlyError(err), 'warn');
  }
}

function select(deviceId) {
  state.sel = deviceId;
  state.series = null;
  loadSeries();
}

// ---------- realtime ----------
const placeOf = (log) => `${logWhere(log)}${state.me.role === 'admin' ? ` (${log.universityName})` : ''}`;
const siteHasSupervisors = () => state.users.some((u) => u.role === 'supervisor');

function onEvent(event) {
  if (event.type === 'WELCOME') return;
  const result = applyEvent(event);
  if (!result) return;
  if (result.quiet) {
    renderSoon();
    return;
  }

  const role = state.me.role;
  if (result.alert) {
    // Managers are rung at once only when nobody else is there to take it.
    const ring = role === 'supervisor' || (role === 'manager' && !siteHasSupervisors());
    if (ring) alarm('Phát hiện khói thuốc', placeOf(result.alert));
    toast(`Phát hiện khói thuốc: ${placeOf(result.alert)}`, 'red');
  } else if (result.escalated) {
    if (role === 'manager') {
      alarm('Chưa ai nhận cảnh báo', placeOf(result.escalated));
      toast(`Chưa ai nhận cảnh báo ở ${placeOf(result.escalated)}. Cần bạn xử lý.`, 'red');
    }
  } else if (result.offline && role !== 'supervisor') {
    toast(`Mất kết nối: ${where(result.offline)}`, 'warn');
  }
  if (result.changed || result.alert || result.escalated) reloadStats().then(renderSoon, () => {});
  render();
}

let connectedOnce = false;
async function onStatus(online) {
  if (online === state.online) return;
  if (online && !connectedOnce) {
    connectedOnce = true;
    state.online = true;
    render();
    return;
  }
  if (!online) {
    state.online = false;
    state.offSince = Date.now();
    render();
    return;
  }
  const wasLoaded = state.loaded;
  const before = new Set(activeLogs().map((l) => l.id));
  state.online = true;
  state.offSince = null;
  try {
    // Anything that happened while the socket was down is only in the database.
    await loadAll();
  } catch (err) {
    toast(friendlyError(err), 'warn');
  }
  if (wasLoaded) {
    const missed = activeLogs().filter((l) => !before.has(l.id));
    if (missed.length) {
      alarm('Phát hiện khói thuốc', missed.map(placeOf).join('; '));
      toast(`Đã kết nối lại. Có ${missed.length} cảnh báo trong lúc mất mạng.`, 'red');
    }
  }
  if (state.sel) loadSeries();
  render();
}

// ---------- sign in / out ----------
function showLogin() {
  realtime?.stop();
  realtime = null;
  connectedOnce = false;
  Object.assign(state, { me: null, loaded: false, online: false, sel: null, series: null, newKey: null });
  $('app').hidden = true;
  $('tabs').hidden = true;
  $('login').hidden = false;
  $('loginEmail').focus();
}

async function startApp(me) {
  state.me = me;
  state.notify = notifyEnabled();
  $('login').hidden = true;
  $('app').hidden = false;
  $('tabs').hidden = false;
  $('page').innerHTML = '<p class="loading">Đang tải dữ liệu…</p>';
  readHash();
  await loadAll();
  render({ keepInputs: false });
  realtime = connectRealtime({ onEvent, onStatus, onSessionEnded: () => logout(true) });
}

whenSignedOut((expired) => {
  if (expired) toast('Phiên đăng nhập đã hết, hãy đăng nhập lại.');
  showLogin();
});

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const button = e.target.querySelector('button');
  button.disabled = true;
  $('loginError').textContent = '';
  try {
    const user = await login($('loginEmail').value.trim(), $('loginPassword').value);
    $('loginPassword').value = '';
    await startApp(user);
  } catch (err) {
    $('loginError').textContent = err.status === 401 ? 'Sai email hoặc mật khẩu.' : friendlyError(err);
  } finally {
    button.disabled = false;
  }
});

// ---------- actions ----------
const busy = new Set();
async function run(key, work) {
  if (busy.has(key)) return;
  busy.add(key);
  try {
    await work();
  } catch (err) {
    toast(friendlyError(err), 'warn');
  } finally {
    busy.delete(key);
  }
}

async function handleLog(id, status) {
  await run(`log-${id}`, async () => {
    try {
      const log = await api.patch(`/smoke-logs/${id}/handle`, { status });
      applyEvent({ type: 'SMOKE_LOG_UPDATED', data: { smokeLog: log } });
      const messages = {
        acknowledged: 'Đã nhận. Mọi người sẽ thấy bạn đang tới kiểm tra.',
        handled: `Đã xử lý: ${logWhere(log)}`,
        false_alarm: 'Đã đánh dấu báo nhầm',
      };
      toast(messages[status]);
      reloadStats().then(() => render(), () => {});
    } catch (err) {
      if (err.status === 409) await loadAll();
      throw err;
    } finally {
      render();
    }
  });
}

function exportCsv() {
  const rows = [['Thời gian', 'Vị trí', 'PM2.5 cao nhất', 'Độ tin cậy', 'Trạng thái', 'Người xử lý', 'Phản hồi (giây)']];
  for (const log of state.logs) {
    const response = responseSeconds(log);
    rows.push([
      new Date(log.createdAt).toLocaleString('vi-VN'), logWhere(log), Math.round(log.peakPm25 ?? 0),
      `${Math.round((log.confidence ?? 0) * 100)}%`, LOG_STATUS[log.status][0],
      log.handledBy?.fullName ?? log.acknowledgedBy?.fullName ?? '', response == null ? '' : Math.round(response),
    ]);
  }
  // The BOM makes Excel read the Vietnamese text as UTF-8.
  const csv = '﻿' + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  link.download = `bao-cao-canh-bao-khoi-thuoc-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  toast('Đã xuất báo cáo');
}

const usernameFrom = (email) => {
  const base = email.split('@')[0].toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'user';
  // Usernames are never shown, only need to be unique.
  return `${base.padEnd(3, '_')}_${Math.floor(1000 + Math.random() * 9000)}`;
};

const chosenZones = () => [...document.querySelectorAll('input[name="zone"]:checked')].map((el) => {
  const [buildingId, floor] = el.value.split(':').map(Number);
  return { buildingId, floor };
});

function syncZoneSummary() {
  const picker = $('ns-zones');
  if (!picker) return;
  const labels = [...picker.querySelectorAll('input[name="zone"]:checked')].map((el) => el.parentElement.textContent.trim());
  const groups = chosenZones().map((z, i) => `${state.buildings.find((b) => b.id === z.buildingId)?.name ?? ''} ${labels[i].toLowerCase()}`);
  picker.querySelector('summary').textContent = groups.length ? groups.join(', ') : 'Cả cơ sở';
}

const value = (id) => $(id).value.trim();

async function submitStaff() {
  const [shiftStart, shiftEnd] = value('ns-shift') ? value('ns-shift').split('-').map(Number) : [null, null];
  const common = { fullName: value('ns-name'), zones: chosenZones(), shiftStart, shiftEnd };
  const password = $('ns-password').value;
  if (state.editUserId) {
    const updated = await api.patch(`/users/${state.editUserId}`, { ...common, ...(password && { password }) });
    state.users = state.users.map((u) => (u.id === updated.id ? updated : u));
    state.editUserId = null;
    toast(`Đã lưu thay đổi cho ${updated.fullName}`);
  } else {
    const email = value('ns-email');
    const user = await api.post('/users', { ...common, email, password, role: 'supervisor', username: usernameFrom(email) });
    state.users.push(user);
    toast(`Đã tạo tài khoản cho ${user.fullName}. Gửi email và mật khẩu tạm cho họ.`);
  }
  render({ keepInputs: false });
}

async function submitDevice() {
  const [buildingId, floor] = value('nd-floor').split(':').map(Number);
  if (!buildingId) throw new Error('Chưa có toà nhà');
  const universityId = Number(value('nd-site'));
  const gatewayId = Number(value('nd-gw')) || null;
  const result = await api.post('/devices', {
    universityId, buildingId, floor, gatewayId, name: value('nd-room'), deviceCode: value('nd-code'),
    location: `${state.buildings.find((b) => b.id === buildingId)?.name ?? ''}, tầng ${floor}`,
  });
  state.devices = await api.get('/devices');
  state.newKey = result.apiKey ? { universityId, label: `thiết bị ${result.device.deviceCode}`, key: result.apiKey } : null;
  toast(result.apiKey ? `Đã thêm thiết bị. Lưu mã khoá API ngay.` : 'Đã thêm thiết bị. Thiết bị này gửi qua gateway nên không cần mã khoá riêng.');
  select(result.device.id);
  go('site', { site: universityId });
}

const SUBMITS = {
  staffForm: submitStaff,
  addDev: submitDevice,
  async addMgr() {
    const email = value('nm-email');
    const user = await api.post('/users', {
      fullName: value('nm-name'), email, password: $('nm-password').value, role: 'manager',
      universityId: Number(value('nm-site')), username: usernameFrom(email),
    });
    state.users.push(user);
    toast(`Đã tạo tài khoản quản lý cho ${user.fullName}`);
    render({ keepInputs: false });
  },
  async addSite() {
    const site = await api.post('/universities', {
      name: value('nsite-name'), code: value('nsite-code'), type: value('nsite-type'), address: value('nsite-address'),
    });
    state.universities.push(site);
    toast('Đã thêm khách hàng. Bước tiếp theo: thêm toà nhà rồi thêm thiết bị cho từng tầng.');
    go('site', { site: site.id });
  },
  async addBuilding(form) {
    const created = await api.post('/buildings', {
      universityId: Number(form.dataset.university), name: value('nb-name'), floors: Number(value('nb-floors')),
    });
    state.buildings.push(created);
    toast(`Đã thêm ${created.name}`);
    render({ keepInputs: false });
  },
  async addGateway(form) {
    const [buildingId, floor] = value('ng-place').split(':').map(Number);
    const universityId = Number(form.dataset.university);
    const result = await api.post('/gateways', { universityId, buildingId, floor, name: value('ng-name'), gatewayCode: value('ng-code') });
    state.gateways = await api.get('/gateways');
    state.newKey = { universityId, label: result.gateway.name, key: result.apiKey };
    toast('Đã thêm gateway. Lưu mã khoá API ngay.');
    render({ keepInputs: false });
    scrollTo({ top: 0, behavior: 'smooth' });
  },
};

document.addEventListener('submit', (e) => {
  const handler = SUBMITS[e.target.id];
  if (!handler) return;
  e.preventDefault();
  run(e.target.id, () => handler(e.target));
});

const CLICKS = {
  async rekey(el) {
    const d = device(Number(el.dataset.rekey));
    if (!confirm(`Tạo mã khoá mới cho ${d.deviceCode}? Mã cũ sẽ ngừng hoạt động ngay, phải nạp mã mới vào mạch.`)) return;
    const result = await api.post(`/devices/${d.id}/rotate-key`);
    state.newKey = { universityId: d.universityId, label: `thiết bị ${d.deviceCode}`, key: result.apiKey };
    toast('Đã tạo mã mới. Mã cũ ngừng hoạt động ngay.');
    render();
    scrollTo({ top: 0, behavior: 'smooth' });
  },
  async rekeyGw(el) {
    const g = state.gateways.find((x) => x.id === Number(el.dataset.rekeyGw));
    if (!confirm(`Tạo mã khoá mới cho ${g.name}? Mã cũ sẽ ngừng hoạt động ngay.`)) return;
    const result = await api.post(`/gateways/${g.id}/rotate-key`);
    state.newKey = { universityId: g.universityId, label: g.name, key: result.apiKey };
    render();
    scrollTo({ top: 0, behavior: 'smooth' });
  },
  async saveFloors(el) {
    const id = Number(el.dataset.saveFloors);
    const updated = await api.patch(`/buildings/${id}`, { floors: Number($(`floors-${id}`).value) });
    state.buildings = state.buildings.map((b) => (b.id === id ? updated : b));
    toast(`Đã lưu: ${updated.name} có ${updated.floors} tầng`);
    render();
  },
  async delBuilding(el) {
    const id = Number(el.dataset.delBuilding);
    if (!confirm('Xoá toà nhà này?')) return;
    await api.del(`/buildings/${id}`);
    state.buildings = state.buildings.filter((b) => b.id !== id);
    render();
  },
  async delUser(el) {
    const user = state.users.find((u) => u.id === Number(el.dataset.delUser));
    if (!confirm(`Xoá tài khoản ${user.fullName}? Người này sẽ không đăng nhập được nữa.`)) return;
    await api.del(`/users/${user.id}`);
    state.users = state.users.filter((u) => u.id !== user.id);
    toast('Đã xoá tài khoản');
    render();
  },
};

document.addEventListener('click', (e) => {
  unlockSound();
  const el = e.target.closest('button,[data-goto],[data-site]');
  if (!el || el.closest('form') && el.type === 'submit') return;
  const ds = el.dataset;

  if (ds.sel !== undefined) {
    const id = Number(ds.sel) || null;
    if (id) select(id); else state.sel = null;
    if (state.me.role === 'supervisor' && state.page === 'alerts' && id) go('zone');
    else render();
    // On narrow screens the detail panel sits under the floor list.
    if (id && innerWidth <= 1100) $('detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (ds.goto) {
    const d = device(Number(ds.goto));
    if (!d) return;
    select(d.id);
    if (state.me.role === 'admin') go('site', { site: d.universityId });
    else go(state.me.role === 'manager' ? 'map' : 'zone');
  } else if (ds.site) {
    state.sel = null;
    go('site', { site: Number(ds.site) });
  } else if (ds.handle) {
    handleLog(Number(ds.handle), ds.s);
  } else if (ds.range) {
    state.range = ds.range;
    loadSeries();
    render();
  } else if (ds.pg) {
    state.pageNo += Number(ds.pg);
    render();
  } else if (ds.editUser) {
    state.editUserId = Number(ds.editUser);
    render({ keepInputs: false });
    $('ns-name')?.focus();
  } else if (el.id === 'cancelEdit') {
    state.editUserId = null;
    render({ keepInputs: false });
  } else if (el.id === 'enableNotify') {
    enableNotify().then(() => {
      state.notify = true;
      toast('Đã bật chuông và thông báo trên máy này');
      render();
    });
  } else if (el.id === 'export') {
    exportCsv();
  } else if (el.id === 'copyKey') {
    navigator.clipboard?.writeText(state.newKey.key).then(() => toast('Đã sao chép'), () => toast('Không sao chép được, hãy chép tay'));
  } else if (el.id === 'keyDone') {
    state.newKey = null;
    render();
  } else if (el.id === 'logout') {
    logout();
  } else {
    const action = Object.keys(CLICKS).find((name) => ds[name] !== undefined);
    if (action) run(`${action}-${ds[action]}`, () => CLICKS[action](el));
  }
});

document.addEventListener('change', (e) => {
  const { id } = e.target;
  if (id === 'devSite' || id === 'devStatus') {
    state[id] = e.target.value;
    state.pageNo = 1;
    render();
  } else if (id === 'nd-site') {
    state.addSite = e.target.value;
    render();
  } else if (e.target.name === 'zone') {
    syncZoneSummary();
  }
});

document.addEventListener('input', (e) => {
  const { id } = e.target;
  if (id !== 'q' && id !== 'sq') return;
  state[id] = e.target.value;
  state.pageNo = 1;
  render();
});

window.addEventListener('hashchange', () => {
  readHash();
  state.sel = null;
  render({ keepInputs: false });
});

// Close the floor picker when clicking elsewhere.
document.addEventListener('pointerdown', (e) => {
  const picker = $('ns-zones');
  if (picker?.open && !picker.contains(e.target)) picker.open = false;
});

setInterval(() => { if (state.me) renderLive(); }, 3000);
// Relative times ("3 phút trước") and escalation text age, so redraw once a minute.
setInterval(() => { if (state.loaded) render(); }, 60000);
new ResizeObserver(() => drawChart()).observe($('page'));

// ---------- boot ----------
initTheme();

(async () => {
  if (!hasSession()) {
    showLogin();
    return;
  }
  try {
    const me = await api.get('/users/me');
    await startApp(me);
  } catch {
    showLogin();
  }
})();
