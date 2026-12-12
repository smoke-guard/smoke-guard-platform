import pool from '../config/db.js';
import { Device } from '../models/Device.js';

export class DeviceRepository {
  async findAll(universityId = null) {
    const query = universityId
      ? 'SELECT * FROM devices WHERE university_id = $1 ORDER BY id ASC'
      : 'SELECT * FROM devices ORDER BY id ASC';
    const params = universityId ? [universityId] : [];
    const result = await pool.query(query, params);
    return result.rows.map((row) => new Device(row));
  }

  async findById(id) {
    const result = await pool.query('SELECT * FROM devices WHERE id = $1', [id]);
    return result.rows[0] ? new Device(result.rows[0]) : null;
  }

  async findByCode(deviceCode) {
    const result = await pool.query('SELECT * FROM devices WHERE device_code = $1', [deviceCode]);
    return result.rows[0] ? new Device(result.rows[0]) : null;
  }

  // Dùng cho middleware xác thực node đơn lẻ (chạy Wi-Fi trực tiếp)
  async findByApiKeyHash(apiKeyHash) {
    const result = await pool.query(
      `SELECT * FROM devices WHERE api_key_hash = $1 AND api_key_hash IS NOT NULL`,
      [apiKeyHash]
    );
    return result.rows[0] ? new Device(result.rows[0]) : null;
  }

  async insert({
    universityId,
    gatewayId = null,
    deviceCode,
    name,
    location = '',
    status = 'active',
    apiKeyHash = null,
  }) {
    const result = await pool.query(
      `INSERT INTO devices (university_id, gateway_id, device_code, name, location, status, api_key_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [universityId, gatewayId, deviceCode, name, location, status, apiKeyHash]
    );
    return new Device(result.rows[0]);
  }

  async update(id, { gatewayId, name, location, status }) {
    const result = await pool.query(
      `UPDATE devices
       SET gateway_id = COALESCE($1, gateway_id),
           name = COALESCE($2, name),
           location = COALESCE($3, location),
           status = COALESCE($4, status)
       WHERE id = $5
       RETURNING *`,
      [gatewayId ?? null, name ?? null, location ?? null, status ?? null, id]
    );
    return result.rows[0] ? new Device(result.rows[0]) : null;
  }

  async touchLastSeen(id) {
    await pool.query('UPDATE devices SET last_seen_at = NOW() WHERE id = $1', [id]);
  }

  async delete(id) {
    const result = await pool.query('DELETE FROM devices WHERE id = $1 RETURNING *', [id]);
    return result.rows[0] ? new Device(result.rows[0]) : null;
  }
}