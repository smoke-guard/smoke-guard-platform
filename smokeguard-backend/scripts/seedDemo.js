import { writeFile } from 'fs/promises';
import dotenv from 'dotenv';
import pool from '../src/config/db.js';
import { initDatabase } from '../src/config/initDb.js';
import { UniversityService } from '../src/services/UniversityService.js';
import { BuildingService } from '../src/services/BuildingService.js';
import { GatewayService } from '../src/services/GatewayService.js';
import { DeviceService } from '../src/services/DeviceService.js';
import { UserService } from '../src/services/UserService.js';
import { toHttpError } from '../src/middlewares/errorHandler.js';

dotenv.config();

const USAGE = 'Usage: npm run seed-demo -- <password for demo accounts>';
const KEYS_FILE = new URL('../demo-keys.json', import.meta.url);
const ADMIN = { role: 'admin' };

// Sensors only go in closed rooms: toilets, VIP rooms, staff rooms.
const SITES = [
  {
    university: { name: 'Trường ĐH Mẫu', code: 'DEMO-SCH', type: 'school', address: 'Quận 10, TP.HCM' },
    prefix: 'SCH',
    buildings: [
      { name: 'Toà A', floors: 5, gateway: true, rooms: ['WC nam', 'WC nữ'] },
      { name: 'Toà B', floors: 3, gateway: false, rooms: ['WC nam', 'WC nữ'] },
    ],
    staff: [
      { username: 'demo_manager', fullName: 'Nguyễn Văn Quản', role: 'manager' },
      { username: 'demo_sup_morning', fullName: 'Trần Thị Giám', shift: [6, 14], zones: [['Toà A', 3], ['Toà A', 4]] },
      { username: 'demo_sup_afternoon', fullName: 'Lê Văn Bảo', shift: [14, 22], zones: [['Toà B', 1], ['Toà B', 2], ['Toà B', 3]] },
      { username: 'demo_sup_night', fullName: 'Võ Thị Hoa', shift: [22, 6], zones: [['Toà A', 1], ['Toà A', 2], ['Toà A', 5]] },
    ],
  },
  {
    university: { name: 'Nhà hàng Mẫu Quận 1', code: 'DEMO-RES', type: 'restaurant', address: 'Quận 1, TP.HCM' },
    prefix: 'RES',
    buildings: [{ name: 'Nhà hàng', floors: 2, gateway: false, rooms: { 1: ['WC'], 2: ['VIP 1', 'VIP 2', 'VIP 3', 'WC'] } }],
    staff: [{ username: 'demo_res_manager', fullName: 'Phạm Minh Chủ', role: 'manager' }],
  },
  {
    university: { name: 'Bệnh viện Mẫu', code: 'DEMO-HOS', type: 'hospital', address: 'Quận 5, TP.HCM' },
    prefix: 'HOS',
    buildings: [
      { name: 'Khu khám', floors: 4, gateway: true, rooms: ['WC nam', 'WC nữ', 'Phòng nghỉ NV'] },
      { name: 'Khu nội trú', floors: 6, gateway: true, rooms: ['WC nam', 'WC nữ', 'Phòng nghỉ NV'] },
    ],
    staff: [{ username: 'demo_hos_manager', fullName: 'Đỗ Thu Hà', role: 'manager' }],
  },
];

const ascii = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd');
const codePart = (text) => ascii(text).toUpperCase().replace(/[^A-Z0-9]+/g, '');

