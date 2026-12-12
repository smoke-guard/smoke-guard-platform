import { BaseController } from './BaseController.js';
import { SensorReadingService } from '../services/SensorReadingService.js';

export class SensorReadingController extends BaseController {
  constructor() {
    super();
    this.readingService = new SensorReadingService();
  }

  create = async (req, res, next) => {
    try {
      const { reading, smokeLog, device } = await this.readingService.recordReading(
        req.body,
        req.hardwareAuth
      );

      if (smokeLog && req.app.locals.broadcastSmokeAlert) {
        req.app.locals.broadcastSmokeAlert({ smokeLog, reading, device });
      }

      return this.sendCreated(res, { reading, smokeLog }, 'Ghi nhận dữ liệu cảm biến thành công');
    } catch (error) {
      next(error);
    }
  };

  getLatestByDevice = async (req, res, next) => {
    try {
      const limit = Number(req.query.limit) || 50;
      const readings = await this.readingService.getLatestByDevice(
        Number(req.params.deviceId),
        limit
      );
      return this.sendSuccess(res, readings, 'Lấy lịch sử đo cảm biến thành công');
    } catch (error) {
      next(error);
    }
  };
}