import { BaseController } from './BaseController.js';
import { DeviceService } from '../services/DeviceService.js';

export class DeviceController extends BaseController {
  constructor() {
    super();
    this.deviceService = new DeviceService();
  }

  getAll = async (req, res, next) => {
    try {
      const universityId = Number(req.query.universityId) || null;
      const devices = await this.deviceService.getAll(req.user, universityId);
      return this.sendSuccess(res, devices, 'Lấy danh sách thiết bị thành công');
    } catch (error) {
      next(error);
    }
  };

  getById = async (req, res, next) => {
    try {
      const device = await this.deviceService.getById(Number(req.params.id), req.user);
      return this.sendSuccess(res, device, 'Lấy chi tiết thiết bị thành công');
    } catch (error) {
      next(error);
    }
  };

  create = async (req, res, next) => {
    try {
      const result = await this.deviceService.create(req.body);
      return this.sendCreated(res, result, 'Thêm thiết bị mới thành công');
    } catch (error) {
      next(error);
    }
  };

  update = async (req, res, next) => {
    try {
      const updated = await this.deviceService.update(Number(req.params.id), req.body, req.user);
      return this.sendSuccess(res, updated, 'Cập nhật thiết bị thành công');
    } catch (error) {
      next(error);
    }
  };

  rotateKey = async (req, res, next) => {
    try {
      const result = await this.deviceService.rotateKey(Number(req.params.id), req.user);
      return this.sendSuccess(res, result, 'New API key created. Save it now, it is shown only once');
    } catch (error) {
      next(error);
    }
  };

  delete = async (req, res, next) => {
    try {
      const deleted = await this.deviceService.delete(Number(req.params.id), req.user);
      return this.sendSuccess(res, deleted, 'Xóa thiết bị thành công');
    } catch (error) {
      next(error);
    }
  };
}
