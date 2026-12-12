import http from 'http';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

import { initDatabase } from './config/initDb.js';
import { attachWebSocketServer } from './ws/socketServer.js';
import { errorHandler } from './middlewares/errorHandler.js';

import authRoutes from './routes/authRoutes.js';
import universityRoutes from './routes/universityRoutes.js';
import gatewayRoutes from './routes/gatewayRoutes.js';
import deviceRoutes from './routes/deviceRoutes.js';
import sensorReadingRoutes from './routes/sensorReadingRoutes.js';
import smokeLogRoutes from './routes/smokeLogRoutes.js';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 5000;

// Global Middlewares
app.use(cors());
app.use(express.json());

// REST API Routes
app.use('/api/auth', authRoutes);
app.use('/api/universities', universityRoutes);
app.use('/api/gateways', gatewayRoutes);
app.use('/api/devices', deviceRoutes);
app.use('/api/readings', sensorReadingRoutes);
app.use('/api/smoke-logs', smokeLogRoutes);

// Centralized Error Handler (đặt sau tất cả các Routes)
app.use(errorHandler);

// Khởi tạo HTTP & WebSocket Server
const server = http.createServer(app);
const { broadcastSmokeAlert } = attachWebSocketServer(server);
app.locals.broadcastSmokeAlert = broadcastSmokeAlert;

// Khởi chạy Database và Server
const startServer = async () => {
  await initDatabase();
  server.listen(PORT, () => {
    console.log(`HTTP Server: http://localhost:${PORT}`);
    console.log(`WebSocket Server: ws://localhost:${PORT}/ws`);
  });
};

startServer();