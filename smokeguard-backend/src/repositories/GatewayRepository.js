import pool from '../config/db.js';
import { Gateway } from '../models/Gateway.js';
import { gatewayConnectionOf } from '../utils/connection.js';

export class GatewayRepository {
  async findAll(universityId = null) {
    const result = await pool.query(
      `SELECT g.*, b.name AS building_name,
              (SELECT COUNT(*)::int FROM devices d WHERE d.gateway_id = g.id) AS device_count
       FROM gateways g
       LEFT JOIN buildings b ON b.id = g.building_id
       WHERE $1::int IS NULL OR g.university_id = $1
       ORDER BY g.id ASC`,
      [universityId]
    );
    return result.rows.map((row) => {
      const gateway = new Gateway(row);
      return {
        ...gateway,
        buildingName: row.building_name,
        deviceCount: row.device_count,
        connection: gatewayConnectionOf(gateway),
      };
    });
  }

  async findById(id) {
    const result = await pool.query('SELECT * FROM gateways WHERE id = $1', [id]);
    return result.rows[0] ? new Gateway(result.rows[0]) : null;
  }

  // Dùng cho middleware xác thực gói tin từ Gateway
  async findByApiKeyHash(apiKeyHash) {
    const result = await pool.query(
      `SELECT * FROM gateways WHERE api_key_hash = $1 AND api_key_hash IS NOT NULL`,
      [apiKeyHash]
    );
    return result.rows[0] ? new Gateway(result.rows[0]) : null;
  }

  async insert({
    universityId,
    buildingId = null,
    floor = null,
    gatewayCode,
    name,
    location = '',
    status = 'active',
    apiKeyHash = null,
  }) {
    const result = await pool.query(
      `INSERT INTO gateways (university_id, building_id, floor, gateway_code, name, location, status, api_key_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [universityId, buildingId, floor, gatewayCode, name, location, status, apiKeyHash]
    );
    return new Gateway(result.rows[0]);
  }

  async update(id, { buildingId, floor, name, location, status }) {
    const result = await pool.query(
      `UPDATE gateways
       SET building_id = COALESCE($1, building_id),
           floor = COALESCE($2, floor),
           name = COALESCE($3, name),
           location = COALESCE($4, location),
           status = COALESCE($5, status)
       WHERE id = $6
       RETURNING *`,
      [buildingId ?? null, floor ?? null, name ?? null, location ?? null, status ?? null, id]
    );
    return result.rows[0] ? new Gateway(result.rows[0]) : null;
  }

  async setApiKeyHash(id, apiKeyHash) {
    await pool.query('UPDATE gateways SET api_key_hash = $1 WHERE id = $2', [apiKeyHash, id]);
  }

  async touchLastSeen(id) {
    await pool.query('UPDATE gateways SET last_seen_at = NOW() WHERE id = $1', [id]);
  }

  async delete(id) {
    const result = await pool.query('DELETE FROM gateways WHERE id = $1', [id]);
    return result.rowCount > 0;
  }
}
