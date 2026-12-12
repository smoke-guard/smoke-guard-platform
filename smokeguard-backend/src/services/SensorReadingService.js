import { SensorReadingRepository } from '../repositories/SensorReadingRepository.js';
import { SmokeLogRepository } from '../repositories/SmokeLogRepository.js';
import { DeviceRepository } from '../repositories/DeviceRepository.js';
import { GatewayRepository } from '../repositories/GatewayRepository.js';

// Only cigarette smoke raises alerts; the model's other classes count as normal air.
const ALERT_PREDICTION = 'smoke';
// Readings can flicker between smoke and normal. Smoke again within this window continues the same alert.
const REOPEN_WITHIN_SECONDS = 120;
// About 60-100 points per chart whatever the range.
export const SERIES_RANGES = {
  '30m': { spanSeconds: 30 * 60, bucketSeconds: 30 },
  '24h': { spanSeconds: 24 * 3600, bucketSeconds: 15 * 60 },
  '7d': { spanSeconds: 7 * 24 * 3600, bucketSeconds: 2 * 3600 },
};

export class SensorReadingService {
  constructor() {
    this.readingRepo = new SensorReadingRepository();
    this.smokeLogRepo = new SmokeLogRepository();
    this.deviceRepo = new DeviceRepository();
    this.gatewayRepo = new GatewayRepository();
  }

  async recordReading(payload, authContext) {
    const device = await this._authorizeTargetDevice(payload.deviceId, authContext);
    await this._touchHeartbeats(device.id, authContext, payload);

    const reading = await this.readingRepo.insert(payload);
    const { smokeLog, event } = await this._trackSmokeEpisode(device.id, reading);

    return { reading, smokeLog, event, device };
  }

  async getLatestByDevice(deviceId, limit, requestUser) {
    await this._getVisibleDevice(deviceId, requestUser);
    return this.readingRepo.findLatestByDevice(deviceId, limit);
  }

  async getSeries(deviceId, range, requestUser) {
    await this._getVisibleDevice(deviceId, requestUser);
    const { spanSeconds, bucketSeconds } = SERIES_RANGES[range];
    return this.readingRepo.findSeries(deviceId, spanSeconds, bucketSeconds);
  }

  async _getVisibleDevice(deviceId, requestUser) {
    const device = await this.deviceRepo.findById(deviceId);
    if (!device || (requestUser.role !== 'admin' && requestUser.universityId !== device.universityId)) {
      throw this._createError('Device not found', 404);
    }
    return device;
  }

  async _authorizeTargetDevice(deviceId, authContext) {
    const device = await this.deviceRepo.findById(deviceId);
    if (!device) throw this._createError('Thiết bị không tồn tại', 404);
    if (device.status === 'inactive') throw this._createError('Device is inactive', 403);

    if (authContext.type === 'device') {
      if (authContext.entity.id !== device.id) {
        throw this._createError('API Key thiết bị không khớp với deviceId gửi lên', 403);
      }
      if (device.gatewayId !== null) {
        throw this._createError('Thiết bị này thuộc quản lý của Gateway, không gửi trực tiếp', 403);
      }
    }

    if (authContext.type === 'gateway' && authContext.entity.status === 'inactive') {
      throw this._createError('Gateway is inactive', 403);
    }

    if (authContext.type === 'gateway' && device.gatewayId !== authContext.entity.id) {
      throw this._createError('Thiết bị không thuộc quyền quản lý của Gateway này', 403);
    }

    return device;
  }

  async _touchHeartbeats(deviceId, authContext, { firmwareVersion, rssi }) {
    await this.deviceRepo.touchLastSeen(deviceId, { firmwareVersion, rssi });
    if (authContext.type === 'gateway') {
      await this.gatewayRepo.touchLastSeen(authContext.entity.id);
    }
  }

  // event: 'started' for a new alert, 'changed' when an open alert ended or came back, otherwise null.
  async _trackSmokeEpisode(deviceId, reading) {
    if (reading.prediction !== ALERT_PREDICTION) {
      const ended = await this.smokeLogRepo.closeOpen(deviceId);
      return { smokeLog: ended, event: ended ? 'changed' : null };
    }

    if (await this.smokeLogRepo.hasOpen(deviceId)) return { smokeLog: null, event: null };

    const reopened = await this.smokeLogRepo.reopenRecent(deviceId, REOPEN_WITHIN_SECONDS);
    if (reopened) return { smokeLog: reopened, event: 'changed' };

    const created = await this.smokeLogRepo.insertIfNoneOpen(deviceId, reading.id);
    return { smokeLog: created, event: created ? 'started' : null };
  }

  _createError(message, statusCode) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
  }
}