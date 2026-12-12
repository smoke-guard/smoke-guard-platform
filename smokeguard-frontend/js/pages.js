import { ESCALATE_AFTER_MINUTES } from './config.js';
import { state, university, building, device, buildingsOf, myZones, activeLogs, where, latestFirmware } from './store.js';
import {
  esc, clock, ago, duration, CUSTOMER_TYPES, SHIFT_PRESETS, shiftText, isOnShift, isActiveLog, LOG_STATUS,
} from './format.js';
import {
  icon, head, notifyCard, alertState, alertActions, historyTable, floorsHTML, detailHTML, keyBox, logWhere, isOff, stCls, stText,
} from './views.js';

const PER_PAGE = 15;
const selected = () => (state.sel ? device(state.sel) : null);
const minutesSince = (time) => (Date.now() - new Date(time).getTime()) / 60000;

const detailOr = (fallback) => {
  const d = selected();
  return d ? detailHTML(d) : fallback;
};

const zoneLabel = (zone) => `${esc(building(zone.buildingId)?.name ?? '?')} tầng ${zone.floor}`;

// ---------- Supervisor: alerts first, only the assigned floors ----------
function pageSupAlerts() {
  const me = state.me;
  const zones = myZones();
  const open = activeLogs();
  const done = state.logs.filter((l) => !isActiveLog(l) && minutesSince(l.createdAt) < 1440);
  const zoneChips = zones.length ? zones.map((z) => `<span>${zoneLabel(z)}</span>`).join('') : '<span>Cả cơ sở</span>';
  return head('Cảnh báo') + notifyCard() + `<div class="zone"><span class="muted" style="border:0;padding:0">Khu vực được giao:</span>${zoneChips}
    <span class="muted" style="border:0;padding:0">${shiftText(me)}${isOnShift(me) ? ', đang trong ca' : ', ngoài ca'}</span></div>
  <div class="two"><div class="col">
    ${open.length ? open.map((log) => `<div class="big-alert"><span class="t">Phát hiện khói thuốc</span><span class="where">${esc(logWhere(log))}</span>
      <span class="muted">Lúc ${clock(log.createdAt)} (${ago(log.createdAt).toLowerCase()}). PM2.5 cao nhất ${Math.round(log.peakPm25 ?? 0)} µg/m³, độ tin cậy ${Math.round((log.confidence ?? 0) * 100)}%.</span>
      ${alertState(log)}${alertActions(log, true)}</div>`).join('')
      : '<div class="calm"><b>Khu vực của bạn đang bình thường</b><span class="muted">Khi có khói thuốc, cảnh báo sẽ hiện ở đây.</span></div>'}
    <div class="box"><header><h2>Đã xử lý trong 24 giờ</h2></header><div class="scroll"><table class="stack"><tbody>
      ${done.length ? done.map((l) => `<tr><td data-l="Vị trí">${esc(logWhere(l))}</td><td data-l="Lúc">${clock(l.createdAt)}</td>
        <td data-l="Kết quả">${LOG_STATUS[l.status][0]}${l.handledBy ? `, ${esc(l.handledBy.fullName)}` : ''}</td></tr>`).join('') : '<tr><td class="muted">Chưa có.</td></tr>'}
    </tbody></table></div></div></div>
    <div class="floor-col">${floorsHTML(me.universityId, zones)}</div></div>`;
}

function pageSupZone() {
  const mine = state.devices;
  return head('Khu vực của tôi', `${mine.length} cảm biến, ${mine.filter(isOff).length} mất kết nối`) +
    `<div class="mapgrid"><div class="floor-col">${floorsHTML(state.me.universityId, myZones())}</div>
    <div class="box">${detailOr('<div class="panel"><h2>Chi tiết</h2><p class="muted">Bấm vào một thiết bị để xem số đo.</p></div>')}</div></div>`;
}

const pageSupHistory = () => head('Lịch sử', 'Cảnh báo trong khu vực của bạn, 30 ngày gần nhất') + historyTable(state.logs);

