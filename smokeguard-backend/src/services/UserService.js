import bcrypt from 'bcryptjs';
import { UserRepository } from '../repositories/UserRepository.js';
import { UniversityRepository } from '../repositories/UniversityRepository.js';
import { BuildingRepository } from '../repositories/BuildingRepository.js';

const SALT_ROUNDS = 10;

export class UserService {
  constructor() {
    this.userRepo = new UserRepository();
    this.universityRepo = new UniversityRepository();
    this.buildingRepo = new BuildingRepository();
  }

  async getAll(requestUser) {
    const scopeUniversityId = requestUser.role === 'admin' ? null : requestUser.universityId;
    return this.userRepo.findAll(scopeUniversityId);
  }

  async getById(id, requestUser) {
    const user = await this.userRepo.findById(id);
    if (!user || !this._canAccess(requestUser, user)) {
      throw this._createError('User not found', 404);
    }
    return user;
  }

  // Admin creates managers or supervisors for any university.
  // A manager can only create supervisors for their own university.
  async create(payload, requestUser) {
    let { universityId, role } = payload;

    if (requestUser.role === 'manager') {
      if (role !== 'supervisor') {
        throw this._createError('Managers can only create supervisor accounts', 403);
      }
      universityId = requestUser.universityId;
    }

    if (!universityId) throw this._createError('universityId is required', 400);
    await this._ensureUniversityExists(universityId);
    await this._ensureUniqueUser(payload.email, payload.username);
    if (role !== 'supervisor' && payload.zones?.length) {
      throw this._createError('Only supervisors have zones', 400);
    }
    await this._ensureZonesBelongTo(payload.zones, universityId);

    return this.userRepo.insert({
      ...payload,
      universityId,
      role,
      passwordHash: await bcrypt.hash(payload.password, SALT_ROUNDS),
    });
  }

  // Used by the create-admin script only; the API never creates admins.
  async createAdmin(payload) {
    await this._ensureUniqueUser(payload.email, payload.username);
    return this.userRepo.insert({
      ...payload,
      universityId: null,
      role: 'admin',
      passwordHash: await bcrypt.hash(payload.password, SALT_ROUNDS),
    });
  }

  async getMe(requestUser) {
    const user = await this.userRepo.findById(requestUser.id);
    if (!user) throw this._createError('User not found', 404);
    return user;
  }

  async update(id, payload, requestUser) {
    const user = await this.getById(id, requestUser);
    if (requestUser.role === 'manager' && user.role !== 'supervisor' && user.id !== requestUser.id) {
      throw this._createError('Managers can only edit supervisor accounts', 403);
    }
    if (user.role !== 'supervisor' && payload.zones?.length) {
      throw this._createError('Only supervisors have zones', 400);
    }
    await this._ensureZonesBelongTo(payload.zones, user.universityId);

    const { password, ...rest } = payload;
    const passwordHash = password ? await bcrypt.hash(password, SALT_ROUNDS) : undefined;
    return this.userRepo.update(id, { ...rest, passwordHash });
  }

  async delete(id, requestUser) {
    if (id === requestUser.id) {
      throw this._createError('You cannot delete your own account', 400);
    }

    const user = await this.getById(id, requestUser);
    if (requestUser.role === 'manager' && user.role !== 'supervisor') {
      throw this._createError('Managers can only delete supervisor accounts', 403);
    }

    await this.userRepo.delete(id);
  }

  _canAccess(requestUser, user) {
    return requestUser.role === 'admin' || requestUser.universityId === user.universityId;
  }

  async _ensureUniversityExists(universityId) {
    const university = await this.universityRepo.findById(universityId);
    if (!university) throw this._createError('Trường đại học không tồn tại', 400);
  }

  async _ensureZonesBelongTo(zones = [], universityId) {
    for (const { buildingId, floor } of zones) {
      const building = await this.buildingRepo.findById(buildingId);
      if (!building || building.universityId !== universityId) {
        throw this._createError(`Building ${buildingId} does not belong to this university`, 400);
      }
      if (floor > building.floors) {
        throw this._createError(`${building.name} only has ${building.floors} floors`, 400);
      }
    }
  }

  async _ensureUniqueUser(email, username) {
    const existing = await this.userRepo.findByEmailOrUsername(email, username);
    if (existing) throw this._createError('Email hoặc username đã được sử dụng', 409);
  }

  _createError(message, statusCode) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
  }
}
