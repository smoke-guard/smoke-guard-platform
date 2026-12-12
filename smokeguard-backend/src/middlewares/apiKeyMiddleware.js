import crypto from 'crypto';
import { GatewayRepository } from '../repositories/GatewayRepository.js';
import { DeviceRepository } from '../repositories/DeviceRepository.js';

const gatewayRepo = new GatewayRepository();
const deviceRepo = new DeviceRepository();

export const authenticateHardwareKey = async (req, res, next) => {
  try {
    const rawKey = req.headers['x-api-key'];
    if (!rawKey) {
      return res.status(401).json({ status: 401, message: 'Thiếu header x-api-key' });
    }

    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

    // Nhánh 1: Kiểm tra khóa của Gateway
    const gateway = await gatewayRepo.findByApiKeyHash(keyHash);
    if (gateway) {
      req.hardwareAuth = { type: 'gateway', entity: gateway };
      return next();
    }

    // Nhánh 2: Kiểm tra khóa của Node đơn lẻ (Wi-Fi trực tiếp)
    const device = await deviceRepo.findByApiKeyHash(keyHash);
    if (device) {
      req.hardwareAuth = { type: 'device', entity: device };
      return next();
    }

    return res.status(403).json({ status: 403, message: 'API Key thiết bị không hợp lệ' });
  } catch (error) {
    next(error);
  }
};