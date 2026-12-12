import Joi from 'joi';
import { BaseValidator } from './BaseValidator.js';

const createSchema = Joi.object({
  universityId: Joi.number().integer().positive().required(),
  gatewayId: Joi.number().integer().positive().allow(null).default(null),
  deviceCode: Joi.string().trim().min(2).max(50).required(),
  name: Joi.string().trim().min(2).max(100).required(),
  location: Joi.string().trim().max(255).default(''),
  status: Joi.string().valid('active', 'inactive', 'maintenance').default('active'),
});

const updateSchema = Joi.object({
  gatewayId: Joi.number().integer().positive().allow(null).optional(),
  name: Joi.string().trim().min(2).max(100).optional(),
  location: Joi.string().trim().max(255).optional(),
  status: Joi.string().valid('active', 'inactive', 'maintenance').optional(),
}).min(1);

export class DeviceValidator {
  static validateCreate = BaseValidator.validate(createSchema);
  static validateUpdate = BaseValidator.validate(updateSchema);
}