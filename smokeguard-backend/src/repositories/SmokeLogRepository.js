import pool from '../config/db.js';
import { SmokeLog } from '../models/SmokeLog.js';

const toLog = (result) => (result.rows[0] ? new SmokeLog(result.rows[0]) : null);

const person = (id, name) => (id ? { id, fullName: name } : null);

const toView = (row) => ({
  id: row.id,
  status: row.status,
  createdAt: row.created_at,
  endedAt: row.ended_at,
  escalatedAt: row.escalated_at,
  acknowledgedAt: row.acknowledged_at,
  acknowledgedBy: person(row.acknowledged_by, row.acknowledged_by_name),
  handledAt: row.handled_at,
  handledBy: person(row.handled_by, row.handled_by_name),
  confidence: row.confidence,
  peakPm25: row.peak_pm25,
  universityId: row.university_id,
  universityName: row.university_name,
  device: {
    id: row.device_id,
    deviceCode: row.device_code,
    name: row.device_name,
    location: row.location,
    buildingId: row.building_id,
    buildingName: row.building_name,
    floor: row.floor,
  },
});

export class SmokeLogRepository {
  // Returns null when the device already has an open episode.
  async insertIfNoneOpen(deviceId, readingId) {
    const result = await pool.query(
      `INSERT INTO smoke_logs (device_id, reading_id)
       VALUES ($1, $2)
       ON CONFLICT (device_id) WHERE ended_at IS NULL DO NOTHING
       RETURNING *`,
      [deviceId, readingId]
    );
    return toLog(result);
  }

  async hasOpen(deviceId) {
    const result = await pool.query('SELECT 1 FROM smoke_logs WHERE device_id = $1 AND ended_at IS NULL', [deviceId]);
    return result.rowCount > 0;
  }

  async reopenRecent(deviceId, withinSeconds) {
    const result = await pool.query(
      `UPDATE smoke_logs SET ended_at = NULL
       WHERE id = (
         SELECT id FROM smoke_logs
         WHERE device_id = $1
           AND status IN ('detected', 'acknowledged')
           AND ended_at > NOW() - make_interval(secs => $2)
         ORDER BY ended_at DESC
         LIMIT 1
       )
       RETURNING *`,
      [deviceId, withinSeconds]
    );
    return toLog(result);
  }

  async closeOpen(deviceId) {
    const result = await pool.query(
      'UPDATE smoke_logs SET ended_at = NOW() WHERE device_id = $1 AND ended_at IS NULL RETURNING *',
      [deviceId]
    );
    return toLog(result);
  }

  // Smoke logs as the dashboard shows them. zoneUserId limits the list to that supervisor's floors.
  async findViews({ id = null, universityId = null, days = null, activeOnly = false, zoneUserId = null, limit = 50 } = {}) {
    const result = await pool.query(
      `SELECT sl.*, sr.confidence,
              d.device_code, d.name AS device_name, d.location, d.university_id, d.building_id, d.floor,
              b.name AS building_name, u.name AS university_name,
              ua.full_name AS acknowledged_by_name, uh.full_name AS handled_by_name,
              (SELECT MAX(r.pm2_5) FROM sensor_readings r
                WHERE r.device_id = sl.device_id
                  AND r.created_at BETWEEN sr.created_at AND COALESCE(sl.ended_at, NOW())) AS peak_pm25
       FROM smoke_logs sl
       JOIN sensor_readings sr ON sl.reading_id = sr.id
       JOIN devices d ON sl.device_id = d.id
       JOIN universities u ON d.university_id = u.id
       LEFT JOIN buildings b ON d.building_id = b.id
       LEFT JOIN users ua ON sl.acknowledged_by = ua.id
       LEFT JOIN users uh ON sl.handled_by = uh.id
       WHERE ($1::int IS NULL OR sl.id = $1)
         AND ($2::int IS NULL OR d.university_id = $2)
         AND ($3::int IS NULL OR sl.created_at > NOW() - make_interval(days => $3))
         AND (NOT $4 OR sl.status IN ('detected', 'acknowledged'))
         AND ($5::int IS NULL
              OR NOT EXISTS (SELECT 1 FROM supervisor_zones z WHERE z.user_id = $5)
              OR EXISTS (SELECT 1 FROM supervisor_zones z
                         WHERE z.user_id = $5 AND z.building_id = d.building_id AND z.floor = d.floor))
       ORDER BY sl.created_at DESC
       LIMIT $6`,
      [id, universityId, days, activeOnly, zoneUserId, limit]
    );
    return result.rows.map(toView);
  }

