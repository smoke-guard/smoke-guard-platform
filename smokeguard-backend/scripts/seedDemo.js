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

const USAGE = 'Usage: npm run seed-demo -- <password for all demo accounts>';
const KEYS_FILE = new URL('../demo-keys.json', import.meta.url);
const ADMIN = { role: 'admin' };
const HISTORY_DAYS = 7;
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

// Small on purpose: two customers, five accounts, thirteen devices.
// Each item below exists to show one case in the app.
const SCHOOL = {
  university: { name: 'Trường ĐH Mẫu', code: 'DEMO-SCH', type: 'school', address: 'Quận 10, TP.HCM' },
  buildings: [
    // Nodes behind a gateway.
    { name: 'Toà A', code: 'TOAA', floors: 3, gateway: true, rooms: ['WC nam', 'WC nữ'] },
    // Standalone Wi-Fi nodes.
    { name: 'Toà B', code: 'TOAB', floors: 2, gateway: false, rooms: ['WC nam', 'WC nữ'] },
  ],
  staff: [
    { username: 'manager', fullName: 'Nguyễn Văn Quản', role: 'manager' },
    // No shift: always on duty.
    { username: 'sup_allday', fullName: 'Trần Thị Giám', zones: [['Toà A', 1], ['Toà A', 2], ['Toà A', 3]] },
    // Morning shift only, and shares Toà A floor 3 with sup_allday.
    { username: 'sup_morning', fullName: 'Lê Văn Bảo', shift: [6, 14], zones: [['Toà A', 3], ['Toà B', 1], ['Toà B', 2]] },
  ],
};

// A second customer, to check that its manager sees nothing of the school.
const RESTAURANT = {
  university: { name: 'Nhà hàng Mẫu', code: 'DEMO-RES', type: 'restaurant', address: 'Quận 1, TP.HCM' },
  buildings: [{ name: 'Nhà hàng', code: 'NHAHANG', floors: 1, gateway: false, rooms: ['VIP 1', 'VIP 2', 'WC'] }],
  staff: [{ username: 'res_manager', fullName: 'Phạm Minh Chủ', role: 'manager' }],
};

const SITES = [SCHOOL, RESTAURANT];

// Devices that show a special state. The simulator leaves them silent.
const SPECIAL = {
  'SCH-TOAB-2-WCNAM': 'offline',   // stopped sending 3 hours ago
  'SCH-TOAB-2-WCNU': 'inactive',   // switched off by an admin
  'RES-NHAHANG-1-VIP2': 'never',   // just installed, never sent anything
};
const OLD_FIRMWARE = ['SCH-TOAA-1-WCNU', 'RES-NHAHANG-1-WC'];

const between = (min, max) => min + Math.random() * (max - min);
const ago = (ms) => new Date(Date.now() - ms);

