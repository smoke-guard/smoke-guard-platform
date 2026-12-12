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

  // Peak values per time bucket, so a short burst of smoke is not averaged away.
  async findSeries(deviceId, spanSeconds, bucketSeconds) {
    const result = await pool.query(
      `SELECT date_bin(make_interval(secs => $3), created_at, TIMESTAMPTZ '2000-01-01') AS bucket,
              MAX(pm2_5) AS pm25, MAX(pm10) AS pm10, AVG(temp) AS temp, AVG(humidity) AS humidity,
              BOOL_OR(prediction = 'smoke') AS smoke
       FROM sensor_readings
       WHERE device_id = $1 AND created_at > NOW() - make_interval(secs => $2)
       GROUP BY 1
       ORDER BY 1`,
      [deviceId, spanSeconds, bucketSeconds]
    );
    return result.rows.map((row) => ({
      time: row.bucket,
      pm25: row.pm25,
      pm10: row.pm10,
      temp: row.temp === null ? null : Number(Number(row.temp).toFixed(1)),
      humidity: row.humidity === null ? null : Math.round(Number(row.humidity)),
      smoke: row.smoke,
    }));
  }

  // Keeps readings that a smoke log points to, so old alerts still show their evidence.
  async deleteOlderThan(days) {
    const result = await pool.query(
      `DELETE FROM sensor_readings sr
       WHERE sr.created_at < NOW() - make_interval(days => $1)
         AND NOT EXISTS (SELECT 1 FROM smoke_logs sl WHERE sl.reading_id = sr.id)`,
      [days]
    );
    return result.rowCount;
  }
}
