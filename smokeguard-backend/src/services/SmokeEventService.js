import pool from '../config/db.js';
import { SmokeEvent } from '../models/SmokeLog.js';

export class SmokeEventService {
  async getAll(limit = 50) {
    const result = await pool.query(
      `SELECT e.*, d.serial_number, d.location, d.building
       FROM smoke_events e
       JOIN devices d ON e.device_id = d.id
       ORDER BY e.created_at DESC
       LIMIT $1`,
      [limit]
    );

    return result.rows.map((row) => ({
      ...new SmokeEvent(row),
      serialNumber: row.serial_number,
      location: row.location,
      building: row.building,
    }));
  }

  async create({
    deviceId,
    pm25,
    voc,
    temperature,
    humidity,
    classification,
    isAlert,
  }) {
    const result = await pool.query(
      `INSERT INTO smoke_events (device_id, pm25, voc, temperature, humidity, classification, is_alert)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [deviceId, pm25, voc, temperature, humidity, classification, isAlert]
    );
    return new SmokeEvent(result.rows[0]);
  }

  async getStatsByAreaAndHour() {
    const result = await pool.query(
      `SELECT d.building,
              EXTRACT(HOUR FROM e.created_at) AS hour_of_day,
              COUNT(*) AS total_alerts
       FROM smoke_events e
       JOIN devices d ON e.device_id = d.id
       WHERE e.is_alert = TRUE
       GROUP BY d.building, hour_of_day
       ORDER BY total_alerts DESC`
    );
    return result.rows;
  }
}