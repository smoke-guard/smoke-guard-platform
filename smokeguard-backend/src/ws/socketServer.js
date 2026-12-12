import jwt from 'jsonwebtoken';
import WebSocket, { WebSocketServer } from 'ws';
import { UserRepository } from '../repositories/UserRepository.js';
import { coversPlace, isOnShift } from '../utils/shift.js';

const HEARTBEAT_MS = 30000;
const userRepo = new UserRepository();

function sendJson(socket, payload) {
  if (socket.readyState !== WebSocket.OPEN) return;
  socket.send(JSON.stringify(payload));
}

function authenticateSocket(request) {
  const token = new URL(request.url, 'http://localhost').searchParams.get('token');
  if (!token) return null;
  try {
    return jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
  } catch {
    return null;
  }
}

function canReceive(socket, universityId, { place = null, onShiftOnly = false } = {}) {
  const { user, profile } = socket;
  if (user.role === 'admin') return true;
  if (user.universityId !== universityId) return false;
  if (user.role !== 'supervisor') return true;
  // Until the profile has loaded, a supervisor gets everything rather than missing an alert.
  if (!profile) return true;
  if (place && !coversPlace(profile, place)) return false;
  return !onShiftOnly || isOnShift(profile);
}

export function attachWebSocketServer(server) {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 * 1024 });

  // Ping-Pong Heartbeat mỗi 30 giây để dọn ghost connections
  const heartbeat = setInterval(() => {
    for (const client of wss.clients) {
      if (client.isAlive === false) {
        client.terminate();
        continue;
      }
      client.isAlive = false;
      client.ping();
    }
  }, HEARTBEAT_MS);
  wss.on('close', () => clearInterval(heartbeat));

  const loadProfile = async (socket) => {
    try {
      socket.profile = await userRepo.findById(socket.user.id);
    } catch (err) {
      console.error('Could not load WebSocket user profile:', err.message);
    }
  };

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
    socket.on('error', (err) => console.error('❌ Lỗi WebSocket client:', err.message));
    if (user.role === 'supervisor') loadProfile(socket);

    sendJson(socket, {
      type: 'WELCOME',
      message: 'Đã kết nối kênh cảnh báo thời gian thực SmokeGuard',
      user: { id: user.id, role: user.role, universityId: user.universityId },
      timestamp: new Date().toISOString(),
    });
  });

  // Chỉ broadcast tới Admin toàn hệ thống hoặc cán bộ thuộc đúng trường của thiết bị
  function broadcast(universityId, type, data, audience) {
    const payload = { type, data, timestamp: new Date().toISOString() };
    for (const client of wss.clients) {
      if (client.user && canReceive(client, universityId, audience)) sendJson(client, payload);
    }
  }

  // Called after a user's zones or shift change.
  function refreshUser(userId) {
    for (const client of wss.clients) {
      if (client.user?.id === userId && client.user.role === 'supervisor') loadProfile(client);
    }
  }

  return { broadcast, refreshUser };
}
