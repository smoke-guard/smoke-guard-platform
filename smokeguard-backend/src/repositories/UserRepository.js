import pool from '../config/db.js';
import { User } from '../models/User.js';

const SELECT_WITH_ZONES = `
  SELECT u.*,
         COALESCE(
           json_agg(json_build_object('buildingId', z.building_id, 'floor', z.floor) ORDER BY z.building_id, z.floor)
             FILTER (WHERE z.user_id IS NOT NULL),
           '[]'
         ) AS zones
  FROM users u
  LEFT JOIN supervisor_zones z ON z.user_id = u.id`;

export class UserRepository {
  async findAll(universityId = null) {
    const where = universityId ? 'WHERE u.university_id = $1' : '';
    const result = await pool.query(
      `${SELECT_WITH_ZONES} ${where} GROUP BY u.id ORDER BY u.id ASC`,
      universityId ? [universityId] : []
    );
    return result.rows.map((row) => new User(row));
  }

  async findById(id) {
    const result = await pool.query(`${SELECT_WITH_ZONES} WHERE u.id = $1 GROUP BY u.id`, [id]);
    return result.rows[0] ? new User(result.rows[0]) : null;
  }

  async findByEmailOrUsername(email, username) {
    const result = await pool.query(
      'SELECT * FROM users WHERE email = $1 OR username = $2',
      [email, username]
    );
    return result.rows[0] ? new User(result.rows[0]) : null;
  }

  // Dùng riêng cho AuthService khi kiểm tra đăng nhập
  async findAuthByEmail(email) {
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    if (!result.rows[0]) return null;

    return {
      user: new User(result.rows[0]),
      passwordHash: result.rows[0].password_hash,
    };
  }

  async insert({
    universityId = null,
    username,
    email,
    fullName,
    passwordHash,
    role = 'supervisor',
    shiftStart = null,
    shiftEnd = null,
    zones = [],
  }) {
    return this._inTransaction(async (client) => {
      const result = await client.query(
        `INSERT INTO users (university_id, username, email, full_name, password_hash, role, shift_start, shift_end)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [universityId, username, email, fullName, passwordHash, role, shiftStart, shiftEnd]
      );
      const { id } = result.rows[0];
      await this._replaceZones(client, id, zones);
      return id;
    }).then((id) => this.findById(id));
  }

  async update(id, { fullName, passwordHash, shiftStart, shiftEnd, zones }) {
    const hasShift = shiftStart !== undefined;
    await this._inTransaction(async (client) => {
      await client.query(
        `UPDATE users
         SET full_name = COALESCE($1, full_name),
             password_hash = COALESCE($2, password_hash),
             shift_start = CASE WHEN $3 THEN $4 ELSE shift_start END,
             shift_end = CASE WHEN $3 THEN $5 ELSE shift_end END
         WHERE id = $6`,
        [fullName ?? null, passwordHash ?? null, hasShift, shiftStart ?? null, shiftEnd ?? null, id]
      );
      if (zones) await this._replaceZones(client, id, zones);
    });
    return this.findById(id);
  }

  async delete(id) {
    const result = await pool.query('DELETE FROM users WHERE id = $1', [id]);
    return result.rowCount > 0;
  }

  async _replaceZones(client, userId, zones) {
    await client.query('DELETE FROM supervisor_zones WHERE user_id = $1', [userId]);
    for (const { buildingId, floor } of zones) {
      await client.query(
        'INSERT INTO supervisor_zones (user_id, building_id, floor) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
        [userId, buildingId, floor]
      );
    }
  }

  async _inTransaction(work) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
