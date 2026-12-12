import { BaseController } from './BaseController.js';
import { GatewayService } from '../services/GatewayService.js';

export class GatewayController extends BaseController {
  constructor() {
    super();
    this.gatewayService = new GatewayService();
  }

  getAll = async (req, res, next) => {
    try {
      const universityId = Number(req.query.universityId) || null;
      const gateways = await this.gatewayService.getAll(req.user, universityId);
      return this.sendSuccess(res, gateways, 'Lấy danh sách Gateway thành công');
    } catch (error) {
      next(error);
    }
  };

  create = async (req, res, next) => {
    try {
      const result = await this.gatewayService.create(req.body);
      return this.sendCreated(res, result, 'Tạo Gateway thành công (lưu lại apiKey ngay)');
    } catch (error) {
      next(error);
    }
  };

  update = async (req, res, next) => {
    try {
      const gateway = await this.gatewayService.update(Number(req.params.id), req.body);
      return this.sendSuccess(res, gateway, 'Gateway updated');
    } catch (error) {
      next(error);
    }
  };

  rotateKey = async (req, res, next) => {
    try {
      const result = await this.gatewayService.rotateKey(Number(req.params.id));
      return this.sendSuccess(res, result, 'New API key created. Save it now, it is shown only once');
    } catch (error) {
      next(error);
    }
  };

  delete = async (req, res, next) => {
    try {
      await this.gatewayService.delete(Number(req.params.id));
      return res.sendStatus(204);
    } catch (error) {
      next(error);
    }
  };
}
