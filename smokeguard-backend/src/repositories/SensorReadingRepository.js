import pool from '../config/db.js';
import { SensorReading } from '../models/SensorReading.js';

export class SensorReadingRepository {
  async insert({
    deviceId,
    temp,
    humidity,
    pressure,
    gasRes,
    pm1,
    pm25,
    pm10,
    prediction,
    confidence,
  }) {
    const result = await pool.query(
      `INSERT INTO sensor_readings (device_id, temp, humidity, pressure, gas_res, pm1, pm2_5, pm10, prediction, confidence)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [deviceId, temp, humidity, pressure, gasRes, pm1, pm25, pm10, prediction, confidence]
    );
    return new SensorReading(result.rows[0]);
  }

  async findLatestByDevice(deviceId, limit = 50) {
    const result = await pool.query(
      `SELECT * FROM sensor_readings WHERE device_id = $1 ORDER BY created_at DESC LIMIT $2`,
      [deviceId, limit]
    );
    return result.rows.map((row) => new SensorReading(row));
  }
}