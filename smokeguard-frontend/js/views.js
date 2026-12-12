import { state, building, gateway, where, latestFirmware } from './store.js';
import { esc, clock, ago, hms, duration, percent, number, minutesAgo, LOG_STATUS, isActiveLog, responseSeconds } from './format.js';

export const icon = (name) => `<svg class="i"><use href="#i-${name}"/></svg>`;

export const head = (title, sub = '', right = '', crumb = '') =>
  `<div class="head"><div>${crumb ? `<p class="crumb">${crumb}</p>` : ''}<h1>${title}</h1>${sub ? `<p class="muted">${sub}</p>` : ''}</div>${right}</div>`;

export const liveHTML = () => (state.online
  ? `<span class="st">Trực tiếp</span><span>Cập nhật lúc ${state.lastSync ? hms(state.lastSync) : '—'}</span>`
  : `<span class="st off">Mất kết nối máy chủ</span><span>Dữ liệu lúc ${state.lastSync ? hms(state.lastSync) : '—'}</span>`);

export const staleHTML = () => `<div class="stale"><b>Mất kết nối tới máy chủ</b> từ ${hms(state.offSince ?? Date.now())}.
  Số liệu bên dưới có thể đã cũ, cảnh báo mới sẽ hiện khi có mạng lại. Đang thử kết nối lại…</div>`;

export const notifyCard = () => (state.notify ? '' : `<div class="notify"><div><b>Bật chuông và thông báo trên máy này</b>
  <span class="muted">Để vẫn biết khi có khói lúc bạn không mở trang này.</span></div><button class="btn dark" id="enableNotify">Bật thông báo</button></div>`);

export const canHandle = () => state.me.role !== 'admin';

// ----- smoke logs -----
export const logWhere = (log) => where(log.device);

export function alertState(log) {
  const parts = [];
  if (log.status === 'acknowledged') {
    parts.push(`<span><b>${esc(log.acknowledgedBy?.fullName ?? 'Một người')}</b> đang tới kiểm tra, nhận lúc ${clock(log.acknowledgedAt)}.</span>`);
  } else if (log.escalatedAt) {
    const told = state.me.role === 'manager' ? 'Cần bạn xử lý.' : 'Đã báo cho quản lý.';
    parts.push(`<span class="escal">Chưa ai nhận sau ${Math.round(minutesAgo(log.createdAt))} phút. ${told}</span>`);
  } else {
    parts.push('<span class="muted">Chưa ai nhận.</span>');
  }
  if (log.endedAt) parts.push(`<span class="muted">Cảm biến không còn thấy khói từ ${clock(log.endedAt)}.</span>`);
  return parts.join('');
}

export function alertActions(log, big = false) {
  if (!canHandle() || !isActiveLog(log)) return '';
  const cls = big ? 'btn big' : 'btn';
  const main = log.status === 'detected'
    ? `<button class="${cls} dark" data-handle="${log.id}" data-s="acknowledged">Tôi đang tới kiểm tra</button>`
    : `<button class="${cls} dark" data-handle="${log.id}" data-s="handled">${icon('check')}Đã xử lý xong</button>`;
  return `<div class="row">${main}<button class="${cls}" data-handle="${log.id}" data-s="false_alarm">Báo nhầm</button></div>`;
}

