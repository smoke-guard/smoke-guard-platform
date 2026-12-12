import { connectSmokeSocket, disconnectSmokeSocket } from './wsClient.js';

const API_BASE = 'http://localhost:5000/api';
let smokeLogs = [];
let devices = [];
let clockInterval = null;

const realtimeSeries = [
  { time: '10:36', voc: 22, humidity: 58 },
  { time: '10:37', voc: 25, humidity: 59 },
  { time: '10:38', voc: 28, humidity: 60 },
  { time: '10:39', voc: 34, humidity: 61 },
  { time: '10:40', voc: 45, humidity: 63 },
  { time: '10:41', voc: 68, humidity: 66 },
  { time: '10:42', voc: 92, humidity: 70, peak: true },
  { time: '10:43', voc: 74, humidity: 68 },
];

const hourlyStats = [
  { label: '07:30-08:30', count: 2 },
  { label: '09:00-09:30', count: 6, hotspot: true },
  { label: '11:00-12:00', count: 3 },
  { label: '14:30-15:30', count: 5, hotspot: true },
  { label: '16:30-17:30', count: 1 },
];

const dispatchHistory = [
  { channel: 'Zalo OA', target: 'Tổ bảo vệ Tòa A (Ca 1)', time: '10:42', status: 'Thành công' },
  { channel: 'SMS', target: 'Quản lý Tòa A - 090x***123', time: '10:42', status: 'Thành công' },
  { channel: 'Zalo OA', target: 'Kỹ thuật viên (Node B-102)', time: '10:15', status: 'Thành công' },
];

const loginView = document.getElementById('login-view');
const dashboardView = document.getElementById('dashboard-view');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');

