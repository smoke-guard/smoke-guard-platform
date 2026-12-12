import Joi from 'joi';
import { BaseValidator } from './BaseValidator.js';

const createSchema = Joi.object({
  universityId: Joi.number().integer().positive().required(),
  name: Joi.string().trim().min(1).max(100).required(),
  floors: Joi.number().integer().min(1).max(200).required(),
});

const updateSchema = Joi.object({
  name: Joi.string().trim().min(1).max(100).optional(),
  floors: Joi.number().integer().min(1).max(200).optional(),
}).min(1);

export class BuildingValidator {
  static validateCreate = BaseValidator.validate(createSchema);
  static validateUpdate = BaseValidator.validate(updateSchema);
}
