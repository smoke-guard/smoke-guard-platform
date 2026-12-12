import { GatewayRepository } from '../repositories/GatewayRepository.js';
import { UniversityRepository } from '../repositories/UniversityRepository.js';
import { generateApiKeyPair } from '../utils/apiKey.js';
import { ensurePlace } from './placeChecks.js';

export class GatewayService {
  constructor() {
    this.gatewayRepo = new GatewayRepository();
    this.universityRepo = new UniversityRepository();
  }

  async getAll(requestUser, universityId = null) {
    const scope = requestUser.role === 'admin' ? universityId : requestUser.universityId;
    return this.gatewayRepo.findAll(scope);
  }

  async create(payload) {
    const university = await this.universityRepo.findById(payload.universityId);
    if (!university) throw this._createError('Trường đại học không tồn tại', 400);
    await ensurePlace(payload, payload.universityId);

    const { plainKey, keyHash } = generateApiKeyPair('sg_gw');
    const gateway = await this.gatewayRepo.insert({ ...payload, apiKeyHash: keyHash });

    return { gateway, apiKey: plainKey };
  }

  async update(id, payload) {
    const gateway = await this._getOrFail(id);
    if (payload.buildingId !== undefined || payload.floor !== undefined) {
      await ensurePlace(
        { buildingId: payload.buildingId ?? gateway.buildingId, floor: payload.floor ?? gateway.floor },
        gateway.universityId
      );
    }
    return this.gatewayRepo.update(id, payload);
  }

  async rotateKey(id) {
    const gateway = await this._getOrFail(id);
    const { plainKey, keyHash } = generateApiKeyPair('sg_gw');
    await this.gatewayRepo.setApiKeyHash(id, keyHash);
    return { gateway, apiKey: plainKey };
  }

  async delete(id) {
    await this._getOrFail(id);
    await this.gatewayRepo.delete(id);
  }

  async _getOrFail(id) {
    const gateway = await this.gatewayRepo.findById(id);
    if (!gateway) throw this._createError('Gateway not found', 404);
    return gateway;
  }

  _createError(message, statusCode) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
  }
}
