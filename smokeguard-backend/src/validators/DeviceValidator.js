import Joi from 'joi';
import { BaseValidator } from './BaseValidator.js';

const place = {
  buildingId: Joi.number().integer().positive().allow(null),
  floor: Joi.number().integer().min(1).max(200).allow(null),
};

const createSchema = Joi.object({
  universityId: Joi.number().integer().positive().required(),
  gatewayId: Joi.number().integer().positive().allow(null).default(null),
  ...place,
  deviceCode: Joi.string().trim().min(2).max(50).required(),
  name: Joi.string().trim().min(2).max(100).required(),
  location: Joi.string().trim().max(255).allow('').default(''),
  status: Joi.string().valid('active', 'inactive', 'maintenance').default('active'),
});

// gatewayId is fixed at creation because it decides which API key the node uses.
const updateSchema = Joi.object({
  ...place,
  name: Joi.string().trim().min(2).max(100).optional(),
  location: Joi.string().trim().max(255).allow('').optional(),
  status: Joi.string().valid('active', 'inactive', 'maintenance').optional(),
}).min(1);

export class DeviceValidator {
  static validateCreate = BaseValidator.validate(createSchema);
  static validateUpdate = BaseValidator.validate(updateSchema);
}
