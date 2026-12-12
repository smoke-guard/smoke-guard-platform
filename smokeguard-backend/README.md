# SmokeGuard backend

Express + PostgreSQL (raw SQL with `pg`) + WebSocket (`ws`).

## Run locally

```bash
npm install
cp .env.example .env        # then fill in real values
docker compose up -d        # PostgreSQL on port 5432
npm run create-admin -- <username> <email> "<Full name>" <password>
npm run dev
```

Tables are created from `db/schema.sql` on startup. The web app in `../smokeguard-frontend` is served by the same server: open http://localhost:5000.

### Demo data

```bash
npm run seed-demo -- <password>     # 3 demo customers, 51 devices, demo accounts, 7 days of past readings and alerts
npm run simulate                    # every device sends clean air every 5 s; without it devices show offline
npm run simulate -- --smoke SCH-TOAA-3-WCNAM    # that room reports smoke for 1 minute
npm run simulate -- --silent SCH-TOAA-GW        # that gateway goes quiet, its nodes show offline
```

Demo accounts are `<username>@example.com` with the password you gave, e.g. `demo_manager@example.com`, `demo_sup_morning@example.com`. The seed writes device keys to `demo-keys.json`, which is git-ignored. Never commit it.

## Accounts

There is no public sign-up. Refresh tokens are stored hashed in `refresh_tokens`, so people stay signed in when the server restarts. Deleting a user ends their sessions.

- `admin`: SmokeGuard team, created only with `npm run create-admin`. Manages customers, buildings, gateways and devices, and creates managers/supervisors for any customer.
- `manager`: manages one customer. Creates supervisors and gives them zones and a shift.
- `supervisor`: handles smoke logs on the floors they are given.

A customer is stored in `universities` and has a `type`: `school`, `restaurant`, `hospital`, `office` or `other`.

Admins can see every smoke log but cannot handle them. Only admins add gateways and devices, because the SmokeGuard team installs the hardware.

Managers and supervisors only see data of their own customer; asking for another customer's device returns 404.

A device with status `inactive` cannot send readings. A device that already has readings cannot be deleted (409); set it `inactive` instead.

## Zones and shifts

- A building has a number of floors. Devices and gateways sit on one floor of one building.
- A supervisor's `zones` is a list of `{ buildingId, floor }`. No zones means the whole site.
- `shiftStart` and `shiftEnd` are hours 0-23 in `APP_TIMEZONE`. `22` to `6` runs past midnight. No shift means any time.

Supervisors only list devices and smoke logs in their zones, and only get `SMOKE_ALERT` while on shift.

## API

| Method | Path | Who |
|---|---|---|
| POST | `/api/auth/login`, `/api/auth/token` | public |
| DELETE | `/api/auth/logout` | public |
| GET | `/api/users/me` | logged in |
| GET, POST | `/api/users` | admin, manager |
| GET, PATCH, DELETE | `/api/users/:id` | admin, manager |
| GET | `/api/universities`, `/api/universities/:id` | logged in (own customer only) |
| POST, PATCH, DELETE | `/api/universities[/:id]` | admin |
| GET | `/api/buildings` | logged in |
| POST, PATCH, DELETE | `/api/buildings[/:id]` | admin |
| GET | `/api/gateways` | logged in |
| POST, PATCH, DELETE | `/api/gateways[/:id]`, POST `/api/gateways/:id/rotate-key` | admin |
| GET | `/api/devices`, `/api/devices/:id` | logged in |
| POST, PATCH, DELETE | `/api/devices[/:id]`, POST `/api/devices/:id/rotate-key` | admin |
| POST | `/api/readings` | hardware (`x-api-key`) |
| GET | `/api/readings/device/:deviceId?limit=` | logged in |
| GET | `/api/readings/device/:deviceId/series?range=30m\|24h\|7d` | logged in |
| GET | `/api/smoke-logs?days=&limit=&active=true` | logged in |
| GET | `/api/smoke-logs/stats?days=30` | admin, manager |
| PATCH | `/api/smoke-logs/:id/handle` | manager, supervisor |

Admins can add `?universityId=` to the list endpoints to look at one customer.

`GET /api/devices` returns each device with `connection` (`online`, `offline`, `gateway_offline`, `never`, `inactive`), its latest reading and its open smoke log. A device is offline when nothing arrived for `OFFLINE_AFTER_SECONDS`.

### Hardware

Gateways and Wi-Fi nodes send `POST /api/readings` with their `x-api-key`. A reading may also carry `firmwareVersion` and `rssi`, which are shown on the device page.

A device or gateway key is shown once, when it is created or rotated. Rotating stops the old key at once.

## Smoke logs

One smoke log covers one smoke episode on one device, not one reading.

- The first `smoke` reading opens a log (`status: detected`) and pushes `SMOKE_ALERT`.
- More `smoke` readings from that device join the open log.
- The first non-smoke reading closes it (`endedAt` is set) and pushes `SMOKE_LOG_UPDATED`.
- Smoke again within 2 minutes reopens the same log, so a flickering sensor does not raise new alerts.
- Nobody acknowledged it within `ESCALATE_AFTER_MINUTES`: `escalatedAt` is set and `SMOKE_ESCALATED` goes to everyone at that customer.

Staff move a log with `PATCH /api/smoke-logs/:id/handle`:

| `status` | Meaning |
|---|---|
| `acknowledged` | "I am going to check". Only from `detected`, so two people do not both go. |
| `handled` | Checked and dealt with. |
| `false_alarm` | Not smoke. Kept so the AI model can be retrained later. |

`handled` and `false_alarm` are final. A second update returns 409. Every change is pushed as `SMOKE_LOG_UPDATED`.

## Realtime

Connect to `ws://<host>/ws?token=<accessToken>`. Users get events of their own customer only, admins get all.

| Event | Sent to |
|---|---|
| `SMOKE_ALERT` | managers; supervisors of that floor who are on shift |
| `SMOKE_LOG_UPDATED` | managers; supervisors of that floor |
| `SMOKE_ESCALATED` | everyone at that customer |
| `READING` | everyone at that customer (small: pm2.5, temp, humidity, prediction) |
| `DEVICE_STATUS` | everyone at that customer, when a device goes online or offline |

## Data retention

Readings older than `READINGS_RETENTION_DAYS` (default 30) are deleted once a day. Readings that a smoke log points to are kept.

## Changing the schema

`db/schema.sql` only creates missing tables. After a schema change, reset the local database:

```bash
docker compose down -v
docker compose up -d
```
