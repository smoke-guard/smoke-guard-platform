import { BaseController } from './BaseController.js';
import { UniversityService } from '../services/UniversityService.js';

export class UniversityController extends BaseController {
  constructor() {
    super();
    this.universityService = new UniversityService();
  }

  getAll = async (req, res, next) => {
    try {
      const universities = await this.universityService.getAll(req.user);
      return this.sendSuccess(res, universities, 'Lấy danh sách trường đại học thành công');
    } catch (error) {
      next(error);
    }
  };

  getById = async (req, res, next) => {
    try {
      const university = await this.universityService.getById(Number(req.params.id), req.user);
      return this.sendSuccess(res, university, 'Lấy thông tin trường đại học thành công');
    } catch (error) {
      next(error);
    }
  };

  create = async (req, res, next) => {
    try {
      const university = await this.universityService.create(req.body);
      return this.sendCreated(res, university, 'Tạo trường đại học thành công');
    } catch (error) {
      next(error);
    }
  };

  update = async (req, res, next) => {
    try {
      const university = await this.universityService.update(Number(req.params.id), req.body);
      return this.sendSuccess(res, university, 'Cập nhật trường đại học thành công');
    } catch (error) {
      next(error);
    }
  };

  delete = async (req, res, next) => {
    try {
      await this.universityService.delete(Number(req.params.id));
      return res.sendStatus(204);
    } catch (error) {
      next(error);
    }
  };
}
