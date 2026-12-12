import { readFile } from 'fs/promises';
import dotenv from 'dotenv';

dotenv.config();

const USAGE = `Usage: npm run simulate -- [--smoke <deviceCode>] [--silent <gatewayCode or deviceCode>] [--every <seconds>]
  --smoke   that device reports cigarette smoke for one minute, then clean air
  --silent  that gateway or device stops sending, to show the offline state
Devices the demo seed marks as offline, inactive or never connected always stay silent.`;

const BASE_URL = process.env.SIMULATOR_API_URL || `http://localhost:${process.env.PORT || 5000}/api`;
const KEYS_FILE = new URL('../demo-keys.json', import.meta.url);
const SMOKE_FOR_MS = 60 * 1000;

const parseArgs = (args) => {
  const options = { smoke: null, silent: null, every: 5 };
  for (let i = 0; i < args.length; i += 2) {
    const value = args[i + 1];
    if (args[i] === '--smoke') options.smoke = value;
    else if (args[i] === '--silent') options.silent = value;
    else if (args[i] === '--every') options.every = Number(value) || 5;
    else throw new Error(USAGE);
  }
  return options;
};

const jitter = (base, spread) => Number((base + (Math.random() - 0.5) * spread).toFixed(1));

const readingFor = (device, smoky) => ({
  deviceId: device.id,
  temp: jitter(29, 1.5),
  humidity: jitter(65, 6),
  pressure: jitter(1008, 2),
  gasRes: smoky ? jitter(18, 6) : jitter(120, 20),
  pm1: smoky ? jitter(140, 40) : jitter(6, 3),
  pm25: smoky ? jitter(210, 60) : jitter(12, 6),
  pm10: smoky ? jitter(240, 60) : jitter(18, 8),
  prediction: smoky ? 'smoke' : 'normal',
  confidence: smoky ? jitter(0.9, 0.1) : jitter(0.96, 0.04),
  // From demo-keys.json, so the nodes with old firmware keep it.
  firmwareVersion: device.firmwareVersion,
  rssi: Math.round(jitter(-62, 14)),
});

const main = async () => {
  const options = parseArgs(process.argv.slice(2));
  const keys = JSON.parse(await readFile(KEYS_FILE, 'utf8'));
  const startedAt = Date.now();

  const tick = async () => {
    const smoking = Date.now() - startedAt < SMOKE_FOR_MS;
    const sends = keys.devices
      .filter((device) => device.simulate !== false)
      .filter((device) => !options.silent || (options.silent !== device.deviceCode && options.silent !== device.gatewayCode))
      .map((device) => {
        const apiKey = device.apiKey ?? keys.gateways[device.gatewayCode];
        const body = readingFor(device, smoking && device.deviceCode === options.smoke);
        return fetch(`${BASE_URL}/readings`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-api-key': apiKey },
          body: JSON.stringify(body),
        })
          .then(async (res) => {
            if (!res.ok) console.error(device.deviceCode, res.status, (await res.json().catch(() => ({}))).message);
          })
          .catch((err) => console.error(device.deviceCode, err.cause?.code ?? err.message));
      });
    await Promise.allSettled(sends);
  };

  console.log(`Sending readings for ${keys.devices.length} devices every ${options.every}s to ${BASE_URL}. Ctrl+C to stop.`);
  await tick();
  setInterval(tick, options.every * 1000);
};

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
