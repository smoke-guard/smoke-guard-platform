import pool from '../config/db.js';
import { University } from '../models/University.js';

export class UniversityRepository {
  async findAll() {
    const result = await pool.query('SELECT * FROM universities ORDER BY id ASC');
    return result.rows.map((row) => new University(row));
  }

  async findById(id) {
    const result = await pool.query('SELECT * FROM universities WHERE id = $1', [id]);
    return result.rows[0] ? new University(result.rows[0]) : null;
  }

  async findByCode(code) {
    const result = await pool.query('SELECT * FROM universities WHERE code = $1', [code]);
    return result.rows[0] ? new University(result.rows[0]) : null;
  }

  async insert({ name, code, type = 'school', address = '' }) {
    const result = await pool.query(
      `INSERT INTO universities (name, code, type, address) VALUES ($1, $2, $3, $4) RETURNING *`,
      [name, code, type, address]
    );
    return new University(result.rows[0]);
  }

  async update(id, { name, code, type, address }) {
    const result = await pool.query(
      `UPDATE universities
       SET name = COALESCE($1, name), code = COALESCE($2, code),
           type = COALESCE($3, type), address = COALESCE($4, address), updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [name ?? null, code ?? null, type ?? null, address ?? null, id]
    );
    return result.rows[0] ? new University(result.rows[0]) : null;
  }

  async delete(id) {
    const result = await pool.query('DELETE FROM universities WHERE id = $1', [id]);
    return result.rowCount > 0;
  }
}
