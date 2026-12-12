import jwt from 'jsonwebtoken';
import WebSocket, { WebSocketServer } from 'ws';

function sendJson(socket, payload) {
  if (socket.readyState !== WebSocket.OPEN) return;
  socket.send(JSON.stringify(payload));
}

function authenticateSocket(request) {
  const url = new URL(request.url, 'http://localhost');
  const token = url.searchParams.get('token');
  if (!token) return null;

  try {
    return jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
  } catch {
    return null;
  }
}

function canReceiveAlert(socketUser, targetUniversityId) {
  if (!socketUser) return false;
  if (socketUser.role === 'admin') return true;
  return socketUser.universityId === targetUniversityId;
}

export function attachWebSocketServer(server) {
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 1024 * 1024, // 1MB
  });

  // Ping-Pong Heartbeat mỗi 30 giây để dọn ghost connections
  const heartbeatInterval = setInterval(() => {
    for (const client of wss.clients) {
      if (client.isAlive === false) {
        client.terminate();
        continue;
      }
      client.isAlive = false;
      client.ping();
    }
  }, 30000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  wss.on('connection', (socket, request) => {
    const user = authenticateSocket(request);
    if (!user) {
      socket.close(1008, 'Token không hợp lệ hoặc bị thiếu');
      return;
    }

    socket.user = user;
    socket.isAlive = true;

    socket.on('pong', () => {
      socket.isAlive = true;
    });

    socket.on('error', (err) => {
      console.error('❌ Lỗi WebSocket client:', err.message);
    });

    sendJson(socket, {
      type: 'WELCOME',
      message: 'Đã kết nối kênh cảnh báo thời gian thực SmokeGuard',
      user: {
        id: user.id,
        role: user.role,
        universityId: user.universityId,
      },
      timestamp: new Date().toISOString(),
    });
  });

  // Chỉ broadcast tới Admin toàn hệ thống hoặc cán bộ thuộc đúng trường của thiết bị
  function broadcastSmokeAlert({ smokeLog, reading, device }) {
    try {
      const payload = {
        type: 'SMOKE_ALERT',
        data: {
          smokeLog,
          reading,
          device: {
            id: device.id,
            deviceCode: device.deviceCode,
            name: device.name,
            location: device.location,
            universityId: device.universityId,
          },
        },
        timestamp: new Date().toISOString(),
      };

      for (const client of wss.clients) {
        if (client.readyState !== WebSocket.OPEN) continue;
        if (!canReceiveAlert(client.user, device.universityId)) continue;
        sendJson(client, payload);
      }
    } catch (error) {
      console.error('❌ Lỗi broadcast WebSocket:', error.message);
    }
  }

  return { broadcastSmokeAlert };
}