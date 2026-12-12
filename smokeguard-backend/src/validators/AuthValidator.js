import Joi from 'joi';
import { BaseValidator } from './BaseValidator.js';

const loginSchema = Joi.object({
  email: Joi.string().trim().lowercase().email().required(),
  password: Joi.string().required(),
});

const refreshTokenSchema = Joi.object({
  token: Joi.string().required(),
});

export class AuthValidator {
  static validateLogin = BaseValidator.validate(loginSchema);
  static validateRefreshToken = BaseValidator.validate(refreshTokenSchema);
}
