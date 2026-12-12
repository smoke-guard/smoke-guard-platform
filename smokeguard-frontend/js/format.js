export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const pad = (n) => String(n).padStart(2, '0');
const minutesSince = (time) => (Date.now() - new Date(time).getTime()) / 60000;

export const hms = (time) => {
  const d = new Date(time);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

// Today: 14:05. Other days: 14:05 03/12.
export const clock = (time) => {
  if (!time) return '';
  const d = new Date(time);
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return d.toDateString() === new Date().toDateString() ? hm : `${hm} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
};

export const ago = (time) => {
  if (!time) return 'Chưa bao giờ';
  const m = minutesSince(time);
  if (m < 1) return `${Math.max(1, Math.round(m * 60))} giây trước`;
  if (m < 60) return `${Math.round(m)} phút trước`;
  if (m < 1440) return `${Math.round(m / 60)} giờ trước`;
  return `${Math.round(m / 1440)} ngày trước`;
};

export const minutesAgo = (time) => minutesSince(time);

export const duration = (seconds) => {
  if (seconds == null) return '';
  const s = Math.round(seconds);
  if (s < 60) return `${s} giây`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} phút${s % 60 ? ` ${s % 60} giây` : ''}`;
  return `${Math.floor(m / 60)} giờ ${m % 60} phút`;
};

export const percent = (value) => (value == null ? '—' : `${Math.round(value * 100)}%`);
export const number = (value, digits = 0) => (value == null ? '—' : Number(value).toFixed(digits));

export const CUSTOMER_TYPES = { school: 'Trường học', restaurant: 'Nhà hàng', hospital: 'Bệnh viện', office: 'Văn phòng', other: 'Khác' };

export const SHIFT_PRESETS = [['Ca sáng', 6, 14], ['Ca chiều', 14, 22], ['Ca đêm', 22, 6]];

export const shiftText = ({ shiftStart, shiftEnd }) => {
  if (shiftStart == null) return 'Cả ngày';
  const preset = SHIFT_PRESETS.find(([, a, b]) => a === shiftStart && b === shiftEnd);
  const hours = `${shiftStart}:00–${shiftEnd}:00`;
  return preset ? `${preset[0]} ${hours}` : hours;
};

// Shifts are in the server's time zone, whatever the time zone of this browser.
const SHIFT_TIME_ZONE = 'Asia/Ho_Chi_Minh';
const hourInShiftZone = (date) =>
  Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: SHIFT_TIME_ZONE }).format(date));

export const isOnShift = ({ shiftStart, shiftEnd }, date = new Date()) => {
  if (shiftStart == null || shiftStart === shiftEnd) return true;
  const h = hourInShiftZone(date);
  return shiftStart < shiftEnd ? h >= shiftStart && h < shiftEnd : h >= shiftStart || h < shiftEnd;
};

export const ROLE_NAMES = { admin: 'Admin', manager: 'Quản lý', supervisor: 'Giám sát' };

export const LOG_STATUS = {
  detected: ['Chưa ai nhận', 'smoke'],
  acknowledged: ['Đang kiểm tra', 'smoke'],
  handled: ['Đã xử lý', 'done'],
  false_alarm: ['Báo nhầm', 'done'],
};

export const isActiveLog = (log) => log.status === 'detected' || log.status === 'acknowledged';

// Response time is what staff control: until someone took it, or closed it directly.
export const responseSeconds = (log) => {
  const end = log.acknowledgedAt || log.handledAt;
  return end ? (new Date(end) - new Date(log.createdAt)) / 1000 : null;
};

const SERVER_MESSAGES = [
  [/already taken this smoke log/, 'Đã có người nhận cảnh báo này rồi.'],
  [/smoke log is already closed/, 'Cảnh báo này đã được đóng.'],
  [/Email or username is already in use|Email hoặc username đã được sử dụng|Email already exists|Username already exists/, 'Email này đã có tài khoản.'],
  [/Email or password is incorrect|Email hoặc mật khẩu không đúng/, 'Sai email hoặc mật khẩu.'],
  [/Device code already exists|Mã thiết bị \(deviceCode\) đã tồn tại/, 'Mã thiết bị này đã có.'],
  [/Gateway code already exists/, 'Mã gateway này đã có.'],
  [/University code already exists|Mã trường đã tồn tại/, 'Mã khách hàng này đã có.'],
  [/still referenced/, 'Không xoá được vì vẫn còn dữ liệu đang dùng nó.'],
  [/only has (\d+) floors/, (m) => `Toà này chỉ có ${m[1]} tầng.`],
  [/Floor (\d+) still has/, (m) => `Tầng ${m[1]} vẫn còn thiết bị hoặc nhân viên được giao.`],
  [/password.*at least/i, 'Mật khẩu cần ít nhất 6 ký tự.'],
  [/You do not have permission|Bạn không có quyền/, 'Bạn không có quyền làm việc này.'],
  [/rotate the gateway key/, 'Thiết bị này đi qua gateway, hãy tạo lại mã khoá của gateway.'],
];

export function friendlyError(err) {
  if (err instanceof TypeError) return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';
  const message = err?.message ?? '';
  for (const [pattern, text] of SERVER_MESSAGES) {
    const match = message.match(pattern);
    if (match) return typeof text === 'function' ? text(match) : text;
  }
  // Some server messages are already written in Vietnamese.
  if (/[À-ỹđĐ]/.test(message)) return message;
  return `Không thực hiện được (${message || 'lỗi không rõ'}).`;
}