// ---------- Manager and admin: one site ----------
function adminSiteTools(universityId) {
  const buildings = buildingsOf(universityId);
  const gws = state.gateways.filter((g) => g.universityId === universityId);
  const floorOptions = buildings.flatMap((b) => Array.from({ length: b.floors }, (_, i) =>
    `<option value="${b.id}:${i + 1}">${esc(b.name)} tầng ${i + 1}</option>`)).join('');
  return `<div class="col">
    <div class="box"><header><h2>Toà nhà</h2></header>
      <form class="form" id="addBuilding" data-university="${universityId}"><label>Tên toà<input id="nb-name" required maxlength="100" placeholder="Toà A"></label>
        <label>Số tầng<input id="nb-floors" type="number" min="1" max="200" required value="1"></label><button class="btn dark">${icon('plus')}Thêm toà nhà</button></form>
      <div class="scroll"><table class="stack"><tbody>${buildings.map((b) => {
        const n = state.devices.filter((d) => d.buildingId === b.id).length;
        return `<tr><td data-l="Toà"><b>${esc(b.name)}</b></td><td data-l="Số tầng"><input type="number" min="1" max="200" value="${b.floors}" id="floors-${b.id}" style="width:84px" aria-label="Số tầng ${esc(b.name)}"></td>
          <td data-l="Thiết bị" class="num">${n} thiết bị</td><td><div class="row" style="justify-content:flex-end;flex-wrap:nowrap"><button class="btn" data-save-floors="${b.id}">Lưu</button>${n ? '' : `<button class="btn" data-del-building="${b.id}">Xoá</button>`}</div></td></tr>`;
      }).join('') || '<tr><td class="muted">Chưa có toà nhà. Thêm toà trước rồi mới thêm thiết bị.</td></tr>'}</tbody></table></div></div>
    <div class="box"><header><h2>Gateway</h2><span class="muted">Một gateway gom dữ liệu các node trong toà</span></header>
      ${buildings.length ? `<form class="form" id="addGateway" data-university="${universityId}"><label>Đặt ở<select id="ng-place">${floorOptions}</select></label>
        <label>Tên<input id="ng-name" required maxlength="100" placeholder="Gateway Toà A"></label><label>Mã gateway<input id="ng-code" required maxlength="50" placeholder="GW-0001"></label>
        <button class="btn dark">${icon('plus')}Thêm gateway</button></form>` : ''}
      <div class="scroll"><table class="stack"><tbody>${gws.map((g) => `<tr><td data-l="Gateway"><b>${esc(g.name)}</b><br><span class="muted">${esc(g.gatewayCode)}</span></td>
        <td data-l="Vị trí">${g.buildingId ? `${esc(building(g.buildingId)?.name)} tầng ${g.floor}` : esc(g.location)}</td>
        <td data-l="Kết nối"><span class="st ${g.connection === 'online' ? '' : g.connection === 'offline' ? 'off' : 'done'}">${g.connection === 'online' ? 'Bình thường' : g.connection === 'offline' ? `Mất kết nối ${ago(g.lastSeenAt).toLowerCase()}` : 'Chưa kết nối'}</span></td>
        <td data-l="Node" class="num">${g.deviceCount} node</td><td><button class="btn" data-rekey-gw="${g.id}">Tạo lại mã khoá</button></td></tr>`).join('') || '<tr><td class="muted">Chưa có gateway. Node nào cũng có thể gửi thẳng qua Wi-Fi.</td></tr>'}
      </tbody></table></div></div></div>`;
}