  async findViewById(id) {
    const [view] = await this.findViews({ id, limit: 1 });
    return view ?? null;
  }

  // Marks logs nobody acknowledged in time. Each log is escalated once.
  async escalateOverdue(minutes) {
    const result = await pool.query(
      `UPDATE smoke_logs SET escalated_at = NOW()
       WHERE status = 'detected' AND escalated_at IS NULL
         AND created_at < NOW() - make_interval(secs => $1::float8 * 60)
       RETURNING id`,
      [minutes]
    );
    return result.rows.map((row) => row.id);
  }

  async stats({ universityId = null, days, timeZone }) {
    const params = [universityId, days];
    const scope = '($1::int IS NULL OR d.university_id = $1)';
    const period = 'sl.created_at > NOW() - make_interval(days => $2)';

    const totals = await pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE ${period})::int AS total,
         COUNT(*) FILTER (WHERE NOT (${period}) AND sl.created_at > NOW() - make_interval(days => $2 * 2))::int AS previous_total,
         COUNT(*) FILTER (WHERE ${period} AND sl.status = 'handled')::int AS handled,
         COUNT(*) FILTER (WHERE ${period} AND sl.status = 'false_alarm')::int AS false_alarms,
         COUNT(*) FILTER (WHERE ${period} AND sl.escalated_at IS NOT NULL)::int AS escalated,
         AVG(EXTRACT(EPOCH FROM COALESCE(sl.acknowledged_at, sl.handled_at) - sl.created_at))
           FILTER (WHERE ${period}) AS avg_response_seconds
       FROM smoke_logs sl JOIN devices d ON sl.device_id = d.id
       WHERE ${scope}`,
      params
    );

    const places = await pool.query(
      `SELECT d.id AS device_id, d.name, d.location, d.floor, b.name AS building_name, COUNT(*)::int AS count
       FROM smoke_logs sl JOIN devices d ON sl.device_id = d.id
       LEFT JOIN buildings b ON d.building_id = b.id
       WHERE ${scope} AND ${period} AND sl.status <> 'false_alarm'
       GROUP BY d.id, b.name
       ORDER BY count DESC, d.name
       LIMIT 5`,
      params
    );

    const hours = await pool.query(
      `SELECT EXTRACT(HOUR FROM sl.created_at AT TIME ZONE $3)::int AS hour, COUNT(*)::int AS count
       FROM smoke_logs sl JOIN devices d ON sl.device_id = d.id
       WHERE ${scope} AND ${period} AND sl.status <> 'false_alarm'
       GROUP BY 1`,
      [...params, timeZone]
    );

    const row = totals.rows[0];
    const byHour = Array(24).fill(0);
    for (const { hour, count } of hours.rows) byHour[hour] = count;

    return {
      days,
      total: row.total,
      previousTotal: row.previous_total,
      handled: row.handled,
      falseAlarms: row.false_alarms,
      escalated: row.escalated,
      avgResponseSeconds: row.avg_response_seconds === null ? null : Math.round(Number(row.avg_response_seconds)),
      topPlaces: places.rows.map((place) => ({
        deviceId: place.device_id,
        name: place.name,
        location: place.location,
        buildingName: place.building_name,
        floor: place.floor,
        count: place.count,
      })),
      byHour,
    };
  }

  async findUniversityId(id) {
    const result = await pool.query(
      'SELECT d.university_id FROM smoke_logs sl JOIN devices d ON sl.device_id = d.id WHERE sl.id = $1',
      [id]
    );
    return result.rows[0]?.university_id ?? null;
  }

  // The status condition in each WHERE keeps two people from overwriting each other.
  async acknowledge(id, userId) {
    const result = await pool.query(
      `UPDATE smoke_logs SET status = 'acknowledged', acknowledged_by = $2, acknowledged_at = NOW()
       WHERE id = $1 AND status = 'detected'
       RETURNING *`,
      [id, userId]
    );
    return toLog(result);
  }

  async close(id, status, userId) {
    const result = await pool.query(
      `UPDATE smoke_logs SET status = $2, handled_by = $3, handled_at = NOW()
       WHERE id = $1 AND status IN ('detected', 'acknowledged')
       RETURNING *`,
      [id, status, userId]
    );
    return toLog(result);
  }
}
