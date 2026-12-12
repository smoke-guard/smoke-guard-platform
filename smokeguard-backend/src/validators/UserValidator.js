import Joi from 'joi';
import { BaseValidator } from './BaseValidator.js';

// bcrypt ignores everything after 72 bytes, so longer passwords would be silently truncated.
const password = Joi.string().min(6).max(72);
const hour = Joi.number().integer().min(0).max(23);
const zones = Joi.array().items(Joi.object({
  buildingId: Joi.number().integer().positive().required(),
  floor: Joi.number().integer().min(1).max(200).required(),
})).max(100);

const accountFields = {
  username: Joi.string().trim().lowercase().pattern(/^[a-z0-9_]{3,50}$/).required()
    .messages({ 'string.pattern.base': 'username must be 3-50 characters of a-z, 0-9 or _' }),
  email: Joi.string().trim().lowercase().email().max(255).required(),
  fullName: Joi.string().trim().min(2).max(100).required(),
  password: password.required(),
};

const createSchema = Joi.object({
  ...accountFields,
  role: Joi.string().valid('manager', 'supervisor').default('supervisor'),
  universityId: Joi.number().integer().positive(),
  shiftStart: hour.allow(null),
  shiftEnd: hour.allow(null),
  zones,
}).and('shiftStart', 'shiftEnd');

const updateSchema = Joi.object({
  fullName: Joi.string().trim().min(2).max(100),
  password,
  shiftStart: hour.allow(null),
  shiftEnd: hour.allow(null),
  zones,
}).and('shiftStart', 'shiftEnd').min(1);

const createAdminSchema = Joi.object(accountFields);

export class UserValidator {
  static createAdminSchema = createAdminSchema;
  static validateCreate = BaseValidator.validate(createSchema);
  static validateUpdate = BaseValidator.validate(updateSchema);
}
