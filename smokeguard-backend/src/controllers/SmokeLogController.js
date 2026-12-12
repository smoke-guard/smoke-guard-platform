import { BaseController } from './BaseController.js';
import { SmokeLogService } from '../services/SmokeLogService.js';

export class SmokeLogController extends BaseController {
  constructor() {
    super();
    this.smokeLogService = new SmokeLogService();
  }

  getRecent = async (req, res, next) => {
    try {
      const limit = Number(req.query.limit) || 50;
      const logs = await this.smokeLogService.getRecentLogs(req.user, limit);
      return this.sendSuccess(res, logs, 'Lấy danh sách cảnh báo khói thành công');
    } catch (error) {
      next(error);
    }
  };

  handle = async (req, res, next) => {
    try {
      const updatedLog = await this.smokeLogService.handleLog(
        Number(req.params.id),
        req.body.status,
        req.user
      );
      return this.sendSuccess(res, updatedLog, 'Cập nhật trạng thái xử lý thành công');
    } catch (error) {
      next(error);
    }
  };
}