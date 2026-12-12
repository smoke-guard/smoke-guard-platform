import { BuildingRepository } from '../repositories/BuildingRepository.js';
import { UniversityRepository } from '../repositories/UniversityRepository.js';

export class BuildingService {
  constructor() {
    this.buildingRepo = new BuildingRepository();
    this.universityRepo = new UniversityRepository();
  }

  async getAll(requestUser, universityId = null) {
    const scope = requestUser.role === 'admin' ? universityId : requestUser.universityId;
    return this.buildingRepo.findAll(scope);
  }

  async create(payload) {
    const university = await this.universityRepo.findById(payload.universityId);
    if (!university) throw this._createError('University does not exist', 400);
    return this.buildingRepo.insert(payload);
  }

  async update(id, payload) {
    const building = await this.buildingRepo.findById(id);
    if (!building) throw this._createError('Building not found', 404);

    if (payload.floors && payload.floors < building.floors) {
      const highest = await this.buildingRepo.highestUsedFloor(id);
      if (payload.floors < highest) {
        throw this._createError(`Floor ${highest} still has devices or staff assigned`, 409);
      }
    }
    return this.buildingRepo.update(id, payload);
  }

  async delete(id) {
    const deleted = await this.buildingRepo.delete(id);
    if (!deleted) throw this._createError('Building not found', 404);
  }

  _createError(message, statusCode) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
  }
}