async function seedSite(site, password, keys) {
  const university = await new UniversityService().create(site.university);
  const buildingIds = {};
  const prefix = site.university.code.replace('DEMO-', '');

  for (const spec of site.buildings) {
    const building = await new BuildingService().create({ universityId: university.id, name: spec.name, floors: spec.floors });
    buildingIds[spec.name] = building.id;
    const tag = `${prefix}-${spec.code}`;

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
      for (const room of spec.rooms) {
        const deviceCode = `${tag}-${floor}-${room.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]/g, '').toUpperCase()}`;
        const { device, apiKey } = await new DeviceService().create({
          universityId: university.id, gatewayId, buildingId: building.id, floor,
          deviceCode, name: room, location: `${spec.name}, tầng ${floor}`,
          status: SPECIAL[deviceCode] === 'inactive' ? 'inactive' : 'active',
        });
        keys.devices.push({
          id: device.id, deviceCode, gatewayCode: spec.gateway ? `${tag}-GW` : null, apiKey,
          simulate: !SPECIAL[deviceCode],
          firmwareVersion: OLD_FIRMWARE.includes(deviceCode) ? '1.3.1' : '1.3.2',
        });
      }
    }
  }

  const users = {};
  for (const person of site.staff) {
    const user = await new UserService().create({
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
    users[person.username] = user.id;
  }
  return users;
}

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

// One smoke episode: four smoke readings a minute apart, then clean air.
async function insertSmokeLog(client, deviceCode, start, log) {
  const { rows } = await client.query('SELECT id FROM devices WHERE device_code = $1', [deviceCode]);
  const deviceId = rows[0].id;
  const readingId = await insertReading(client, deviceId, start, true);
  for (let m = 1; m <= 3; m += 1) await insertReading(client, deviceId, new Date(start.getTime() + m * MINUTE), true);
  const endedAt = new Date(start.getTime() + 4 * MINUTE);
  await insertReading(client, deviceId, endedAt, false);

  const at = (minutes) => (minutes == null ? null : new Date(start.getTime() + minutes * MINUTE));
  await client.query(
    `INSERT INTO smoke_logs (device_id, reading_id, ended_at, status, acknowledged_by, acknowledged_at,
                             handled_by, handled_at, escalated_at, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [deviceId, readingId, endedAt, log.status, log.by ?? null, at(log.ackAfter), log.closed ? log.by : null,
      at(log.closeAfter), at(log.escalateAfter), start]
  );
}

// A past day at a given Vietnam hour (UTC+7).
const pastAt = (daysAgo, hour, minute) => {
  const date = new Date(Date.now() - daysAgo * DAY);
  date.setUTCHours((hour - 7 + 24) % 24, minute, 0, 0);
  if (date > Date.now() - 30 * MINUTE) date.setTime(date.getTime() - DAY);
  return date;
};

async function seedHistory(users) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Clean air every 20 minutes for a week, a little dustier in the daytime.
    // The offline device stopped 3 hours ago, the inactive one 2 days ago, the new one never sent.
    await client.query(
      `INSERT INTO sensor_readings (device_id, temp, humidity, pressure, gas_res, pm1, pm2_5, pm10, prediction, confidence, created_at)
       SELECT d.id, 27 + random() * 4, 58 + random() * 14, 1006 + random() * 4, 95 + random() * 45,
              3 + random() * 4 + day.bump / 2, 7 + random() * 8 + day.bump, 11 + random() * 12 + day.bump * 1.5,
              'normal', 0.9 + random() * 0.1, t
       FROM devices d
       CROSS JOIN generate_series(NOW() - make_interval(days => $1), NOW() - INTERVAL '5 minutes', INTERVAL '20 minutes') AS t
       CROSS JOIN LATERAL (
         SELECT CASE WHEN EXTRACT(HOUR FROM t AT TIME ZONE 'Asia/Ho_Chi_Minh') BETWEEN 7 AND 21 THEN 6 ELSE 0 END AS bump
       ) AS day
       WHERE d.device_code <> $2
         AND t < NOW() - CASE d.device_code WHEN $3 THEN INTERVAL '3 hours' WHEN $4 THEN INTERVAL '2 days' ELSE INTERVAL '0' END`,
      [HISTORY_DAYS, 'RES-NHAHANG-1-VIP2', 'SCH-TOAB-2-WCNAM', 'SCH-TOAB-2-WCNU']
    );

    const { allday, morning, manager, resManager } = users;
    // Past alerts, one of each outcome. ackAfter/closeAfter/escalateAfter are minutes after the alert.
    const past = [
      ['SCH-TOAA-1-WCNAM', pastAt(1, 10, 12), { status: 'handled', by: allday, ackAfter: 1, closeAfter: 4, closed: true }],
      ['SCH-TOAA-3-WCNAM', pastAt(1, 15, 40), { status: 'handled', by: allday, ackAfter: 2, closeAfter: 6, closed: true }],
      ['SCH-TOAB-1-WCNU', pastAt(2, 9, 5), { status: 'handled', by: morning, ackAfter: 1.5, closeAfter: 5, closed: true }],
      ['SCH-TOAA-2-WCNU', pastAt(2, 16, 30), { status: 'false_alarm', by: allday, ackAfter: 1, closeAfter: 2, closed: true }],
      // Nobody in the zone answered in time, so the manager was told and took it.
      ['SCH-TOAB-1-WCNAM', pastAt(3, 20, 15), { status: 'handled', by: manager, escalateAfter: 5, ackAfter: 8, closeAfter: 12, closed: true }],
      ['SCH-TOAA-3-WCNU', pastAt(4, 10, 50), { status: 'handled', by: morning, ackAfter: 3, closeAfter: 7, closed: true }],
      ['SCH-TOAA-1-WCNAM', pastAt(5, 11, 20), { status: 'handled', by: allday, ackAfter: 0.8, closeAfter: 3, closed: true }],
      ['SCH-TOAA-1-WCNAM', pastAt(6, 15, 5), { status: 'handled', by: allday, ackAfter: 2.5, closeAfter: 6, closed: true }],
      ['RES-NHAHANG-1-VIP1', pastAt(2, 20, 30), { status: 'handled', by: resManager, ackAfter: 2, closeAfter: 5, closed: true }],
      ['RES-NHAHANG-1-WC', pastAt(4, 21, 10), { status: 'false_alarm', by: resManager, ackAfter: 1, closeAfter: 2, closed: true }],
    ];
    for (const [code, start, log] of past) await insertSmokeLog(client, code, start, log);

    // Still open when the demo starts: one nobody took (already escalated), one someone is checking.
    await insertSmokeLog(client, 'SCH-TOAA-2-WCNAM', ago(12 * MINUTE), { status: 'detected', escalateAfter: 5 });
    await insertSmokeLog(client, 'SCH-TOAB-1-WCNAM', ago(6 * MINUTE), { status: 'acknowledged', by: morning, ackAfter: 2 });

    await client.query(
      `UPDATE devices d SET
         firmware_version = CASE WHEN d.device_code = ANY($1) THEN '1.3.1' ELSE '1.3.2' END,
         rssi = -48 - floor(random() * 30),
         last_seen_at = (SELECT MAX(created_at) FROM sensor_readings r WHERE r.device_id = d.id)
       WHERE d.device_code <> $2`,
      [OLD_FIRMWARE, 'RES-NHAHANG-1-VIP2']
    );
    await client.query(
      'UPDATE gateways g SET last_seen_at = (SELECT MAX(d.last_seen_at) FROM devices d WHERE d.gateway_id = g.id)'
    );
    await client.query('COMMIT');
    return past.length + 2;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function seedAdmin(password) {
  try {
    await new UserService().createAdmin({ username: 'admin', email: 'admin@example.com', fullName: 'Admin SmokeGuard', password });
    return true;
  } catch (err) {
    // An admin made earlier with create-admin keeps its own password.
    if (err.statusCode === 409) return false;
    throw err;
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
  const adminCreated = await seedAdmin(password);
  const keys = { gateways: {}, devices: [] };
  const school = await seedSite(SCHOOL, password, keys);
  const restaurant = await seedSite(RESTAURANT, password, keys);
  const alerts = await seedHistory({
    allday: school.sup_allday, morning: school.sup_morning, manager: school.manager, resManager: restaurant.res_manager,
  });

  await writeFile(KEYS_FILE, JSON.stringify(keys, null, 2));
  console.log(`Seeded ${SITES.length} customers, ${keys.devices.length} devices, ${HISTORY_DAYS} days of readings and ${alerts} smoke alerts.`);
  console.log(`Accounts (password: the one you gave${adminCreated ? '' : ', except the existing admin'}):`);
  console.log('  admin@example.com, manager@example.com, sup_allday@example.com, sup_morning@example.com, res_manager@example.com');
  console.log('Now run `npm run simulate` so the devices show as online.');
};

main()
  .catch((err) => {
    console.error(toHttpError(err).message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