async function seedSite(site, password, keys) {
  const university = await new UniversityService().create(site.university);
  const buildingIds = {};

  for (const spec of site.buildings) {
    const building = await new BuildingService().create({ universityId: university.id, name: spec.name, floors: spec.floors });
    buildingIds[spec.name] = building.id;
    const tag = `${site.prefix}-${codePart(spec.name)}`;

    let gatewayId = null;
    if (spec.gateway) {
      const { gateway, apiKey } = await new GatewayService().create({
        universityId: university.id, buildingId: building.id, floor: 1,
        gatewayCode: `${tag}-GW`, name: `Gateway ${spec.name}`, location: 'Phòng kỹ thuật tầng 1',
      });
      gatewayId = gateway.id;
      keys.gateways[gateway.gatewayCode] = apiKey;
    }

    for (let floor = 1; floor <= spec.floors; floor += 1) {
      const rooms = Array.isArray(spec.rooms) ? spec.rooms : spec.rooms[floor] ?? [];
      for (const room of rooms) {
        const { device, apiKey } = await new DeviceService().create({
          universityId: university.id, gatewayId, buildingId: building.id, floor,
          deviceCode: `${tag}-${floor}-${codePart(room)}`, name: room, location: `${spec.name}, tầng ${floor}`,
        });
        keys.devices.push({ id: device.id, deviceCode: device.deviceCode, gatewayCode: spec.gateway ? `${tag}-GW` : null, apiKey });
      }
    }
  }

  for (const person of site.staff) {
    await new UserService().create({
      username: person.username,
      email: `${person.username}@example.com`,
      fullName: person.fullName,
      password,
      role: person.role ?? 'supervisor',
      universityId: university.id,
      shiftStart: person.shift?.[0] ?? null,
      shiftEnd: person.shift?.[1] ?? null,
      zones: (person.zones ?? []).map(([name, floor]) => ({ buildingId: buildingIds[name], floor })),
    }, ADMIN);
  }
}
// Seven days of past data so charts, history and stats are not empty on the first visit.
const HISTORY_DAYS = 7;
const VN_OFFSET_HOURS = 7;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = (min, max) => min + Math.random() * (max - min);
const minutes = (n) => n * 60 * 1000;

// When people tend to smoke at each kind of place, in Vietnam hours.
const EPISODES = {
  'DEMO-SCH': { count: 24, hours: [9, 10, 10, 11, 11, 12, 15, 15, 16, 16, 17, 20, 23] },
  'DEMO-RES': { count: 8, hours: [12, 13, 19, 20, 20, 21, 21, 22] },
  'DEMO-HOS': { count: 10, hours: [1, 3, 11, 14, 22, 23, 23] },
};

const vnHour = (date) => (date.getUTCHours() + VN_OFFSET_HOURS) % 24;
const onShift = (person, hour) => {
  if (!person.shift) return true;
  const [start, end] = person.shift;
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
};

