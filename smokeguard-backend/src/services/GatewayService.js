import crypto from 'crypto';
import { GatewayRepository } from '../repositories/GatewayRepository.js';
import { UniversityRepository } from '../repositories/UniversityRepository.js';

export class GatewayService {
  constructor() {
    this.gatewayRepo = new GatewayRepository();
    this.universityRepo = new UniversityRepository();
  }

  async getAll(requestUser) {
    const scopeUniversityId = requestUser.role === 'admin' ? null : requestUser.universityId;
    return this.gatewayRepo.findAll(scopeUniversityId);
  }

  async create(payload) {
    const uni = await this.universityRepo.findById(payload.universityId);
    if (!uni) throw this._createError('Trường đại học không tồn tại', 404);

    const { plainKey, keyHash } = this._generateApiKeyPair('sg_gw');
    const gateway = await this.gatewayRepo.insert({ ...payload, apiKeyHash: keyHash });

    return { gateway, apiKey: plainKey };
  }

  _generateApiKeyPair(prefix) {
    const plainKey = `${prefix}_${crypto.randomBytes(24).toString('hex')}`;
    const keyHash = crypto.createHash('sha256').update(plainKey).digest('hex');
    return { plainKey, keyHash };
  }

  _createError(message, statusCode) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
  }
}