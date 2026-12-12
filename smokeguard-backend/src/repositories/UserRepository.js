import pool from '../config/db.js';
import { User } from '../models/User.js';

export class UserRepository {
  async findById(id) {
    const result = await pool.query('SELECT * FROM users WHERE id = $1', [id]);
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

  async insert({ universityId = null, username, email, fullName, passwordHash, role = 'supervisor' }) {
    const result = await pool.query(
      `INSERT INTO users (university_id, username, email, full_name, password_hash, role)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [universityId, username, email, fullName, passwordHash, role]
    );
    return new User(result.rows[0]);
  }
}