function siteMap(universityId, crumb = '') {
  const site = university(universityId);
  if (!site) return head('Không tìm thấy khách hàng');
  const devices = state.devices.filter((d) => d.universityId === universityId);
  const open = activeLogs().filter((l) => l.universityId === universityId);
  const admin = state.me.role === 'admin';
  const right = admin ? `<a class="btn dark" href="#devices">${icon('plus')}Thêm thiết bị</a>` : '';
  const sub = `${buildingsOf(universityId).length} toà nhà, ${devices.length} cảm biến. ` +
    (open.length ? `<span style="color:var(--smoke);font-weight:600">${open.length} cảnh báo đang mở.</span>` : 'Không có cảnh báo.');
  const side = detailOr(`<div class="panel"><h2>Cảnh báo đang mở</h2>
    ${open.length ? open.map((l) => `<div class="alert"><span class="t">Phát hiện khói thuốc lúc ${clock(l.createdAt)}</span>
      <button class="linkbtn" style="color:var(--ink);font-weight:600;font-size:14px" data-goto="${l.device.id}">${esc(logWhere(l))}</button>${alertState(l)}${alertActions(l)}</div>`).join('') : '<p class="muted">Không có cảnh báo nào.</p>'}
    <p class="muted" style="font-size:12.5px">Bấm vào một thiết bị để xem số đo.</p></div>`);
  return head(esc(site.name), sub, right, crumb) + keyBox(universityId) + notifyCardFor() +
    `<div class="mapgrid"><div class="floor-col">${floorsHTML(universityId)}</div><div class="box">${side}</div></div>` +
    (admin ? adminSiteTools(universityId) : '');
}

const notifyCardFor = () => (state.me.role === 'manager' ? notifyCard() : '');

// ---------- Manager: alerts and stats ----------
function hourBars(byHour) {
  const max = Math.max(1, ...byHour);
  const top = byHour.map((v, h) => [h, v]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([h]) => `${h}h`);
  return `<div class="box"><header><h2>Theo giờ trong ngày</h2><span class="muted">${top.length ? `Nhiều nhất lúc ${top.join(' và ')}` : 'Chưa có dữ liệu'}</span></header>
    <div style="padding:14px"><div class="bars">${byHour.map((v, h) => `<div title="${h}h: ${v} lần" class="${v && v === max ? 'peak' : ''}" style="height:${(v / max) * 100}%"></div>`).join('')}</div>
    <div class="bar-labels">${byHour.map((_, h) => `<span>${h % 3 === 0 ? `${h}h` : ''}</span>`).join('')}</div></div></div>`;
}

function pageAlerts() {
  const s = state.stats;
  const live = activeLogs();
  const change = !s ? '—' : s.previousTotal ? `${s.total <= s.previousTotal ? 'Giảm' : 'Tăng'} ${Math.abs(Math.round(((s.total - s.previousTotal) / s.previousTotal) * 100))}%` : '—';
  const topMax = s?.topPlaces[0]?.count ?? 1;
  return head('Cảnh báo', '30 ngày gần nhất', '<button class="btn" id="export">Xuất báo cáo (CSV)</button>') + notifyCard() +
  `<div class="summary"><div><small>Số lần phát hiện</small><strong>${s?.total ?? '—'}</strong></div><div><small>So với 30 ngày trước đó</small><strong>${change}</strong></div>
    <div><small>Phản hồi trung bình</small><strong>${s?.avgResponseSeconds != null ? duration(s.avgResponseSeconds) : '—'}</strong></div><div><small>Báo nhầm</small><strong>${s?.falseAlarms ?? '—'}</strong></div></div>
  ${live.length ? `<div class="box"><header><h2>Đang mở</h2></header><div class="panel">${live.map((l) => `<div class="alert"><span class="t">${esc(logWhere(l))}</span>
    <span class="muted">Lúc ${clock(l.createdAt)}, PM2.5 cao nhất ${Math.round(l.peakPm25 ?? 0)}.</span>${alertState(l)}${alertActions(l)}</div>`).join('')}</div></div>` : ''}
  <div class="two">
    <div class="box"><header><h2>Vị trí hay có khói</h2></header><div class="scroll"><table><tbody>
      ${s?.topPlaces.length ? s.topPlaces.map((p) => `<tr><td>${esc(where(p))}</td><td style="width:35%"><div style="height:8px;background:var(--ink);border-radius:2px;width:${(p.count / topMax) * 100}%"></div></td><td class="num">${p.count} lần</td></tr>`).join('') : '<tr><td class="muted">Chưa có.</td></tr>'}
    </tbody></table></div></div>
    ${hourBars(s?.byHour ?? Array(24).fill(0))}
  </div>` + historyTable(state.logs);
}