async function insertReading(client, deviceId, at, smoky) {
  const { rows } = await client.query(
    `INSERT INTO sensor_readings (device_id, temp, humidity, pressure, gas_res, pm1, pm2_5, pm10, prediction, confidence, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
    smoky
      ? [deviceId, between(28, 31), between(62, 72), between(1006, 1010), between(12, 30), between(90, 200), between(150, 320), between(180, 360), 'smoke', between(0.82, 0.99), at]
      : [deviceId, between(28, 31), between(58, 70), between(1006, 1010), between(100, 140), between(4, 9), between(8, 18), between(12, 26), 'normal', between(0.9, 1), at]
  );
  return rows[0].id;
}

async function seedHistory() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Clean air every 20 minutes, a little dustier in the daytime.
    await client.query(
      `INSERT INTO sensor_readings (device_id, temp, humidity, pressure, gas_res, pm1, pm2_5, pm10, prediction, confidence, created_at)
       SELECT d.id, 27 + random() * 4, 58 + random() * 14, 1006 + random() * 4, 95 + random() * 45,
              3 + random() * 4 + day.bump / 2, 7 + random() * 8 + day.bump, 11 + random() * 12 + day.bump * 1.5,
              'normal', 0.9 + random() * 0.1, t
       FROM devices d
       CROSS JOIN generate_series(NOW() - make_interval(days => $1), NOW() - INTERVAL '5 minutes', INTERVAL '20 minutes') AS t
       CROSS JOIN LATERAL (
         SELECT CASE WHEN EXTRACT(HOUR FROM t AT TIME ZONE 'Asia/Ho_Chi_Minh') BETWEEN 7 AND 21 THEN 6 ELSE 0 END AS bump
       ) AS day`,
      [HISTORY_DAYS]
    );

    const { rows: devices } = await client.query(
      `SELECT d.id, d.name, d.floor, b.name AS building, u.code AS customer
       FROM devices d JOIN buildings b ON b.id = d.building_id JOIN universities u ON u.id = d.university_id`
    );
    const { rows: users } = await client.query('SELECT id, username FROM users');
    const userId = Object.fromEntries(users.map((u) => [u.username, u.id]));

    let created = 0;
    for (const site of SITES) {
      const plan = EPISODES[site.university.code];
      const places = devices.filter((d) => d.customer === site.university.code);
      const manager = site.staff.find((person) => person.role === 'manager');

      for (let i = 0; i < plan.count; i += 1) {
        const start = new Date(Date.now() - Math.floor(between(0, HISTORY_DAYS)) * 86400000);
        start.setUTCHours((pick(plan.hours) - VN_OFFSET_HOURS + 24) % 24, Math.floor(between(0, 60)), 0, 0);
        if (start > Date.now() - minutes(30)) start.setTime(start.getTime() - 86400000);

        // Most alerts land in a zone whose supervisor is on shift, as in a real day.
        const hour = vnHour(start);
        const guards = site.staff.filter((person) => !person.role && onShift(person, hour));
        const guard = guards.length && Math.random() < 0.8 ? pick(guards) : null;
        const inZone = guard
          ? places.filter((d) => guard.zones.some(([b, f]) => b === d.building && f === d.floor))
          : [];
        const device = inZone.length ? pick(inZone) : pick(places);
        const responder = userId[(inZone.length ? guard : manager).username];

        const readingId = await insertReading(client, device.id, start, true);
        for (let m = 1; m <= 3; m += 1) await insertReading(client, device.id, new Date(start.getTime() + minutes(m)), true);
        const endedAt = new Date(start.getTime() + minutes(4));
        await insertReading(client, device.id, endedAt, false);

        // Roughly one in seven is a false alarm and one in eight waited too long.
        const falseAlarm = i % 7 === 3;
        const escalated = i % 8 === 5;
        const ackAt = new Date(start.getTime() + (escalated ? minutes(between(6, 12)) : minutes(between(0.6, 4))));
        const closedAt = new Date(ackAt.getTime() + minutes(between(2, 7)));
        await client.query(
          `INSERT INTO smoke_logs (device_id, reading_id, ended_at, status, acknowledged_by, acknowledged_at,
                                   handled_by, handled_at, escalated_at, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $5, $7, $8, $9)`,
          [device.id, readingId, endedAt, falseAlarm ? 'false_alarm' : 'handled', responder, ackAt, closedAt,
            escalated ? new Date(start.getTime() + minutes(5)) : null, start]
        );
        created += 1;
      }
    }

    // Older firmware on a few nodes, so the admin page shows which ones need an update.
    await client.query(
      `UPDATE devices d SET firmware_version = CASE WHEN d.id % 7 = 0 THEN '1.3.1' ELSE '1.3.2' END,
              rssi = -48 - floor(random() * 30),
              last_seen_at = (SELECT MAX(created_at) FROM sensor_readings r WHERE r.device_id = d.id)`
    );
    await client.query(
      `UPDATE gateways g SET last_seen_at = (SELECT MAX(d.last_seen_at) FROM devices d WHERE d.gateway_id = g.id)`
    );
    await client.query('COMMIT');
    return created;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

const main = async () => {
  const [password] = process.argv.slice(2);
  if (!password || password.length < 6) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }

  await initDatabase();
  const keys = { gateways: {}, devices: [] };
  for (const site of SITES) await seedSite(site, password, keys);
  const episodes = await seedHistory();

  await writeFile(KEYS_FILE, JSON.stringify(keys, null, 2));
  console.log(`Seeded ${SITES.length} demo customers, ${keys.devices.length} devices, ${HISTORY_DAYS} days of readings and ${episodes} past smoke alerts.`);
  console.log('Run `npm run simulate` so the devices show as online.');
  console.log('Demo logins: <username>@example.com, e.g. demo_manager@example.com');
  console.log('API keys for the simulator are in demo-keys.json (never commit it).');
};

main()
  .catch((err) => {
    console.error(toHttpError(err).message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
