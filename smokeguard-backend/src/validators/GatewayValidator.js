import Joi from 'joi';
import { BaseValidator } from './BaseValidator.js';

const createSchema = Joi.object({
  universityId: Joi.number().integer().positive().required(),
  gatewayCode: Joi.string().trim().min(2).max(50).required(),
  name: Joi.string().trim().min(2).max(100).required(),
  location: Joi.string().trim().max(255).default(''),
  status: Joi.string().valid('active', 'inactive', 'maintenance').default('active'),
});

export class GatewayValidator {
  static validateCreate = BaseValidator.validate(createSchema);
}