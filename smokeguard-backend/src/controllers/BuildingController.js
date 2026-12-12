import { BaseController } from './BaseController.js';
import { BuildingService } from '../services/BuildingService.js';

export class BuildingController extends BaseController {
  constructor() {
    super();
    this.buildingService = new BuildingService();
  }

  getAll = async (req, res, next) => {
    try {
      const universityId = Number(req.query.universityId) || null;
      const buildings = await this.buildingService.getAll(req.user, universityId);
      return this.sendSuccess(res, buildings, 'Buildings fetched');
    } catch (error) {
      next(error);
    }
  };

  create = async (req, res, next) => {
    try {
      const building = await this.buildingService.create(req.body);
      return this.sendCreated(res, building, 'Building created');
    } catch (error) {
      next(error);
    }
  };

  update = async (req, res, next) => {
    try {
      const building = await this.buildingService.update(Number(req.params.id), req.body);
      return this.sendSuccess(res, building, 'Building updated');
    } catch (error) {
      next(error);
    }
  };

  delete = async (req, res, next) => {
    try {
      await this.buildingService.delete(Number(req.params.id));
      return res.sendStatus(204);
    } catch (error) {
      next(error);
    }
  };
}
