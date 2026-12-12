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

  async insert({ name, code }) {
    const result = await pool.query(
      `INSERT INTO universities (name, code) VALUES ($1, $2) RETURNING *`,
      [name, code]
    );
    return new University(result.rows[0]);
  }

  async update(id, { name, code }) {
    const result = await pool.query(
      `UPDATE universities
       SET name = COALESCE($1, name), code = COALESCE($2, code), updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [name ?? null, code ?? null, id]
    );
    return result.rows[0] ? new University(result.rows[0]) : null;
  }
}