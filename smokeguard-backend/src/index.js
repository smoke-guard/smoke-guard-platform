import http from 'http';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

import { initDatabase } from './config/initDb.js';
import { attachWebSocketServer } from './ws/socketServer.js';
import { errorHandler, notFound } from './middlewares/errorHandler.js';
import { startBackgroundJobs } from './jobs/backgroundJobs.js';

import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import universityRoutes from './routes/universityRoutes.js';
import buildingRoutes from './routes/buildingRoutes.js';
import gatewayRoutes from './routes/gatewayRoutes.js';
import deviceRoutes from './routes/deviceRoutes.js';
import sensorReadingRoutes from './routes/sensorReadingRoutes.js';
import smokeLogRoutes from './routes/smokeLogRoutes.js';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/universities', universityRoutes);
app.use('/api/buildings', buildingRoutes);
app.use('/api/gateways', gatewayRoutes);
app.use('/api/devices', deviceRoutes);
app.use('/api/readings', sensorReadingRoutes);
app.use('/api/smoke-logs', smokeLogRoutes);

// The web app lives next to the backend in this repo, so one server runs both.
app.use(express.static(fileURLToPath(new URL('../../smokeguard-frontend', import.meta.url))));

// Centralized Error Handler (đặt sau tất cả các Routes)
app.use(notFound);
app.use(errorHandler);

// Khởi tạo HTTP & WebSocket Server
const server = http.createServer(app);
const realtime = attachWebSocketServer(server);
app.locals.realtime = realtime;

// Khởi chạy Database và Server
const startServer = async () => {
  try {
    await initDatabase();
    startBackgroundJobs(realtime);
    server.listen(PORT, () => {
      console.log(`HTTP Server: http://localhost:${PORT}`);
      console.log(`WebSocket Server: ws://localhost:${PORT}/ws`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();
