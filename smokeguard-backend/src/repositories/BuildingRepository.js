import pool from '../config/db.js';
import { Building } from '../models/Building.js';

export class BuildingRepository {
  async findAll(universityId = null) {
    const query = universityId
      ? 'SELECT * FROM buildings WHERE university_id = $1 ORDER BY name ASC'
      : 'SELECT * FROM buildings ORDER BY university_id ASC, name ASC';
    const result = await pool.query(query, universityId ? [universityId] : []);
    return result.rows.map((row) => new Building(row));
  }

  async findById(id) {
    const result = await pool.query('SELECT * FROM buildings WHERE id = $1', [id]);
    return result.rows[0] ? new Building(result.rows[0]) : null;
  }

  async insert({ universityId, name, floors }) {
    const result = await pool.query(
      'INSERT INTO buildings (university_id, name, floors) VALUES ($1, $2, $3) RETURNING *',
      [universityId, name, floors]
    );
    return new Building(result.rows[0]);
  }

  async update(id, { name, floors }) {
    const result = await pool.query(
      `UPDATE buildings SET name = COALESCE($1, name), floors = COALESCE($2, floors)
       WHERE id = $3
       RETURNING *`,
      [name ?? null, floors ?? null, id]
    );
    return result.rows[0] ? new Building(result.rows[0]) : null;
  }

  async highestUsedFloor(id) {
    const result = await pool.query(
      `SELECT MAX(floor) AS floor FROM (
         SELECT floor FROM devices WHERE building_id = $1
         UNION ALL SELECT floor FROM gateways WHERE building_id = $1
         UNION ALL SELECT floor FROM supervisor_zones WHERE building_id = $1
       ) used`,
      [id]
    );
    return result.rows[0].floor ?? 0;
  }

  async delete(id) {
    const result = await pool.query('DELETE FROM buildings WHERE id = $1', [id]);
    return result.rowCount > 0;
  }
}