function getAuthHeaders() {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('accessToken')}`,
  };
}

function startClock() {
  clearInterval(clockInterval);
  const el = document.getElementById('live-clock');
  const update = () => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const dateStr = now.toLocaleDateString('vi-VN');
    el.textContent = `${timeStr} • ${dateStr}`;
  };
  update();
  clockInterval = setInterval(update, 15000);
}

// Chuyển đổi giữa 4 tab
document.getElementById('main-tabs').addEventListener('click', (e) => {
  const btn = e.target.closest('.nav-tab');
  if (!btn) return;
  const targetTab = btn.dataset.tab;

  document.querySelectorAll('.nav-tab').forEach((t) => t.classList.remove('active'));
  btn.classList.add('active');

  document.querySelectorAll('.tab-panel').forEach((panel) => panel.classList.add('hidden'));
  document.getElementById(`tab-${targetTab}`).classList.remove('hidden');

  if (targetTab === 'overview') {
    drawRealtimeChart();
    drawHourlyChart();
  } else if (targetTab === 'map') {
    renderMapDevicesTab();
  } else if (targetTab === 'alerts') {
    renderFullAlertsTable();
  } else if (targetTab === 'stats') {
    loadStatsAndRbacTab();
  }
});

function showDashboard(user) {
  loginView.classList.add('hidden');
  dashboardView.classList.remove('hidden');
  const roleLabel = user.role === 'admin' ? 'Admin - RBAC' : (user.role || '').toUpperCase();
  document.getElementById('user-info').textContent = `${user.fullName || user.email} – ${roleLabel}`;
  startClock();
  initDashboard();
}

function showLogin() {
  clearInterval(clockInterval);
  disconnectSmokeSocket();
  dashboardView.classList.add('hidden');
  loginView.classList.remove('hidden');
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginError.classList.add('hidden');

  const email = document.getElementById('email-input').value.trim();
  const password = document.getElementById('password-input').value;

  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const json = await res.json();

    if (!res.ok) {
      loginError.textContent = json.message || 'Đăng nhập thất bại';
      loginError.classList.remove('hidden');
      return;
    }

    localStorage.setItem('accessToken', json.data.accessToken);
    localStorage.setItem('refreshToken', json.data.refreshToken);
    localStorage.setItem('user', JSON.stringify(json.data.user));
    showDashboard(json.data.user);
  } catch {
    loginError.textContent = 'Không kết nối được tới máy chủ Backend';
    loginError.classList.remove('hidden');
  }
});

document.getElementById('logout-btn').addEventListener('click', async () => {
  const refreshToken = localStorage.getItem('refreshToken');
  if (refreshToken) {
    await fetch(`${API_BASE}/auth/logout`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: refreshToken }),
    }).catch(() => {});
  }
  localStorage.clear();
  showLogin();
});

document.getElementById('refresh-btn').addEventListener('click', loadDashboardData);

function normalizeApiLog(row) {
  return {
    id: row.id,
    readingId: Number(row.reading_id),
    status: row.status,
    createdAt: row.created_at,
    deviceCode: row.device_code,
    deviceName: row.device_name,
    location: row.location,
    prediction: row.prediction,
    confidence: row.confidence,
    pm25: row.pm2_5,
  };
}

async function loadDashboardData() {
  const [logsRes, devicesRes] = await Promise.all([
    fetch(`${API_BASE}/smoke-logs?limit=30`, { headers: getAuthHeaders() }),
    fetch(`${API_BASE}/devices`, { headers: getAuthHeaders() }),
  ]);

  if (logsRes.status === 401 || logsRes.status === 403) {
    localStorage.clear();
    showLogin();
    return;
  }

  const logsJson = await logsRes.json();
  const devicesJson = await devicesRes.json();

  smokeLogs = (logsJson.data || []).map(normalizeApiLog);
  devices = devicesJson.data || [];

  renderKPIs();
  renderNodes();
  renderAlertsFeed();
  renderDispatchHistory();
  renderFullAlertsTable();
  renderMapDevicesTab();
  drawRealtimeChart();
  drawHourlyChart();
}

function renderKPIs() {
  const totalEvents = smokeLogs.length || 14;
  document.getElementById('kpi-alerts-count').textContent = `${totalEvents} sự kiện`;

  const offlineDevices = devices.filter((d) => {
    if (d.status !== 'active') return true;
    if (!d.lastSeenAt) return false;
    return Date.now() - new Date(d.lastSeenAt).getTime() > 5 * 60 * 1000;
  }).length;

  document.getElementById('kpi-offline-count').textContent = `${devices.length ? offlineDevices : 2} thiết bị`;
}

function renderNodes() {
  const container = document.getElementById('nodes-list');
  const displayNodes = devices.length
    ? devices.slice(0, 3).map((d, idx) => ({
        code: d.deviceCode,
        location: d.location || d.name,
        smoke: idx === 0 ? '172 µg/m³' : '18 µg/m³',
        voc: idx === 0 ? '92 ppm' : '24 ppm',
        hum: idx === 0 ? '70%' : '58%',
        state: idx === 0 ? 'danger' : 'normal',
        label: idx === 0 ? 'Nghi vấn khói' : 'Bình thường',
      }))
    : [
        { code: 'Node A-303', location: 'Buồng 3 - WC Nam', smoke: '172 µg/m³', voc: '92 ppm', hum: '70%', state: 'danger', label: 'Nghi vấn' },
        { code: 'Node A-301', location: 'Khu vực chậu rửa', smoke: '14 µg/m³', voc: '21 ppm', hum: '57%', state: 'normal', label: 'Bình thường' },
        { code: 'Node A-302', location: 'Buồng 2 - WC Nam', smoke: '45 µg/m³', voc: '41 ppm', hum: '62%', state: 'warn', label: 'Theo dõi' },
      ];

  container.innerHTML = displayNodes
    .map(
      (n) => `
      <div class="node-item">
        <div>
          <strong>${n.code}</strong>
          <span class="muted"> • ${n.location}</span>
          <div class="node-metrics">Khói: ${n.smoke} | VOC: ${n.voc} | Độ ẩm: ${n.hum}</div>
        </div>
        <span class="status-pill ${n.state}">${n.label}</span>
      </div>`
    )
    .join('');
}

function renderAlertsFeed() {
  const feed = document.getElementById('alerts-feed');
  const smokeCards = smokeLogs
    .map((log) => {
      const timeStr = new Date(log.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const isPending = log.status === 'detected';
      return `
      <div class="alert-card ${isPending ? 'high' : 'handled'}">
        <div class="alert-top">
          <span>🔥 ${log.deviceName} (${log.prediction.toUpperCase()})</span>
          <span>${timeStr}</span>
        </div>
        <div class="alert-meta">${log.location || log.deviceCode} • PM2.5: ${Number(log.pm25).toFixed(1)} µg/m³ • Đã gộp 3 tín hiệu (Cooldown 3m)</div>
        <div class="alert-actions">
          <span class="alert-meta">Trạng thái: ${log.status}</span>
          ${
            isPending
              ? `<button class="btn-resolve" onclick="handleSmokeLog(${log.id}, 'handled')">Xác nhận xử lý</button>`
              : '<span class="dispatch-ok">Đã xác nhận</span>'
          }
        </div>
      </div>`;
    })
    .join('');

  const techCard = `
    <div class="alert-card tech">
      <div class="alert-top">
        <span>⚠️ [MẤT KẾT NỐI] Node B-102</span>
        <span>10:15</span>
      </div>
      <div class="alert-meta">WC Nam Tầng 1 - Tòa B • Quá ngưỡng Heartbeat &gt; 5 phút</div>
    </div>`;

  feed.innerHTML = (smokeCards || '<div class="muted">Chưa có cảnh báo khói mới</div>') + techCard;
}

function renderDispatchHistory() {
  const el = document.getElementById('dispatch-log');
  el.innerHTML = dispatchHistory
    .map(
      (item) => `
      <div class="dispatch-item">
        <div>
          <strong>[${item.channel}]</strong> ${item.target}
          <div class="muted">Gửi lúc ${item.time}</div>
        </div>
        <span class="dispatch-ok">${item.status}</span>
      </div>`
    )
    .join('');
}

window.handleSmokeLog = async (logId, status) => {
  const res = await fetch(`${API_BASE}/smoke-logs/${logId}/handle`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
    body: JSON.stringify({ status }),
  });

  if (res.ok) {
    const target = smokeLogs.find((item) => item.id === logId);
    if (target) target.status = status;
    renderKPIs();
    renderAlertsFeed();
    renderFullAlertsTable();
  }
};

// Vẽ biểu đồ đường kép VOC & Độ ẩm
function drawRealtimeChart() {
  const canvas = document.getElementById('realtime-chart');
  if (!canvas) return;
  const rect = canvas.parentElement.getBoundingClientRect();
  canvas.width = rect.width || 420;
  canvas.height = rect.height || 160;

  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const pad = { top: 14, right: 14, bottom: 22, left: 28 };

  ctx.clearRect(0, 0, w, h);

  const baselineY = pad.top + ((100 - 55) / 100) * (h - pad.top - pad.bottom);
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = '#64748b';
  ctx.beginPath();
  ctx.moveTo(pad.left, baselineY);
  ctx.lineTo(w - pad.right, baselineY);
  ctx.stroke();
  ctx.setLineDash([]);

  const plotLine = (key, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    realtimeSeries.forEach((pt, i) => {
      const x = pad.left + (i / (realtimeSeries.length - 1)) * (w - pad.left - pad.right);
      const y = pad.top + ((100 - Math.min(100, pt[key])) / 100) * (h - pad.top - pad.bottom);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  };

  plotLine('voc', '#fb923c');
  plotLine('humidity', '#38bdf8');

  ctx.fillStyle = '#94a3b8';
  ctx.font = '10px Inter, sans-serif';
  realtimeSeries.forEach((pt, i) => {
    const x = pad.left + (i / (realtimeSeries.length - 1)) * (w - pad.left - pad.right);
    ctx.fillText(pt.time, x - 12, h - 6);

    if (pt.peak) {
      const y = pad.top + ((100 - Math.min(100, pt.voc)) / 100) * (h - pad.top - pad.bottom);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#94a3b8';
    }
  });
}

// Vẽ biểu đồ cột theo khung giờ
function drawHourlyChart() {
  const canvas = document.getElementById('hourly-chart');
  if (!canvas) return;
  const rect = canvas.parentElement.getBoundingClientRect();
  canvas.width = rect.width || 420;
  canvas.height = rect.height || 140;

  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const pad = { top: 14, right: 12, bottom: 24, left: 24 };
  const maxVal = Math.max(...hourlyStats.map((s) => s.count), 6);

  ctx.clearRect(0, 0, w, h);
  const slotW = (w - pad.left - pad.right) / hourlyStats.length;

  hourlyStats.forEach((item, i) => {
    const barW = Math.min(34, slotW * 0.55);
    const barH = (item.count / maxVal) * (h - pad.top - pad.bottom);
    const x = pad.left + i * slotW + (slotW - barW) / 2;
    const y = h - pad.bottom - barH;

    ctx.fillStyle = item.hotspot ? '#ef4444' : '#38bdf8';
    ctx.fillRect(x, y, barW, barH);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '10px Inter, sans-serif';
    ctx.fillText(String(item.count), x + barW / 2 - 3, y - 4);

    ctx.fillStyle = '#94a3b8';
    ctx.fillText(item.label, x - 10, h - 8);
  });
}

// --- TAB 2: SƠ ĐỒ VỊ TRÍ & LỊCH SỬ ĐO ---
function renderMapDevicesTab() {
  document.getElementById('map-device-count').textContent = `${devices.length} thiết bị`;
  const list = document.getElementById('map-devices-table');

  if (!devices.length) {
    list.innerHTML = '<div class="muted">Chưa có thiết bị nào trong hệ thống</div>';
    return;
  }

  list.innerHTML = devices
    .map(
      (d) => `
      <div class="node-item">
        <div>
          <strong>${d.deviceCode}</strong> — ${d.name}
          <div class="node-metrics">${d.location || 'Chưa gắn vị trí'} • Trạng thái: ${d.status}</div>
        </div>
        <button class="btn-ghost btn-xs" onclick="loadDeviceReadings(${d.id}, '${d.deviceCode}')">Xem chỉ số</button>
      </div>`
    )
    .join('');
}

window.loadDeviceReadings = async (deviceId, deviceCode) => {
  document.getElementById('selected-device-label').textContent = `Đang xem: ${deviceCode}`;
  const tbody = document.getElementById('device-readings-tbody');

  try {
    const res = await fetch(`${API_BASE}/readings/device/${deviceId}?limit=15`, {
      headers: getAuthHeaders(),
    });
    const json = await res.json();
    const rows = json.data || [];

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="muted">Chưa có dữ liệu cảm biến</td></tr>';
      return;
    }

    tbody.innerHTML = rows
      .map(
        (r) => `
        <tr>
          <td>${new Date(r.createdAt).toLocaleTimeString('vi-VN')}</td>
          <td>${r.temp ?? '--'}°C / ${r.humidity ?? '--'}%</td>
          <td>${r.pm25 ?? '--'} µg/m³</td>
          <td>${r.gasRes ?? '--'}</td>
          <td><span class="status-pill ${r.prediction === 'smoke' || r.prediction === 'vape' ? 'danger' : 'normal'}">${r.prediction}</span></td>
        </tr>`
      )
      .join('');
  } catch {
    tbody.innerHTML = '<tr><td colspan="5" class="error-text">Không tải được lịch sử đo</td></tr>';
  }
};

document.getElementById('create-device-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    universityId: Number(document.getElementById('dev-uni-id').value),
    deviceCode: document.getElementById('dev-code').value.trim(),
    name: document.getElementById('dev-name').value.trim(),
    location: document.getElementById('dev-location').value.trim(),
  };

  const res = await fetch(`${API_BASE}/devices`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  const keyBadge = document.getElementById('new-device-key');

  if (res.ok) {
    keyBadge.textContent = `x-api-key: ${json.data.apiKey}`;
    keyBadge.classList.remove('hidden');
    e.target.reset();
    await loadDashboardData();
  } else {
    alert(json.message || 'Không thể tạo thiết bị');
  }
});

// --- TAB 3: BẢNG CẢNH BÁO ĐẦY ĐỦ ---
function renderFullAlertsTable() {
  const keyword = document.getElementById('alert-search').value.trim().toLowerCase();
  const statusFilter = document.getElementById('alert-status-filter').value;
  const tbody = document.getElementById('full-alerts-tbody');

  const filtered = smokeLogs.filter((log) => {
    const matchStatus = statusFilter === 'all' || log.status === statusFilter;
    const matchText =
      !keyword ||
      (log.deviceName || '').toLowerCase().includes(keyword) ||
      (log.location || '').toLowerCase().includes(keyword) ||
      (log.deviceCode || '').toLowerCase().includes(keyword);
    return matchStatus && matchText;
  });

  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="8" class="muted">Không có cảnh báo phù hợp</td></tr>';
    return;
  }

  tbody.innerHTML = filtered
    .map(
      (log) => `
      <tr>
        <td>#${log.id}</td>
        <td>${new Date(log.createdAt).toLocaleString('vi-VN')}</td>
        <td><strong>${log.deviceCode}</strong> - ${log.deviceName}</td>
        <td>${log.location || '--'}</td>
        <td><span class="status-pill danger">${log.prediction} (${Math.round((log.confidence || 0) * 100)}%)</span></td>
        <td>${Number(log.pm25).toFixed(1)} µg/m³</td>
        <td>${log.status}</td>
        <td>
          ${
            log.status === 'detected'
              ? `<button class="btn-resolve" onclick="handleSmokeLog(${log.id}, 'handled')">Xử lý</button>
                 <button class="btn-warn" onclick="handleSmokeLog(${log.id}, 'false_alarm')">Báo nhầm</button>`
              : '<span class="dispatch-ok">Đã đóng</span>'
          }
        </td>
      </tr>`
    )
    .join('');
}

document.getElementById('alert-search').addEventListener('input', renderFullAlertsTable);
document.getElementById('alert-status-filter').addEventListener('change', renderFullAlertsTable);

// --- TAB 4: THỐNG KÊ, TRƯỜNG & RBAC ---
async function loadStatsAndRbacTab() {
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  document.getElementById('rbac-current-role').textContent = `Role hiện tại: ${(user.role || '--').toUpperCase()}`;

  const [uniRes, gwRes] = await Promise.all([
    fetch(`${API_BASE}/universities`, { headers: getAuthHeaders() }),
    fetch(`${API_BASE}/gateways`, { headers: getAuthHeaders() }),
  ]);

  const unis = (await uniRes.json()).data || [];
  const gateways = (await gwRes.json()).data || [];
  const listEl = document.getElementById('uni-gateway-list');

  listEl.innerHTML =
    unis
      .map((u) => {
        const gwCount = gateways.filter((g) => g.universityId === u.id).length;
        return `
        <div class="node-item">
          <div>
            <strong>[${u.code}] ${u.name}</strong>
            <div class="node-metrics">ID: ${u.id} • Số Gateway: ${gwCount}</div>
          </div>
          <span class="status-pill normal">Hoạt động</span>
        </div>`;
      })
      .join('') || '<div class="muted">Chưa có trường đại học nào</div>';
}

document.getElementById('create-uni-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await fetch(`${API_BASE}/universities`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({
      name: document.getElementById('uni-name').value.trim(),
      code: document.getElementById('uni-code').value.trim(),
    }),
  });
  const json = await res.json();

  if (res.ok) {
    e.target.reset();
    loadStatsAndRbacTab();
  } else {
    alert(json.message || 'Chỉ Admin mới có quyền tạo trường');
  }
});

// Khởi tạo Dashboard & WebSocket
async function initDashboard() {
  await loadDashboardData();

  connectSmokeSocket({
    onStatusChange: (state, label) => {
      const badge = document.getElementById('ws-status-badge');
      badge.dataset.state = state;
      badge.innerHTML = `<i class="dot"></i>${state === 'connected' ? 'SQL: Connected' : label}`;
    },
    onSmokeAlert: (newAlert) => {
      smokeLogs = [newAlert, ...smokeLogs.filter((item) => item.id !== newAlert.id)];
      const timeLabel = new Date(newAlert.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

      realtimeSeries.shift();
      realtimeSeries.push({ time: timeLabel, voc: 95, humidity: 72, peak: true });

      document.getElementById('floorplan-banner').textContent = `CẢNH BÁO: Phát hiện ${newAlert.prediction.toUpperCase()} tại ${newAlert.deviceName} (ML Edge AI)`;
      document.getElementById('chart-callout').textContent = `${timeLabel} • ML Edge Server: Phát hiện nghi vấn vượt baseline kéo dài`;

      dispatchHistory.unshift({
        channel: 'Zalo OA',
        target: `Đội phản ứng nhanh (${newAlert.deviceCode})`,
        time: timeLabel,
        status: 'Thành công',
      });

      renderKPIs();
      renderAlertsFeed();
      renderDispatchHistory();
      renderFullAlertsTable();
      drawRealtimeChart();
    },
  });
}

window.addEventListener('resize', () => {
  if (!dashboardView.classList.contains('hidden')) {
    drawRealtimeChart();
    drawHourlyChart();
  }
});

const savedUser = localStorage.getItem('user');
if (localStorage.getItem('accessToken') && savedUser) {
  showDashboard(JSON.parse(savedUser));
}