export function historyTable(list, showSite = false) {
  if (!list.length) return '<div class="box"><p class="muted" style="padding:14px">Chưa có cảnh báo nào.</p></div>';
  return `<div class="box"><div class="scroll"><table class="stack"><thead><tr><th>Thời gian</th>${showSite ? '<th>Khách hàng</th>' : ''}<th>Vị trí</th>
    <th class="num">PM2.5 cao nhất</th><th class="num">Tin cậy</th><th>Trạng thái</th><th>Người xử lý</th><th class="num">Phản hồi</th></tr></thead><tbody>
  ${list.map((log) => `<tr class="link" data-goto="${log.device.id}"><td data-l="Thời gian">${clock(log.createdAt)}</td>
    ${showSite ? `<td data-l="Khách hàng">${esc(log.universityName)}</td>` : ''}<td data-l="Vị trí">${esc(logWhere(log))}</td>
    <td class="num" data-l="PM2.5 cao nhất">${number(log.peakPm25)}</td><td class="num" data-l="Tin cậy">${percent(log.confidence)}</td>
    <td data-l="Trạng thái"><span class="st ${LOG_STATUS[log.status][1]}">${LOG_STATUS[log.status][0]}</span></td>
    <td data-l="Người xử lý">${esc(log.handledBy?.fullName ?? log.acknowledgedBy?.fullName ?? '')}</td>
    <td class="num" data-l="Phản hồi">${duration(responseSeconds(log))}</td></tr>`).join('')}
  </tbody></table></div></div>`;
}

// ----- devices -----
const OFF = ['offline', 'gateway_offline'];
export const isOff = (d) => OFF.includes(d.connection);
export const stCls = (d) => (d.activeSmokeLog ? 'smoke' : isOff(d) ? 'off' : d.connection === 'online' ? '' : 'done');

export function stText(d) {
  if (d.activeSmokeLog) return 'Phát hiện khói thuốc';
  return {
    gateway_offline: 'Mất kết nối (gateway)',
    offline: 'Mất kết nối',
    never: 'Chưa kết nối',
    inactive: 'Đã tắt',
  }[d.connection] ?? 'Bình thường';
}

function nodeText(d) {
  if (d.activeSmokeLog) return d.activeSmokeLog.status === 'acknowledged' ? 'Khói, đang có người kiểm tra' : 'Phát hiện khói thuốc';
  if (d.connection === 'offline') return `Mất kết nối ${ago(d.lastSeenAt).toLowerCase()}`;
  if (d.connection === 'online' && d.latestReading) return `PM2.5 ${number(d.latestReading.pm25)}`;
  return stText(d);
}

const nodeHTML = (d) => `<button class="node ${stCls(d)} ${d.id === state.sel ? 'on' : ''}" data-sel="${d.id}">
  <span class="st ${stCls(d)}"></span><b>${esc(d.name)}</b><small>${esc(nodeText(d))}</small></button>`;

// Each building as floors 1..n with the nodes installed on each floor.
export function floorsHTML(universityId, zones = []) {
  const devices = state.devices.filter((d) => d.universityId === universityId);
  const buildings = state.buildings.filter((b) => b.universityId === universityId);
  const boxes = buildings.map((b) => {
    const floors = Array.from({ length: b.floors }, (_, i) => i + 1)
      .filter((f) => !zones.length || zones.some((z) => z.buildingId === b.id && z.floor === f));
    if (!floors.length) return '';
    const inBuilding = devices.filter((d) => d.buildingId === b.id);
    const gws = state.gateways.filter((g) => g.buildingId === b.id);
    const gwOff = gws.find((g) => g.connection === 'offline');
    const gwText = gws.length ? `, gateway ở tầng ${gws.map((g) => g.floor).join(', ')}` : '';
    return `<section class="box"><header><h2>${esc(b.name)}</h2><span class="muted">${b.floors} tầng, ${inBuilding.length} thiết bị${gwText}</span>
      ${gwOff ? `<span class="st off">Gateway mất kết nối ${ago(gwOff.lastSeenAt).toLowerCase()}</span>` : ''}</header>
      ${floors.map((f) => {
        const ds = inBuilding.filter((d) => d.floor === f);
        return `<div class="floor ${ds.some((d) => d.activeSmokeLog) ? 'hot' : ''}"><div class="fname">Tầng ${f}</div>
          <div class="nodes">${ds.length ? ds.map(nodeHTML).join('') : '<span class="empty">Chưa lắp thiết bị</span>'}</div></div>`;
      }).join('')}</section>`;
  });
  const loose = zones.length ? [] : devices.filter((d) => !d.buildingId);
  if (loose.length) {
    boxes.push(`<section class="box"><header><h2>Chưa gán toà nhà</h2></header>
      <div class="floor"><div class="fname">—</div><div class="nodes">${loose.map(nodeHTML).join('')}</div></div></section>`);
  }
  const html = boxes.join('');
  return html || '<div class="box"><p class="muted" style="padding:14px">Chưa có toà nhà hoặc thiết bị nào.</p></div>';
}

