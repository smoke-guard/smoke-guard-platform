import pool from '../config/db.js';

export class RefreshTokenRepository {
  async insert(tokenHash, userId) {
    await pool.query('INSERT INTO refresh_tokens (token_hash, user_id) VALUES ($1, $2)', [tokenHash, userId]);
  }

  async exists(tokenHash) {
    const result = await pool.query('SELECT 1 FROM refresh_tokens WHERE token_hash = $1', [tokenHash]);
    return result.rowCount > 0;
  }

  async delete(tokenHash) {
    await pool.query('DELETE FROM refresh_tokens WHERE token_hash = $1', [tokenHash]);
  }
}
