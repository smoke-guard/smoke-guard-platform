import pool from '../config/db.js';
import { SmokeLog } from '../models/SmokeLog.js';

export class SmokeLogRepository {
  async insert(readingId, status = 'detected') {
    const result = await pool.query(
      `INSERT INTO smoke_logs (reading_id, status)
       VALUES ($1, $2)
       RETURNING *`,
      [readingId, status]
    );
    return new SmokeLog(result.rows[0]);
  }

  async findRecent(universityId = null, limit = 50) {
    const params = universityId ? [universityId, limit] : [limit];
    const whereClause = universityId ? 'WHERE d.university_id = $1' : '';
    const limitParam = universityId ? '$2' : '$1';

    const result = await pool.query(
      `SELECT sl.*, sr.device_id, sr.pm2_5, sr.gas_res, sr.humidity, sr.prediction, sr.confidence,
              d.device_code, d.name AS device_name, d.location, d.university_id
       FROM smoke_logs sl
       JOIN sensor_readings sr ON sl.reading_id = sr.id
       JOIN devices d ON sr.device_id = d.id
       ${whereClause}
       ORDER BY sl.created_at DESC
       LIMIT ${limitParam}`,
      params
    );
    return result.rows;
  }

  async findById(id) {
    const result = await pool.query('SELECT * FROM smoke_logs WHERE id = $1', [id]);
    return result.rows[0] ? new SmokeLog(result.rows[0]) : null;
  }

  async updateStatus(id, { status, handledBy }) {
    const result = await pool.query(
      `UPDATE smoke_logs
       SET status = $1,
           handled_by = $2,
           handled_at = NOW(),
           ended_at = COALESCE(ended_at, NOW())
       WHERE id = $3
       RETURNING *`,
      [status, handledBy, id]
    );
    return result.rows[0] ? new SmokeLog(result.rows[0]) : null;
  }
}