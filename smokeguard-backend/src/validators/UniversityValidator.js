import Joi from 'joi';
import { BaseValidator } from './BaseValidator.js';

const createSchema = Joi.object({
  name: Joi.string().trim().min(2).max(150).required(),
  code: Joi.string().trim().uppercase().min(2).max(20).required(),
});

const updateSchema = Joi.object({
  name: Joi.string().trim().min(2).max(150).optional(),
  code: Joi.string().trim().uppercase().min(2).max(20).optional(),
}).min(1);

export class UniversityValidator {
  static validateCreate = BaseValidator.validate(createSchema);
  static validateUpdate = BaseValidator.validate(updateSchema);
}