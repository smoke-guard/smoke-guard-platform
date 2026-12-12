import { SensorReadingRepository } from '../repositories/SensorReadingRepository.js';
import { SmokeLogRepository } from '../repositories/SmokeLogRepository.js';
import { DeviceRepository } from '../repositories/DeviceRepository.js';
import { GatewayRepository } from '../repositories/GatewayRepository.js';

const ALERT_PREDICTIONS = new Set(['smoke', 'vape']);

export class SensorReadingService {
  constructor() {
    this.readingRepo = new SensorReadingRepository();
    this.smokeLogRepo = new SmokeLogRepository();
    this.deviceRepo = new DeviceRepository();
    this.gatewayRepo = new GatewayRepository();
  }

  async recordReading(payload, authContext) {
    const device = await this._authorizeTargetDevice(payload.deviceId, authContext);
    await this._touchHeartbeats(device.id, authContext);

    const reading = await this.readingRepo.insert(payload);
    const smokeLog = await this._createAlertLogIfNeeded(reading);

    return { reading, smokeLog, device };
  }

  async getLatestByDevice(deviceId, limit = 50) {
    return this.readingRepo.findLatestByDevice(deviceId, limit);
  }

  async _authorizeTargetDevice(deviceId, authContext) {
    const device = await this.deviceRepo.findById(deviceId);
    if (!device) throw this._createError('Thiết bị không tồn tại', 404);

    if (authContext.type === 'device') {
      if (authContext.entity.id !== device.id) {
        throw this._createError('API Key thiết bị không khớp với deviceId gửi lên', 403);
      }
      if (device.gatewayId !== null) {
        throw this._createError('Thiết bị này thuộc quản lý của Gateway, không gửi trực tiếp', 403);
      }
    }

    if (authContext.type === 'gateway' && device.gatewayId !== authContext.entity.id) {
      throw this._createError('Thiết bị không thuộc quyền quản lý của Gateway này', 403);
    }

    return device;
  }

  async _touchHeartbeats(deviceId, authContext) {
    await this.deviceRepo.touchLastSeen(deviceId);
    if (authContext.type === 'gateway') {
      await this.gatewayRepo.touchLastSeen(authContext.entity.id);
    }
  }

  async _createAlertLogIfNeeded(reading) {
    if (!ALERT_PREDICTIONS.has(reading.prediction)) return null;
    return this.smokeLogRepo.insert(reading.id, 'detected');
  }

  _createError(message, statusCode) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
  }
}