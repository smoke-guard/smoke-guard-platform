import { SmokeLogRepository } from '../repositories/SmokeLogRepository.js';

export class SmokeLogService {
  constructor() {
    this.smokeLogRepo = new SmokeLogRepository();
  }

  async getRecentLogs(requestUser, limit = 50) {
    const scopeUniversityId = requestUser.role === 'admin' ? null : requestUser.universityId;
    return this.smokeLogRepo.findRecent(scopeUniversityId, limit);
  }

  async handleLog(logId, status, requestUser) {
    const existing = await this.smokeLogRepo.findById(logId);
    if (!existing) {
      const err = new Error('Không tìm thấy nhật ký cảnh báo');
      err.statusCode = 404;
      throw err;
    }

    return this.smokeLogRepo.updateStatus(logId, {
      status,
      handledBy: requestUser.id,
    });
  }
}