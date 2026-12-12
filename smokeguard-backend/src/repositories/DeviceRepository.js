import pool from '../config/db.js';
import { Device } from '../models/Device.js';
import { connectionOf } from '../utils/connection.js';

const toView = (row) => {
  const device = new Device(row);
  return {
    ...device,
    buildingName: row.building_name,
    gatewayName: row.gateway_name,
    connection: connectionOf(device, row.gateway_last_seen_at),
    latestReading: row.last_reading_at
      ? {
          pm25: row.last_pm25,
          temp: row.last_temp,
          humidity: row.last_humidity,
          prediction: row.last_prediction,
          confidence: row.last_confidence,
          createdAt: row.last_reading_at,
        }
      : null,
    activeSmokeLog: row.active_log_id
      ? { id: row.active_log_id, status: row.active_log_status, createdAt: row.active_log_created_at }
      : null,
  };
};

export class DeviceRepository {
  async findAll(universityId = null) {
    const query = universityId
      ? 'SELECT * FROM devices WHERE university_id = $1 ORDER BY id ASC'
      : 'SELECT * FROM devices ORDER BY id ASC';
    const params = universityId ? [universityId] : [];
    const result = await pool.query(query, params);
    return result.rows.map((row) => new Device(row));
  }

  // One row per device with its place, connection, last reading and any smoke log still waiting for staff.
  async findAllWithState(universityId = null) {
    const result = await pool.query(
      `SELECT d.*, b.name AS building_name, g.name AS gateway_name, g.last_seen_at AS gateway_last_seen_at,
              lr.pm2_5 AS last_pm25, lr.temp AS last_temp, lr.humidity AS last_humidity,
              lr.prediction AS last_prediction, lr.confidence AS last_confidence, lr.created_at AS last_reading_at,
              al.id AS active_log_id, al.status AS active_log_status, al.created_at AS active_log_created_at
       FROM devices d
       LEFT JOIN buildings b ON b.id = d.building_id
       LEFT JOIN gateways g ON g.id = d.gateway_id
       LEFT JOIN LATERAL (
         SELECT * FROM sensor_readings WHERE device_id = d.id ORDER BY created_at DESC LIMIT 1
       ) lr ON TRUE
       LEFT JOIN LATERAL (
         SELECT id, status, created_at FROM smoke_logs
         WHERE device_id = d.id AND status IN ('detected', 'acknowledged')
         ORDER BY created_at DESC LIMIT 1
       ) al ON TRUE
       WHERE $1::int IS NULL OR d.university_id = $1
       ORDER BY b.name NULLS LAST, d.floor NULLS LAST, d.name`,
      [universityId]
    );
    return result.rows.map(toView);
  }

  async findConnections() {
    const result = await pool.query(
      `SELECT d.*, g.last_seen_at AS gateway_last_seen_at
       FROM devices d LEFT JOIN gateways g ON g.id = d.gateway_id`
    );
    return result.rows.map((row) => {
      const device = new Device(row);
      return { device, connection: connectionOf(device, row.gateway_last_seen_at) };
    });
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
    buildingId = null,
    floor = null,
    deviceCode,
    name,
    location = '',
    status = 'active',
    apiKeyHash = null,
  }) {
    const result = await pool.query(
      `INSERT INTO devices (university_id, gateway_id, building_id, floor, device_code, name, location, status, api_key_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [universityId, gatewayId, buildingId, floor, deviceCode, name, location, status, apiKeyHash]
    );
    return new Device(result.rows[0]);
  }

  async update(id, { buildingId, floor, name, location, status }) {
    const result = await pool.query(
      `UPDATE devices
       SET building_id = COALESCE($1, building_id),
           floor = COALESCE($2, floor),
           name = COALESCE($3, name),
           location = COALESCE($4, location),
           status = COALESCE($5, status)
       WHERE id = $6
       RETURNING *`,
      [buildingId ?? null, floor ?? null, name ?? null, location ?? null, status ?? null, id]
    );
    return result.rows[0] ? new Device(result.rows[0]) : null;
  }

  async setApiKeyHash(id, apiKeyHash) {
    await pool.query('UPDATE devices SET api_key_hash = $1 WHERE id = $2', [apiKeyHash, id]);
  }

  async touchLastSeen(id, { firmwareVersion = null, rssi = null } = {}) {
    await pool.query(
      `UPDATE devices
       SET last_seen_at = NOW(),
           firmware_version = COALESCE($2, firmware_version),
           rssi = COALESCE($3, rssi)
       WHERE id = $1`,
      [id, firmwareVersion, rssi]
    );
  }

  async delete(id) {
    const result = await pool.query('DELETE FROM devices WHERE id = $1 RETURNING *', [id]);
    return result.rows[0] ? new Device(result.rows[0]) : null;
  }
}
