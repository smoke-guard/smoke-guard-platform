import pool from '../config/db.js';
import { Gateway } from '../models/Gateway.js';

export class GatewayRepository {
  async findAll(universityId = null) {
    const query = universityId
      ? 'SELECT * FROM gateways WHERE university_id = $1 ORDER BY id ASC'
      : 'SELECT * FROM gateways ORDER BY id ASC';
    const params = universityId ? [universityId] : [];
    const result = await pool.query(query, params);
    return result.rows.map((row) => new Gateway(row));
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

  async insert({ universityId, gatewayCode, name, location = '', status = 'active', apiKeyHash = null }) {
    const result = await pool.query(
      `INSERT INTO gateways (university_id, gateway_code, name, location, status, api_key_hash)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [universityId, gatewayCode, name, location, status, apiKeyHash]
    );
    return new Gateway(result.rows[0]);
  }

  async touchLastSeen(id) {
    await pool.query('UPDATE gateways SET last_seen_at = NOW() WHERE id = $1', [id]);
  }
}