export const RANGES = { '30m': ['30 phút', 30 * 60, 30], '24h': ['24 giờ', 24 * 3600, 15 * 60], '7d': ['7 ngày', 7 * 24 * 3600, 2 * 3600] };

export function detailHTML(d) {
  const log = d.activeSmokeLog && (state.logs.find((l) => l.id === d.activeSmokeLog.id) ?? null);
  const gw = d.gatewayId ? gateway(d.gatewayId) : null;
  const r = isOff(d) ? null : d.latestReading;
  const signal = d.rssi == null ? '' : d.rssi > -60 ? 'mạnh' : d.rssi > -72 ? 'trung bình' : 'yếu';
  const latest = latestFirmware();
  const admin = state.me.role === 'admin';
  const place = d.buildingId ? `${esc(building(d.buildingId)?.name ?? d.buildingName)} tầng ${d.floor}` : esc(d.location);
  return `<div id="detail" class="panel">
    <div style="display:flex;justify-content:space-between;gap:8px"><div><h2>${esc(d.name)}</h2><p class="muted">${place}</p></div><button class="linkbtn" data-sel="0">Đóng</button></div>
    <span class="st ${stCls(d)}">${stText(d)}</span>
    ${log ? `<div class="alert"><span class="t">Phát hiện khói thuốc lúc ${clock(log.createdAt)}</span>${alertState(log)}${alertActions(log)}</div>` : ''}
    ${d.connection === 'gateway_offline' && gw ? `<p class="note">${esc(gw.name)} mất kết nối ${ago(gw.lastSeenAt).toLowerCase()}. Node này có thể vẫn chạy, chỉ là không gửi được dữ liệu lên.</p>` : ''}
    <div class="fields"><div><small>PM2.5 (µg/m³)</small><strong>${number(r?.pm25)}</strong></div><div><small>Nhiệt độ</small><strong>${r?.temp != null ? `${number(r.temp, 1)}°C` : '—'}</strong></div>
      <div><small>Độ ẩm</small><strong>${r?.humidity != null ? `${number(r.humidity)}%` : '—'}</strong></div>
      <div><small>Kết quả AI</small><strong>${!r ? '—' : r.prediction === 'smoke' ? 'Khói' : 'Ổn'}</strong></div>
      <div><small>Độ tin cậy</small><strong>${percent(r?.confidence)}</strong></div><div><small>Lúc đo</small><strong>${r ? clock(r.createdAt) : '—'}</strong></div></div>
    <div><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px"><span class="muted" style="font-size:12.5px">PM2.5 cao nhất</span>
      <div class="seg">${Object.entries(RANGES).map(([k, [l]]) => `<button data-range="${k}" class="${state.range === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div class="chart" id="chart"></div></div>
    <h3 class="sub">Tình trạng thiết bị</h3>
    <dl class="kv"><dt>Mã</dt><dd>${esc(d.deviceCode)}</dd><dt>Kết nối</dt><dd>${gw ? esc(gw.name) : 'Wi-Fi trực tiếp'}</dd>
      ${!gw && d.rssi != null ? `<dt>Sóng Wi-Fi</dt><dd>${d.rssi} dBm, ${signal}</dd>` : ''}
      <dt>Firmware</dt><dd>${esc(d.firmwareVersion ?? 'Chưa rõ')}${admin && latest && d.firmwareVersion && d.firmwareVersion !== latest ? ` <span style="color:var(--off)">(đã có ${esc(latest)})</span>` : ''}</dd>
      <dt>Tín hiệu gần nhất</dt><dd>${ago(d.lastSeenAt)}</dd></dl>
    ${admin ? (gw ? '<p class="muted" style="font-size:13px">Mã khoá API nằm ở gateway của toà này.</p>' : `<button class="btn" data-rekey="${d.id}">Tạo lại mã khoá API</button>`) : ''}</div>`;
}

export function drawChart() {
  const box = document.getElementById('chart');
  if (!box) return;
  const series = state.series;
  if (!series || series.deviceId !== state.sel || series.range !== state.range) {
    box.innerHTML = '<p class="muted" style="padding-top:40px;text-align:center">Đang tải…</p>';
    return;
  }
  const [label, spanSeconds, bucketSeconds] = RANGES[state.range];
  const now = Date.now();
  const startMs = now - spanSeconds * 1000;
  const points = series.points.filter((p) => new Date(p.time).getTime() >= startMs);
  if (!points.length) {
    box.innerHTML = '<p class="muted" style="padding-top:40px;text-align:center">Chưa có số đo trong khoảng này.</p>';
    return;
  }
  const W = box.clientWidth;
  const H = box.clientHeight;
  const max = Math.max(60, ...points.map((p) => p.pm25 ?? 0));
  const X = (t) => 2 + ((t - startMs) / (now - startMs)) * (W - 34);
  const Y = (v) => H - 20 - (v / max) * (H - 28);
  let path = '';
  let prev = null;
  for (const p of points) {
    const t = new Date(p.time).getTime();
    // A long gap means the node sent nothing, so the line breaks there.
    const gap = prev !== null && t - prev > bucketSeconds * 3000;
    path += `${prev === null || gap ? 'M' : 'L'}${X(t).toFixed(1)} ${Y(p.pm25).toFixed(1)}`;
    prev = t;
  }
  const d = state.devices.find((x) => x.id === state.sel);
  const color = d?.activeSmokeLog ? 'var(--smoke)' : 'var(--accent)';
  const dots = points.filter((p) => p.smoke).map((p) => `<circle cx="${X(new Date(p.time).getTime()).toFixed(1)}" cy="${Y(p.pm25).toFixed(1)}" r="2.5" fill="var(--smoke)"/>`).join('');
  box.innerHTML = `<svg role="img" aria-label="Biểu đồ PM2.5 ${label} qua"><line x1="2" x2="${W - 32}" y1="${Y(50)}" y2="${Y(50)}" stroke="var(--off)" stroke-dasharray="3 4"/>
    <text x="${W - 28}" y="${Y(50) + 4}" font-size="12" fill="var(--off)">50</text>
    <path d="${path}" fill="none" stroke="${color}" stroke-width="2"/>${dots}
    <text x="2" y="${H - 4}" font-size="12" fill="var(--muted)">${label} trước</text>
    <text x="${W - 32}" y="${H - 4}" font-size="12" fill="var(--muted)" text-anchor="end">${d && isOff(d) ? 'Không có dữ liệu mới' : 'Bây giờ'}</text></svg>`;
}

export function keyBox(universityId) {
  const k = state.newKey;
  if (!k || k.universityId !== universityId) return '';
  return `<div class="keybox"><div><b>Mã khoá API của ${esc(k.label)}</b><p class="muted">Nạp mã này vào mạch để thiết bị gửi được dữ liệu lên.
    Mã chỉ hiện một lần vì hệ thống chỉ lưu bản đã mã hoá. Lỡ mất thì tạo mã mới.</p></div>
    <code>${esc(k.key)}</code><div class="row"><button class="btn dark" id="copyKey">Sao chép</button><button class="btn" id="keyDone">Tôi đã lưu</button></div></div>`;
}
