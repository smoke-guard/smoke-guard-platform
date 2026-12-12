import Joi from 'joi';
import { BaseValidator } from './BaseValidator.js';

const createReadingSchema = Joi.object({
  deviceId: Joi.number().integer().positive().required(),
  temp: Joi.number().required(),
  humidity: Joi.number().min(0).max(100).required(),
  pressure: Joi.number().min(0).required(),
  gasRes: Joi.number().min(0).required(),
  pm1: Joi.number().min(0).required(),
  pm25: Joi.number().min(0).required(),
  pm10: Joi.number().min(0).required(),
  prediction: Joi.string().valid('normal', 'smoke', 'vape', 'spray').required(),
  confidence: Joi.number().min(0).max(1).required(),
  // Optional health data for the device page.
  firmwareVersion: Joi.string().trim().max(20),
  rssi: Joi.number().integer().min(-120).max(0),
});

export class SensorReadingValidator {
  static validateCreate = BaseValidator.validate(createReadingSchema);
}