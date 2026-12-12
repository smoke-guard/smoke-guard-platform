import { SmokeLogRepository } from '../repositories/SmokeLogRepository.js';
import { settings } from '../config/settings.js';

export class SmokeLogService {
  constructor() {
    this.smokeLogRepo = new SmokeLogRepository();
  }

  async getLogs(requestUser, { days = null, activeOnly = false, limit = 50, universityId = null } = {}) {
    return this.smokeLogRepo.findViews({
      universityId: requestUser.role === 'admin' ? universityId : requestUser.universityId,
      zoneUserId: requestUser.role === 'supervisor' ? requestUser.id : null,
      days,
      activeOnly,
      limit,
    });
  }

  async getStats(requestUser, { days = 30, universityId = null } = {}) {
    return this.smokeLogRepo.stats({
      universityId: requestUser.role === 'admin' ? universityId : requestUser.universityId,
      days,
      timeZone: settings.timeZone,
    });
  }

  async getView(id) {
    return this.smokeLogRepo.findViewById(id);
  }

  async handleLog(logId, status, requestUser) {
    const universityId = await this.smokeLogRepo.findUniversityId(logId);
    if (universityId === null || universityId !== requestUser.universityId) {
      throw this._createError('Không tìm thấy nhật ký cảnh báo', 404);
    }

    const changed = status === 'acknowledged'
      ? await this.smokeLogRepo.acknowledge(logId, requestUser.id)
      : await this.smokeLogRepo.close(logId, status, requestUser.id);

    if (!changed) {
      const message = status === 'acknowledged'
        ? 'Someone has already taken this smoke log'
        : 'This smoke log is already closed';
      throw this._createError(message, 409);
    }
    return this.smokeLogRepo.findViewById(logId);
  }

  _createError(message, statusCode) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
  }
}
