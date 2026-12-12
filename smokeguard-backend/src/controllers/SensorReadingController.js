import { BaseController } from './BaseController.js';
import { SensorReadingService, SERIES_RANGES } from '../services/SensorReadingService.js';
import { SmokeLogService } from '../services/SmokeLogService.js';
import { notifySmokeLog } from '../ws/notify.js';

const MAX_LIMIT = 500;

export class SensorReadingController extends BaseController {
  constructor() {
    super();
    this.readingService = new SensorReadingService();
    this.smokeLogService = new SmokeLogService();
  }

  create = async (req, res, next) => {
    try {
      const { reading, smokeLog, event, device } = await this.readingService.recordReading(
        req.body,
        req.hardwareAuth
      );
      const realtime = req.app.locals.realtime;

      realtime?.broadcast(device.universityId, 'READING', {
        deviceId: device.id,
        pm25: reading.pm25,
        temp: reading.temp,
        humidity: reading.humidity,
        prediction: reading.prediction,
        createdAt: reading.createdAt,
      });

      if (event) {
        const view = await this.smokeLogService.getView(smokeLog.id);
        notifySmokeLog(realtime, event === 'started' ? 'SMOKE_ALERT' : 'SMOKE_LOG_UPDATED', view);
      }

      return this.sendCreated(res, { reading, smokeLog }, 'Ghi nhận dữ liệu cảm biến thành công');
    } catch (error) {
      next(error);
    }
  };

  getLatestByDevice = async (req, res, next) => {
    try {
      const limit = Math.min(Number(req.query.limit) || 50, MAX_LIMIT);
      const readings = await this.readingService.getLatestByDevice(
        Number(req.params.deviceId),
        limit,
        req.user
      );
      return this.sendSuccess(res, readings, 'Lấy lịch sử đo cảm biến thành công');
    } catch (error) {
      next(error);
    }
  };

  getSeries = async (req, res, next) => {
    try {
      const range = SERIES_RANGES[req.query.range] ? req.query.range : '30m';
      const series = await this.readingService.getSeries(Number(req.params.deviceId), range, req.user);
      return this.sendSuccess(res, { range, points: series }, 'Reading series fetched');
    } catch (error) {
      next(error);
    }
  };
}
