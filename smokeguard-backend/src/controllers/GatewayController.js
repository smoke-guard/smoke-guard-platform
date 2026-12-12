import { BaseController } from './BaseController.js';
import { GatewayService } from '../services/GatewayService.js';

export class GatewayController extends BaseController {
  constructor() {
    super();
    this.gatewayService = new GatewayService();
  }

  getAll = async (req, res, next) => {
    try {
      const gateways = await this.gatewayService.getAll(req.user);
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
}