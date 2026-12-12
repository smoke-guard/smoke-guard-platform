import crypto from 'crypto';
import { DeviceRepository } from '../repositories/DeviceRepository.js';
import { GatewayRepository } from '../repositories/GatewayRepository.js';
import { UniversityRepository } from '../repositories/UniversityRepository.js';

export class DeviceService {
  constructor() {
    this.deviceRepo = new DeviceRepository();
    this.gatewayRepo = new GatewayRepository();
    this.universityRepo = new UniversityRepository();
  }

  async getAll(requestUser) {
    const scopeUniversityId = requestUser.role === 'admin' ? null : requestUser.universityId;
    return this.deviceRepo.findAll(scopeUniversityId);
  }

  async getById(id) {
    const device = await this.deviceRepo.findById(id);
    if (!device) throw this._createError('Không tìm thấy thiết bị', 404);
    return device;
  }

  async create(payload) {
    await this._ensureUniversityExists(payload.universityId);
    await this._ensureUniqueDeviceCode(payload.deviceCode);

    if (payload.gatewayId) {
      await this._ensureGatewayMatchesUniversity(payload.gatewayId, payload.universityId);
      const device = await this.deviceRepo.insert({ ...payload, apiKeyHash: null });
      return { device, apiKey: null };
    }

    // Chế độ đơn lẻ (Wi-Fi trực tiếp lên Cloud) -> cấp API Key riêng
    const { plainKey, keyHash } = this._generateApiKeyPair('sg_dev');
    const device = await this.deviceRepo.insert({ ...payload, apiKeyHash: keyHash });
    return { device, apiKey: plainKey };
  }

  async update(id, payload) {
    const existing = await this.getById(id);
    if (payload.gatewayId) {
      await this._ensureGatewayMatchesUniversity(payload.gatewayId, existing.universityId);
    }
    return this.deviceRepo.update(id, payload);
  }

  async delete(id) {
    const deleted = await this.deviceRepo.delete(id);
    if (!deleted) throw this._createError('Không tìm thấy thiết bị để xóa', 404);
    return deleted;
  }

  async _ensureUniversityExists(universityId) {
    const uni = await this.universityRepo.findById(universityId);
    if (!uni) throw this._createError('Trường đại học không tồn tại', 404);
  }

  async _ensureUniqueDeviceCode(deviceCode) {
    const existing = await this.deviceRepo.findByCode(deviceCode);
    if (existing) throw this._createError('Mã thiết bị (deviceCode) đã tồn tại', 409);
  }

  async _ensureGatewayMatchesUniversity(gatewayId, universityId) {
    const gateway = await this.gatewayRepo.findById(gatewayId);
    if (!gateway) throw this._createError('Gateway không tồn tại', 404);
    if (gateway.universityId !== universityId) {
      throw this._createError('Gateway không thuộc cùng trường đại học với thiết bị', 400);
    }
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