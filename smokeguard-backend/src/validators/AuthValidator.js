import Joi from 'joi';
import { BaseValidator } from './BaseValidator.js';

const registerSchema = Joi.object({
  username: Joi.string().trim().alphanum().min(3).max(50).required(),
  email: Joi.string().trim().email().max(255).required(),
  fullName: Joi.string().trim().min(2).max(100).required(),
  password: Joi.string().min(6).max(128).required(),
  role: Joi.string().valid('admin', 'manager', 'supervisor').default('supervisor'),
  universityId: Joi.when('role', {
    is: 'admin',
    then: Joi.valid(null).default(null),
    otherwise: Joi.number().integer().positive().required(),
  }),
});

const loginSchema = Joi.object({
  email: Joi.string().trim().email().required(),
  password: Joi.string().required(),
});

const refreshTokenSchema = Joi.object({
  token: Joi.string().required(),
});

export class AuthValidator {
  static validateRegister = BaseValidator.validate(registerSchema);
  static validateLogin = BaseValidator.validate(loginSchema);
  static validateRefreshToken = BaseValidator.validate(refreshTokenSchema);
}