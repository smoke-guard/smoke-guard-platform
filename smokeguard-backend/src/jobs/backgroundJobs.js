import { settings } from '../config/settings.js';
import { DeviceRepository } from '../repositories/DeviceRepository.js';
import { SensorReadingRepository } from '../repositories/SensorReadingRepository.js';
import { SmokeLogRepository } from '../repositories/SmokeLogRepository.js';
import { notifySmokeLog } from '../ws/notify.js';

const CHECK_EVERY_MS = 30 * 1000;
const RETENTION_EVERY_MS = 24 * 3600 * 1000;

const deviceRepo = new DeviceRepository();
const readingRepo = new SensorReadingRepository();
const smokeLogRepo = new SmokeLogRepository();

const runSafely = (name, job) => async () => {
  try {
    await job();
  } catch (err) {
    console.error(`Job "${name}" failed:`, err.message);
  }
};

async function escalateOverdueLogs(realtime) {
  const ids = await smokeLogRepo.escalateOverdue(settings.escalateAfterMinutes);
  for (const id of ids) {
    notifySmokeLog(realtime, 'SMOKE_ESCALATED', await smokeLogRepo.findViewById(id));
  }
}

// Devices do not report going offline, so the server notices when they go quiet.
function watchConnections(realtime) {
  let previous = null;
  return async () => {
    const current = new Map();
    for (const { device, connection } of await deviceRepo.findConnections()) {
      current.set(device.id, connection);
      if (previous && previous.get(device.id) !== connection) {
        realtime.broadcast(device.universityId, 'DEVICE_STATUS', {
          deviceId: device.id,
          connection,
          lastSeenAt: device.lastSeenAt,
        });
      }
    }
    previous = current;
  };
}

async function deleteOldReadings() {
  const deleted = await readingRepo.deleteOlderThan(settings.retentionDays);
  if (deleted) console.log(`Deleted ${deleted} readings older than ${settings.retentionDays} days`);
}

export function startBackgroundJobs(realtime) {
  const escalate = runSafely('escalate', () => escalateOverdueLogs(realtime));
  const connections = runSafely('connections', watchConnections(realtime));
  const retention = runSafely('retention', deleteOldReadings);

  const timers = [
    setInterval(escalate, CHECK_EVERY_MS),
    setInterval(connections, CHECK_EVERY_MS),
    setInterval(retention, RETENTION_EVERY_MS),
  ];
  connections();
  retention();

  return () => timers.forEach(clearInterval);
}
