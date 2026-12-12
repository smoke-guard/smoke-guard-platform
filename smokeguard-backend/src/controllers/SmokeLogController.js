import { BaseController } from './BaseController.js';
import { SmokeLogService } from '../services/SmokeLogService.js';
import { notifySmokeLog } from '../ws/notify.js';

const positiveInt = (value, fallback, max) => {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? Math.min(number, max) : fallback;
};

export class SmokeLogController extends BaseController {
  constructor() {
    super();
    this.smokeLogService = new SmokeLogService();
  }

  getRecent = async (req, res, next) => {
    try {
      const logs = await this.smokeLogService.getLogs(req.user, {
        days: positiveInt(req.query.days, null, 366),
        limit: positiveInt(req.query.limit, 50, 500),
        activeOnly: req.query.active === 'true',
        universityId: positiveInt(req.query.universityId, null, Number.MAX_SAFE_INTEGER),
      });
      return this.sendSuccess(res, logs, 'Lấy danh sách cảnh báo khói thành công');
    } catch (error) {
      next(error);
    }
  };

  getStats = async (req, res, next) => {
    try {
      const stats = await this.smokeLogService.getStats(req.user, {
        days: positiveInt(req.query.days, 30, 366),
        universityId: positiveInt(req.query.universityId, null, Number.MAX_SAFE_INTEGER),
      });
      return this.sendSuccess(res, stats, 'Smoke log stats fetched');
    } catch (error) {
      next(error);
    }
  };

  handle = async (req, res, next) => {
    try {
      const smokeLog = await this.smokeLogService.handleLog(Number(req.params.id), req.body.status, req.user);
      notifySmokeLog(req.app.locals.realtime, 'SMOKE_LOG_UPDATED', smokeLog);
      return this.sendSuccess(res, smokeLog, 'Cập nhật trạng thái xử lý thành công');
    } catch (error) {
      next(error);
    }
  };
}
