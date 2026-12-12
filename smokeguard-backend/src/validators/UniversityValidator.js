import Joi from 'joi';
import { BaseValidator } from './BaseValidator.js';

const TYPES = ['school', 'restaurant', 'hospital', 'office', 'other'];

const createSchema = Joi.object({
  name: Joi.string().trim().min(2).max(150).required(),
  code: Joi.string().trim().uppercase().min(2).max(20).required(),
  type: Joi.string().valid(...TYPES).default('school'),
  address: Joi.string().trim().max(255).allow('').default(''),
});

const updateSchema = Joi.object({
  name: Joi.string().trim().min(2).max(150).optional(),
  code: Joi.string().trim().uppercase().min(2).max(20).optional(),
  type: Joi.string().valid(...TYPES).optional(),
  address: Joi.string().trim().max(255).allow('').optional(),
}).min(1);

export class UniversityValidator {
  static validateCreate = BaseValidator.validate(createSchema);
  static validateUpdate = BaseValidator.validate(updateSchema);
}
