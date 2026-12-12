import { UniversityRepository } from '../repositories/UniversityRepository.js';

export class UniversityService {
  constructor() {
    this.universityRepo = new UniversityRepository();
  }

  // Staff of one customer must not see the list of other customers.
  async getAll(requestUser) {
    if (requestUser.role === 'admin') return this.universityRepo.findAll();
    const own = await this.universityRepo.findById(requestUser.universityId);
    return own ? [own] : [];
  }

  async getById(id, requestUser) {
    const university = await this.universityRepo.findById(id);
    const allowed = requestUser.role === 'admin' || requestUser.universityId === id;
    if (!university || !allowed) throw this._createError('Không tìm thấy trường đại học', 404);
    return university;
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

  async delete(id) {
    const deleted = await this.universityRepo.delete(id);
    if (!deleted) throw this._createError('Không tìm thấy trường đại học', 404);
  }

  _createError(message, statusCode) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
  }
}
