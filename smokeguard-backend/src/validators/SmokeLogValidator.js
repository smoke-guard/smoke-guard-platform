import Joi from 'joi';
import { BaseValidator } from './BaseValidator.js';

const updateStatusSchema = Joi.object({
  status: Joi.string().valid('acknowledged', 'handled', 'false_alarm').required(),
});

export class SmokeLogValidator {
  static validateUpdateStatus = BaseValidator.validate(updateStatusSchema);
}