function pageAdminAlerts() {
  const open = activeLogs();
  return head('Cảnh báo', 'Tất cả khách hàng, 30 ngày gần nhất. Mỗi khách hàng tự xử lý cảnh báo của mình.') +
    (open.length ? `<div class="box"><header><h2>Đang mở</h2></header><div class="panel">${open.map((l) => `<div class="alert"><span class="t">${esc(l.universityName)}: ${esc(logWhere(l))}</span>${alertState(l)}</div>`).join('')}</div></div>` : '') +
    historyTable(state.logs, true);
}

// ---------- Devices ----------
function addDeviceForm() {
  const siteId = Number(state.addSite) || state.universities[0]?.id;
  const buildings = buildingsOf(siteId);
  const gws = state.gateways.filter((g) => g.universityId === siteId);
  return `<form class="form" id="addDev"><label>Khách hàng<select id="nd-site">${state.universities.map((u) => `<option value="${u.id}" ${u.id === siteId ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label>
    <label>Toà, tầng<select id="nd-floor" required>${buildings.flatMap((b) => Array.from({ length: b.floors }, (_, i) => `<option value="${b.id}:${i + 1}">${esc(b.name)} tầng ${i + 1}</option>`)).join('') || '<option value="">Chưa có toà nhà</option>'}</select></label>
    <label>Phòng (chỉ khu vực kín)<input id="nd-room" required maxlength="100" placeholder="WC nam, phòng VIP"></label>
    <label>Mã thiết bị<input id="nd-code" required maxlength="50" placeholder="In trên nhãn mạch"></label>
    <label>Gửi dữ liệu qua<select id="nd-gw"><option value="">Wi-Fi trực tiếp</option>${gws.map((g) => `<option value="${g.id}">${esc(g.name)}</option>`).join('')}</select></label>
    <button class="btn dark">${icon('plus')}Thêm thiết bị</button></form>`;
}

function pageDevices() {
  const admin = state.me.role === 'admin';
  const q = state.q.trim().toLowerCase();
  const all = state.devices;
  const matches = (d) => {
    if (admin && state.devSite && d.universityId !== Number(state.devSite)) return false;
    if (state.devStatus === 'smoke' && !d.activeSmokeLog) return false;
    if (state.devStatus === 'off' && !isOff(d)) return false;
    if (state.devStatus === 'ok' && (d.activeSmokeLog || isOff(d))) return false;
    const text = `${d.deviceCode} ${where(d)} ${admin ? university(d.universityId)?.name ?? '' : ''}`.toLowerCase();
    return !q || text.includes(q);
  };
  const rank = (d) => (d.activeSmokeLog ? 0 : isOff(d) ? 1 : 2);
  const list = all.filter(matches).sort((a, b) => rank(a) - rank(b));
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  state.pageNo = Math.min(Math.max(1, state.pageNo), pages);
  const from = (state.pageNo - 1) * PER_PAGE;
  const latest = latestFirmware();
  const gwOff = state.gateways.filter((g) => g.connection === 'offline' && (!admin || !state.devSite || g.universityId === Number(state.devSite)));
  const gwRows = gwOff.map((g) => `<div class="gwrow"><span><span class="st off">${esc(g.name)}</span>${admin ? `, ${esc(university(g.universityId)?.name)}` : ''}</span>
    <span>Mất kết nối ${ago(g.lastSeenAt).toLowerCase()}, ${g.deviceCount} node bị ảnh hưởng</span></div>`).join('');
  const filters = `<div class="filters"><input type="search" id="q" placeholder="Tìm theo mã, phòng${admin ? ', khách hàng' : ''}" value="${esc(state.q)}" aria-label="Tìm thiết bị">
    <select id="devStatus" aria-label="Lọc trạng thái">${[['', 'Mọi trạng thái'], ['smoke', 'Có khói'], ['off', 'Mất kết nối'], ['ok', 'Bình thường']].map(([v, l]) => `<option value="${v}" ${state.devStatus === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    ${admin ? `<select id="devSite" aria-label="Lọc khách hàng"><option value="">Tất cả khách hàng</option>${state.universities.map((u) => `<option value="${u.id}" ${state.devSite === String(u.id) ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>` : ''}</div>`;
  const sub = `${all.length} cảm biến` + (admin ? '' : '. Cần thêm hoặc thay thiết bị, liên hệ SmokeGuard.');
  return head('Thiết bị', sub) + (admin ? keyBox(state.newKey?.universityId) : '') +
    `<div class="box">${admin ? addDeviceForm() : ''}${gwRows}${filters}<div class="scroll"><table class="stack"><thead><tr><th>Mã</th>${admin ? '<th>Khách hàng</th>' : ''}<th>Vị trí</th><th>Kết nối</th><th>Trạng thái</th>${admin ? '<th>Firmware</th>' : ''}<th>Tín hiệu gần nhất</th></tr></thead><tbody>
    ${list.slice(from, from + PER_PAGE).map((d) => `<tr class="link" data-goto="${d.id}"><td data-l="Mã" style="white-space:nowrap">${esc(d.deviceCode)}</td>${admin ? `<td data-l="Khách hàng">${esc(university(d.universityId)?.name)}</td>` : ''}
      <td data-l="Vị trí">${esc(where(d))}</td><td data-l="Kết nối">${d.gatewayName ? esc(d.gatewayName) : 'Wi-Fi'}</td>
      <td data-l="Trạng thái"><span class="st ${stCls(d)}">${stText(d)}</span></td>
      ${admin ? `<td data-l="Firmware" style="${latest && d.firmwareVersion && d.firmwareVersion !== latest ? 'color:var(--off)' : ''}">${esc(d.firmwareVersion ?? '—')}</td>` : ''}
      <td data-l="Tín hiệu gần nhất">${ago(d.lastSeenAt)}</td></tr>`).join('') || '<tr><td class="muted">Không có thiết bị nào khớp.</td></tr>'}
    </tbody></table></div>
    <div class="pager"><span class="muted">${list.length ? `${from + 1}–${Math.min(from + PER_PAGE, list.length)} trên ${list.length}` : '0 kết quả'}</span>
      <button class="btn" data-pg="-1" ${state.pageNo === 1 ? 'disabled' : ''}>Trước</button><button class="btn" data-pg="1" ${state.pageNo === pages ? 'disabled' : ''}>Sau</button></div></div>`;
}

// ---------- Manager: supervisors, zones and shifts ----------
function zonePicker(universityId, chosen) {
  const has = (b, f) => chosen.some((z) => z.buildingId === b && z.floor === f);
  const buildings = buildingsOf(universityId);
  const summary = chosen.length ? chosen.map(zoneLabel).join(', ') : 'Cả cơ sở';
  return `<details class="pick" id="ns-zones"><summary>${summary}</summary><div class="opts">
    ${buildings.map((b) => `<b>${esc(b.name)}</b>${Array.from({ length: b.floors }, (_, i) => `<label><input type="checkbox" name="zone" value="${b.id}:${i + 1}" ${has(b.id, i + 1) ? 'checked' : ''}>Tầng ${i + 1}</label>`).join('')}`).join('')}
    <p class="muted" style="font-size:12px;padding:6px">Không chọn tầng nào: nhận cảnh báo cả cơ sở.</p></div></details>`;
}

function pageStaff() {
  const siteId = state.me.universityId;
  const supervisors = state.users.filter((u) => u.role === 'supervisor');
  const editing = supervisors.find((u) => u.id === state.editUserId) ?? null;
  const shiftValue = (u) => (u?.shiftStart == null ? '' : `${u.shiftStart}-${u.shiftEnd}`);
  const shiftOptions = [['', 'Cả ngày'], ...SHIFT_PRESETS.map(([n, a, b]) => [`${a}-${b}`, `${n} ${a}:00–${b}:00`])];
  if (editing && !shiftOptions.some(([v]) => v === shiftValue(editing))) shiftOptions.push([shiftValue(editing), shiftText(editing)]);
  const openCount = (u) => activeLogs().filter((l) => !u.zones.length || u.zones.some((z) => z.buildingId === l.device.buildingId && z.floor === l.device.floor)).length;
  return head('Nhân viên giám sát', `Mỗi người chỉ nhận cảnh báo ở khu vực được giao, trong ca trực của mình. Không ai nhận sau ${ESCALATE_AFTER_MINUTES} phút thì báo cho quản lý.`) +
  `<div class="box"><form class="form" id="staffForm">
      <label>Họ tên<input id="ns-name" required minlength="2" maxlength="100" value="${esc(editing?.fullName ?? '')}"></label>
      <label>Email<input id="ns-email" type="email" required value="${esc(editing?.email ?? '')}" ${editing ? 'disabled' : ''}></label>
      <label>${editing ? 'Mật khẩu mới (để trống nếu không đổi)' : 'Mật khẩu tạm'}<input id="ns-password" type="password" minlength="6" maxlength="72" autocomplete="new-password" ${editing ? '' : 'required'}></label>
      <label>Phân công${zonePicker(siteId, editing?.zones ?? [])}</label>
      <label>Ca trực<select id="ns-shift">${shiftOptions.map(([v, l]) => `<option value="${v}" ${v === shiftValue(editing) ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="actions"><button class="btn dark">${editing ? 'Lưu thay đổi' : `${icon('plus')}Tạo tài khoản giám sát`}</button>${editing ? '<button class="btn" type="button" id="cancelEdit">Huỷ</button>' : ''}</div></form>
    <div class="scroll"><table class="stack"><thead><tr><th>Họ tên</th><th>Email</th><th>Khu vực</th><th>Ca trực</th><th class="num">Cảnh báo đang mở</th><th></th></tr></thead><tbody>
    ${supervisors.map((u) => `<tr><td data-l="Họ tên">${esc(u.fullName)}</td><td data-l="Email">${esc(u.email)}</td>
      <td data-l="Khu vực">${u.zones.length ? u.zones.map(zoneLabel).join(', ') : 'Cả cơ sở'}</td>
      <td data-l="Ca trực">${shiftText(u)}${isOnShift(u) ? ' <span class="st" title="Đang trong ca"></span>' : ''}</td>
      <td class="num" data-l="Cảnh báo đang mở">${openCount(u)}</td>
      <td><div class="row" style="justify-content:flex-end;flex-wrap:nowrap"><button class="btn" data-edit-user="${u.id}">Sửa</button><button class="btn" data-del-user="${u.id}">Xoá</button></div></td></tr>`).join('') || '<tr><td class="muted">Chưa có nhân viên giám sát.</td></tr>'}
    </tbody></table></div></div>`;
}

// ---------- Admin: every customer ----------
function sitesTable(withForm) {
  const q = state.sq.trim().toLowerCase();
  const list = state.universities.filter((u) => !withForm || !q || `${u.name} ${CUSTOMER_TYPES[u.type]} ${u.address} ${u.code}`.toLowerCase().includes(q));
  const managerOf = (id) => state.users.find((u) => u.universityId === id && u.role === 'manager')?.fullName ?? 'Chưa có';
  return `<div class="box">${withForm ? `<form class="form" id="addSite"><label>Tên khách hàng<input id="nsite-name" required minlength="2" maxlength="150" placeholder="Trường THPT Mẫu"></label>
      <label>Mã<input id="nsite-code" required minlength="2" maxlength="20" placeholder="THPT-MAU"></label>
      <label>Loại<select id="nsite-type">${Object.entries(CUSTOMER_TYPES).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
      <label>Địa chỉ<input id="nsite-address" maxlength="255" placeholder="Quận 1, TP.HCM"></label><button class="btn dark">${icon('plus')}Thêm khách hàng</button></form>
    <div class="filters"><input type="search" id="sq" placeholder="Tìm theo tên, loại, địa chỉ" value="${esc(state.sq)}" aria-label="Tìm khách hàng"></div>` : ''}
  <div class="scroll"><table class="stack"><thead><tr><th>Khách hàng</th><th>Loại</th><th>Địa chỉ</th><th class="num">Cảm biến</th><th class="num">Mất kết nối</th><th class="num">Cảnh báo đang mở</th><th>Quản lý</th></tr></thead><tbody>
  ${list.map((u) => {
    const ds = state.devices.filter((d) => d.universityId === u.id);
    const off = ds.filter(isOff).length;
    const open = activeLogs().filter((l) => l.universityId === u.id).length;
    return `<tr class="link" data-site="${u.id}"><td data-l="Khách hàng"><b>${esc(u.name)}</b></td><td data-l="Loại">${CUSTOMER_TYPES[u.type] ?? ''}</td><td data-l="Địa chỉ">${esc(u.address)}</td>
      <td class="num" data-l="Cảm biến">${ds.length}</td><td class="num" data-l="Mất kết nối" style="${off ? 'color:var(--off)' : ''}">${off}</td>
      <td class="num" data-l="Cảnh báo đang mở" style="${open ? 'color:var(--smoke);font-weight:600' : ''}">${open}</td><td data-l="Quản lý">${esc(managerOf(u.id))}</td></tr>`;
  }).join('') || '<tr><td class="muted">Không có khách hàng nào khớp.</td></tr>'}
  </tbody></table></div></div>`;
}

function pageFleet() {
  const open = activeLogs();
  const gwOff = state.gateways.filter((g) => g.connection === 'offline');
  const nodeOff = state.devices.filter((d) => d.connection === 'offline');
  const latest = latestFirmware();
  const oldFw = latest ? state.devices.filter((d) => d.firmwareVersion && d.firmwareVersion !== latest).length : 0;
  return head('Tổng quan', 'Tất cả khách hàng đang dùng SmokeGuard') + `
  <div class="summary"><div><small>Khách hàng</small><strong>${state.universities.length}</strong></div><div><small>Cảm biến</small><strong>${state.devices.length}</strong></div>
    <div><small>Mất kết nối</small><strong style="color:var(--off)">${state.devices.filter(isOff).length}</strong></div><div><small>Cảnh báo đang mở</small><strong style="color:var(--smoke)">${open.length}</strong></div></div>
  ${sitesTable(false)}
  <div class="two"><div class="box"><header><h2>Cần bảo trì</h2><span class="muted">${latest ? `${oldFw} thiết bị chưa lên firmware ${esc(latest)}` : ''}</span></header><div class="scroll"><table class="stack"><tbody>
    ${gwOff.map((g) => `<tr class="link" data-site="${g.universityId}"><td data-l="Khách hàng">${esc(university(g.universityId)?.name)}</td><td data-l="Thiết bị"><b>${esc(g.name)}</b>, ${g.deviceCount} node bị ảnh hưởng</td><td data-l="Mất kết nối" class="num">${ago(g.lastSeenAt)}</td></tr>`).join('')}
    ${nodeOff.map((d) => `<tr class="link" data-goto="${d.id}"><td data-l="Khách hàng">${esc(university(d.universityId)?.name)}</td><td data-l="Thiết bị">${esc(where(d))}</td><td data-l="Mất kết nối" class="num">${ago(d.lastSeenAt)}</td></tr>`).join('')}
    ${gwOff.length || nodeOff.length ? '' : '<tr><td class="muted">Mọi thiết bị đang kết nối.</td></tr>'}</tbody></table></div></div>
  <div class="box"><header><h2>Cảnh báo đang mở</h2><span class="muted">Khách hàng tự xử lý</span></header><div class="scroll"><table class="stack"><tbody>
    ${open.map((l) => `<tr class="link" data-goto="${l.device.id}"><td data-l="Khách hàng">${esc(l.universityName)}</td><td data-l="Vị trí"><span class="st smoke">${esc(logWhere(l))}</span></td>
      <td data-l="Trạng thái">${l.status === 'detected' && l.escalatedAt ? 'Chưa ai nhận, đã báo quản lý' : LOG_STATUS[l.status][0]}</td><td data-l="Lúc" class="num">${clock(l.createdAt)}</td></tr>`).join('') || '<tr><td class="muted">Không có.</td></tr>'}
  </tbody></table></div></div></div>`;
}

function pageAccounts() {
  const managers = state.users.filter((u) => u.role === 'manager');
  return head('Tài khoản quản lý', 'Admin tạo quản lý cho từng khách hàng. Quản lý tự tạo tài khoản giám sát.') + `<div class="box">
    <form class="form" id="addMgr"><label>Họ tên<input id="nm-name" required minlength="2" maxlength="100"></label><label>Email<input id="nm-email" type="email" required></label>
      <label>Mật khẩu tạm<input id="nm-password" type="password" required minlength="6" maxlength="72" autocomplete="new-password"></label>
      <label>Khách hàng<select id="nm-site">${state.universities.map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select></label>
      <button class="btn dark">${icon('plus')}Tạo tài khoản quản lý</button></form>
    <div class="scroll"><table class="stack"><thead><tr><th>Họ tên</th><th>Email</th><th>Khách hàng</th><th class="num">Nhân viên giám sát</th><th></th></tr></thead><tbody>
    ${managers.map((u) => `<tr><td data-l="Họ tên">${esc(u.fullName)}</td><td data-l="Email">${esc(u.email)}</td><td data-l="Khách hàng">${esc(university(u.universityId)?.name)}</td>
      <td class="num" data-l="Giám sát">${state.users.filter((x) => x.universityId === u.universityId && x.role === 'supervisor').length}</td>
      <td><button class="btn" data-del-user="${u.id}">Xoá</button></td></tr>`).join('') || '<tr><td class="muted">Chưa có tài khoản quản lý.</td></tr>'}
    </tbody></table></div></div>`;
}

export const MENUS = {
  supervisor: [['alerts', 'Cảnh báo', 'bell'], ['zone', 'Khu vực của tôi', 'map'], ['history', 'Lịch sử', 'clock']],
  manager: [['map', 'Toà nhà', 'bld'], ['alerts', 'Cảnh báo', 'bell'], ['devices', 'Thiết bị', 'dev'], ['staff', 'Nhân viên', 'users']],
  admin: [['fleet', 'Tổng quan', 'home'], ['sites', 'Khách hàng', 'bld'], ['alerts', 'Cảnh báo', 'bell'], ['devices', 'Thiết bị', 'dev'], ['accounts', 'Tài khoản', 'users']],
};

export const PAGES = {
  alerts: () => ({ supervisor: pageSupAlerts, manager: pageAlerts, admin: pageAdminAlerts }[state.me.role]()),
  zone: pageSupZone,
  history: pageSupHistory,
  map: () => siteMap(state.me.universityId),
  devices: pageDevices,
  staff: pageStaff,
  fleet: pageFleet,
  sites: () => head('Khách hàng', 'Bấm vào một khách hàng để xem các tầng và thiết bị') + sitesTable(true),
  site: () => siteMap(state.siteId, '<a href="#sites">Khách hàng</a>'),
  accounts: pageAccounts,
};
