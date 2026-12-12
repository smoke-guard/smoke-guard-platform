import { UniversityRepository } from '../repositories/UniversityRepository.js';

export class UniversityService {
  constructor() {
    this.universityRepo = new UniversityRepository();
  }

  async getAll() {
    return this.universityRepo.findAll();
  }

  async getById(id) {
    const uni = await this.universityRepo.findById(id);
    if (!uni) throw this._createError('Không tìm thấy trường đại học', 404);
    return uni;
  }

  async create(payload) {
    const existing = await this.universityRepo.findByCode(payload.code);
    if (existing) throw this._createError('Mã trường đã tồn tại', 409);
    return this.universityRepo.insert(payload);
  }

  async update(id, payload) {
    const updated = await this.universityRepo.update(id, payload);
    if (!updated) throw this._createError('Không tìm thấy trường đại học', 404);
    return updated;
  }

  _createError(message, statusCode) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
  }
}