import { DeviceRepository } from '../repositories/DeviceRepository.js';
import { GatewayRepository } from '../repositories/GatewayRepository.js';
import { UniversityRepository } from '../repositories/UniversityRepository.js';
import { UserRepository } from '../repositories/UserRepository.js';
import { generateApiKeyPair } from '../utils/apiKey.js';
import { coversPlace } from '../utils/shift.js';
import { ensurePlace } from './placeChecks.js';

export class DeviceService {
  constructor() {
    this.deviceRepo = new DeviceRepository();
    this.gatewayRepo = new GatewayRepository();
    this.universityRepo = new UniversityRepository();
    this.userRepo = new UserRepository();
  }

  async getAll(requestUser, universityId = null) {
    const scope = requestUser.role === 'admin' ? universityId : requestUser.universityId;
    const devices = await this.deviceRepo.findAllWithState(scope);
    if (requestUser.role !== 'supervisor') return devices;

    const me = await this.userRepo.findById(requestUser.id);
    return devices.filter((device) => coversPlace(me, device));
  }

  async getById(id, requestUser) {
    const device = await this.deviceRepo.findById(id);
    if (!device || !this._canAccess(requestUser, device)) {
      throw this._createError('Không tìm thấy thiết bị', 404);
    }
    return device;
  }

  async create(payload) {
    await this._ensureUniversityExists(payload.universityId);
    await this._ensureUniqueDeviceCode(payload.deviceCode);
    await ensurePlace(payload, payload.universityId);

    if (payload.gatewayId) {
      await this._ensureGatewayMatchesUniversity(payload.gatewayId, payload.universityId);
      const device = await this.deviceRepo.insert({ ...payload, apiKeyHash: null });
      return { device, apiKey: null };
    }

    // Chế độ đơn lẻ (Wi-Fi trực tiếp lên Cloud) -> cấp API Key riêng
    const { plainKey, keyHash } = generateApiKeyPair('sg_dev');
    const device = await this.deviceRepo.insert({ ...payload, apiKeyHash: keyHash });
    return { device, apiKey: plainKey };
  }

  async update(id, payload, requestUser) {
    const device = await this.getById(id, requestUser);
    if (payload.buildingId !== undefined || payload.floor !== undefined) {
      await ensurePlace(
        { buildingId: payload.buildingId ?? device.buildingId, floor: payload.floor ?? device.floor },
        device.universityId
      );
    }
    return this.deviceRepo.update(id, payload);
  }

  // The old key stops working at once, e.g. when a node was lost or its key leaked.
  async rotateKey(id, requestUser) {
    const device = await this.getById(id, requestUser);
    if (device.gatewayId) {
      throw this._createError('This device sends through its gateway; rotate the gateway key instead', 400);
    }
    const { plainKey, keyHash } = generateApiKeyPair('sg_dev');
    await this.deviceRepo.setApiKeyHash(id, keyHash);
    return { device, apiKey: plainKey };
  }

  async delete(id, requestUser) {
    await this.getById(id, requestUser);
    return this.deviceRepo.delete(id);
  }

  _canAccess(requestUser, device) {
    return requestUser.role === 'admin' || requestUser.universityId === device.universityId;
  }

  async _ensureUniversityExists(universityId) {
    const university = await this.universityRepo.findById(universityId);
    if (!university) throw this._createError('Trường đại học không tồn tại', 400);
  }

  async _ensureUniqueDeviceCode(deviceCode) {
    const existing = await this.deviceRepo.findByCode(deviceCode);
    if (existing) throw this._createError('Mã thiết bị (deviceCode) đã tồn tại', 409);
  }

  async _ensureGatewayMatchesUniversity(gatewayId, universityId) {
    const gateway = await this.gatewayRepo.findById(gatewayId);
    if (!gateway) throw this._createError('Gateway không tồn tại', 400);
    if (gateway.universityId !== universityId) {
      throw this._createError('Gateway không thuộc cùng trường đại học với thiết bị', 400);
    }
  }

  _createError(message, statusCode) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
  }
}
