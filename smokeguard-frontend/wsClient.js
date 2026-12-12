const API_BASE = 'http://localhost:5000/api';
const WS_BASE = 'ws://localhost:5000/ws';

let socket = null;
let reconnectTimer = null;

export function connectSmokeSocket({ onStatusChange, onSmokeAlert }) {
  const token = localStorage.getItem('accessToken');
  if (!token) {
    onStatusChange?.('disconnected', 'Chưa đăng nhập');
    return;
  }

  // Đóng kết nối cũ nếu đang mở hoặc đang kết nối
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
    socket.onclose = null;
    socket.close();
  }

  const wsUrl = `${WS_BASE}?token=${encodeURIComponent(token)}`;
  socket = new WebSocket(wsUrl);

  socket.onopen = () => {
    onStatusChange?.('connecting', 'Đang xác thực...');
  };

  socket.onmessage = (event) => {
    try {
      const payload = JSON.parse(event.data);

      if (payload.type === 'WELCOME') {
        onStatusChange?.('connected', `Trực tuyến (${payload.user?.role || 'user'})`);
        return;
      }

      if (payload.type === 'SMOKE_ALERT' && payload.data) {
        const normalizedAlert = normalizeWsAlert(payload.data);
        onSmokeAlert?.(normalizedAlert);
      }
    } catch (err) {
      console.error('Lỗi đọc dữ liệu WebSocket:', err);
    }
  };

  socket.onerror = () => {
    onStatusChange?.('error', 'Lỗi kết nối WebSocket');
  };

  socket.onclose = async (event) => {
    // Mã 1008: accessToken thiếu hoặc hết hạn -> thử dùng refreshToken lấy token mới
    if (event.code === 1008) {
      onStatusChange?.('disconnected', 'Đang làm mới phiên...');
      const refreshed = await tryRefreshAccessToken();
      if (refreshed) {
        connectSmokeSocket({ onStatusChange, onSmokeAlert });
      } else {
        onStatusChange?.('disconnected', 'Hết phiên đăng nhập');
      }
      return;
    }

    onStatusChange?.('disconnected', 'Mất kết nối, thử lại sau 3s...');
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => {
      connectSmokeSocket({ onStatusChange, onSmokeAlert });
    }, 3000);
  };
}

export function disconnectSmokeSocket() {
  clearTimeout(reconnectTimer);
  if (socket) {
    socket.onclose = null; // Tránh tự kết nối lại khi người dùng chủ động đăng xuất
    socket.close();
    socket = null;
  }
}

// Chuẩn hóa dữ liệu SMOKE_ALERT từ camelCase về cùng cấu trúc hiển thị của app.js
function normalizeWsAlert({ smokeLog, reading, device }) {
  return {
    id: smokeLog.id,
    readingId: Number(smokeLog.readingId),
    status: smokeLog.status,
    createdAt: smokeLog.createdAt,
    deviceCode: device.deviceCode,
    deviceName: device.name,
    location: device.location,
    prediction: reading.prediction,
    confidence: reading.confidence,
    pm25: reading.pm25,
    gasRes: reading.gasRes,
  };
}

async function tryRefreshAccessToken() {
  const refreshToken = localStorage.getItem('refreshToken');
  if (!refreshToken) return false;

  try {
    const res = await fetch(`${API_BASE}/auth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: refreshToken }),
    });

    if (!res.ok) return false;

    const json = await res.json();
    if (json?.data?.accessToken) {
      localStorage.setItem('accessToken', json.data.accessToken);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}