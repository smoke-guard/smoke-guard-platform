# SmokeGuard API

REST API and WebSocket used by the web app and by the hardware (gateways and Wi-Fi nodes).

- Base URL: `http://localhost:5000/api` when running locally (`PORT` in `.env`).
- WebSocket: `ws://localhost:5000/ws?token=<accessToken>`.
- Bodies are JSON (`Content-Type: application/json`). Times are ISO 8601 in UTC.

## Contents

1. [Conventions](#conventions)
2. [Auth](#auth)
3. [Users](#users)
4. [Customers](#customers-universities)
5. [Buildings](#buildings)
6. [Gateways](#gateways)
7. [Devices](#devices)
8. [Readings](#readings)
9. [Smoke logs](#smoke-logs)
10. [Realtime (WebSocket)](#realtime-websocket)
11. [Enums](#enums)

---

## Conventions

### Response envelope

Every response except `204 No Content` has the same shape:

```json
{ "status": 200, "message": "Thành công", "data": { } }
```

Errors have no `data`:

```json
{ "status": 409, "message": "Someone has already taken this smoke log" }
```

`message` is for people. Some messages are in Vietnamese and some in English, so clients should branch on `status`, not on the text.

### Authentication

| Caller | How |
|---|---|
| Staff (web app) | `Authorization: Bearer <accessToken>` from [login](#post-authlogin). The access token lasts 15 minutes; get a new one with [`POST /auth/token`](#post-authtoken). |
| Hardware | `x-api-key: <key>` header. A gateway key covers every node behind that gateway; a standalone Wi-Fi node has its own key. |

### Roles

| Role | Scope |
|---|---|
| `admin` | SmokeGuard team. Sees every customer. Only role that adds or changes customers, buildings, gateways and devices. Cannot handle smoke logs. |
| `manager` | One customer. Manages supervisors, sees all data of that customer, handles smoke logs. |
| `supervisor` | One customer, limited to their `zones` (building + floor). Handles smoke logs in those zones. |

Managers and supervisors asking for another customer's resource get `404`, not `403`, so ids of other customers are not revealed.

Admins can add `?universityId=<id>` to the list endpoints (`/buildings`, `/gateways`, `/devices`, `/smoke-logs`, `/smoke-logs/stats`) to look at one customer.

### Status codes

| Code | When |
|---|---|
| `200` / `201` | OK / created |
| `204` | OK, no body (logout) |
| `400` | Body failed validation (all problems listed in `message`, separated by `; `), invalid JSON, or a rule was broken (e.g. floor out of range) |
| `401` | No access token, wrong email or password, missing `x-api-key` |
| `403` | Token invalid or expired, role not allowed, invalid API key, inactive device or gateway |
| `404` | Not found, or belongs to another customer |
| `409` | Duplicate code or email, still referenced by other data, smoke log already taken or closed |
| `500` | Server error (details only in the server log) |

The web app refreshes the access token when it gets `401` or `403` with a message that mentions "token".

---

## Auth

There is no public sign-up. Admins are created with `npm run create-admin`; managers and supervisors are created through [`POST /users`](#post-users).

### POST /auth/login

Public.

| Field | Type | Rules |
|---|---|---|
| `email` | string | required, email |
| `password` | string | required |

`200`:

```json
{
  "status": 200,
  "message": "Đăng nhập thành công",
  "data": {
    "user": {
      "id": 2, "universityId": 1, "username": "manager", "email": "manager@example.com",
      "fullName": "Nguyễn Văn Quản", "role": "manager",
      "shiftStart": null, "shiftEnd": null, "zones": [],
      "createdAt": "2026-12-12T17:32:46.602Z"
    },
    "accessToken": "eyJhbGciOi...",
    "refreshToken": "eyJhbGciOi..."
  }
}
```

`401` wrong email or password.

### POST /auth/token

Public. Exchanges a refresh token for a new access token. Refresh tokens are stored hashed in the database, so they survive a server restart.

| Field | Type | Rules |
|---|---|---|
| `token` | string | required, the refresh token |

`200`: `{ "data": { "accessToken": "eyJhbGciOi..." } }`

`403` the refresh token is unknown, revoked, or its user was deleted.

### DELETE /auth/logout

Public. Revokes the refresh token. Body: `{ "token": "<refreshToken>" }`. Returns `204`.

---

## Users

User object:

```json
{
  "id": 3, "universityId": 1, "username": "sup_morning", "email": "sup_morning@example.com",
  "fullName": "Trần Thị Giám", "role": "supervisor",
  "shiftStart": 6, "shiftEnd": 14,
  "zones": [ { "buildingId": 1, "floor": 3 }, { "buildingId": 1, "floor": 4 } ],
  "createdAt": "2026-12-12T17:32:46.670Z"
}
```

- `zones`: floors the supervisor looks after. Empty means the whole site.
- `shiftStart`, `shiftEnd`: hours 0-23 in `APP_TIMEZONE` (default `Asia/Ho_Chi_Minh`). `22` to `6` runs past midnight. Both `null` means any time.

| Method | Path | Who |
|---|---|---|
| GET | `/users/me` | anyone logged in |
| GET | `/users` | admin, manager |
| GET | `/users/:id` | admin, manager |
| POST | `/users` | admin, manager |
| PATCH | `/users/:id` | admin, manager |
| DELETE | `/users/:id` | admin, manager |

Managers only see and change users of their own customer, and can only edit or delete supervisors.

### GET /users/me

The logged-in user, with zones and shift. Supervisors use it to know what they cover.

### POST /users

| Field | Type | Rules |
|---|---|---|
| `username` | string | required, 3-50 of `a-z`, `0-9`, `_` |
| `email` | string | required, email, unique |
| `fullName` | string | required, 2-100 |
| `password` | string | required, 6-72 |
| `role` | string | `manager` or `supervisor` (default). Managers can only create `supervisor` (`403`). Only supervisors have zones. |
| `universityId` | integer | required for admins; ignored for managers (their own customer is used) |
| `shiftStart`, `shiftEnd` | integer or null | 0-23, send both or neither |
| `zones` | array | `[{ "buildingId": 1, "floor": 2 }]`, buildings of the same customer, max 100 |

Example:

```json
{
  "username": "sup_test", "email": "sup_test@example.com", "fullName": "Nguyễn Test",
  "password": "secret123", "role": "supervisor",
  "shiftStart": 6, "shiftEnd": 14, "zones": [ { "buildingId": 1, "floor": 2 } ]
}
```

`201` returns the user. `409` email or username in use.

### PATCH /users/:id

At least one of `fullName`, `password`, `shiftStart` + `shiftEnd`, `zones`. Sending `zones` replaces the whole list. The change reaches the user's open WebSocket at once.

### DELETE /users/:id

`200`. Also ends that user's sessions. Nobody can delete their own account (`400`).

---

## Customers (universities)

Customers are stored in `universities`, but a customer can be any kind of place.

```json
{
  "id": 1, "name": "Trường ĐH Mẫu", "code": "DEMO-SCH", "type": "school",
  "address": "Quận 10, TP.HCM",
  "createdAt": "2026-12-12T17:32:46.493Z", "updatedAt": "2026-12-12T17:32:46.493Z"
}
```

| Method | Path | Who |
|---|---|---|
| GET | `/universities` | anyone logged in (non-admins get only their own) |
| GET | `/universities/:id` | anyone logged in (own customer only) |
| POST | `/universities` | admin |
| PATCH | `/universities/:id` | admin |
| DELETE | `/universities/:id` | admin |

Body for POST (PATCH takes the same fields, all optional, at least one):

| Field | Type | Rules |
|---|---|---|
| `name` | string | required, 2-150 |
| `code` | string | required, 2-20, stored upper case, unique |
| `type` | string | `school` (default), `restaurant`, `hospital`, `office`, `other` |
| `address` | string | max 255 |

DELETE returns `409` while buildings, devices or users still point to the customer.

---

## Buildings

```json
{ "id": 1, "universityId": 1, "name": "Toà A", "floors": 5, "createdAt": "2026-12-12T17:32:46.495Z" }
```

| Method | Path | Who |
|---|---|---|
| GET | `/buildings` | anyone logged in |
| POST | `/buildings` | admin |
| PATCH | `/buildings/:id` | admin |
| DELETE | `/buildings/:id` | admin |

| Field | Type | Rules |
|---|---|---|
| `universityId` | integer | required on POST |
| `name` | string | 1-100, unique within the customer |
| `floors` | integer | 1-200 |

Lowering `floors` returns `409` if a higher floor still has devices, gateways or supervisor zones.

---

## Gateways

A gateway collects readings from nearby nodes and sends them with one key.

```json
{
  "id": 1, "universityId": 1, "buildingId": 1, "floor": 1,
  "gatewayCode": "SCH-TOAA-GW", "name": "Gateway Toà A", "location": "Phòng kỹ thuật tầng 1",
  "status": "active", "lastSeenAt": "2026-12-12T17:32:55.244Z", "createdAt": "2026-12-12T17:32:46.500Z",
  "buildingName": "Toà A", "deviceCount": 10, "connection": "online"
}
```

`buildingName`, `deviceCount` and `connection` are only in the list.

| Method | Path | Who |
|---|---|---|
| GET | `/gateways` | anyone logged in |
| POST | `/gateways` | admin |
| PATCH | `/gateways/:id` | admin |
| DELETE | `/gateways/:id` | admin |
| POST | `/gateways/:id/rotate-key` | admin |

| Field | Type | Rules |
|---|---|---|
| `universityId` | integer | required on POST |
| `gatewayCode` | string | required on POST, 2-50, unique |
| `name` | string | 2-100 |
| `buildingId`, `floor` | integer or null | building of the same customer, floor within its `floors` |
| `location` | string | max 255 |
| `status` | string | `active` (default), `inactive`, `maintenance` |

POST `201`:

```json
{
  "status": 201,
  "message": "Tạo Gateway thành công (lưu lại apiKey ngay)",
  "data": {
    "gateway": { "id": 4, "gatewayCode": "SCH-TOAB-GW", "...": "..." },
    "apiKey": "sg_gw_80b026962c3e3ad2e6c2867ac116305837f87fca38732084"
  }
}
```

The `apiKey` is shown only here and after a rotate; the server keeps only its hash. `rotate-key` returns `{ "apiKey": "..." }` and the old key stops working at once. An `inactive` gateway cannot send readings.

---

## Devices

A device is one sensor node in one room.

### GET /devices

Who: anyone logged in. Supervisors only get devices in their zones.

Each item has the device plus its live state:

```json
{
  "id": 5, "universityId": 1, "gatewayId": 1, "buildingId": 1, "floor": 3,
  "deviceCode": "SCH-TOAA-3-WCNAM", "name": "WC nam", "location": "Toà A, tầng 3",
  "status": "active", "firmwareVersion": "1.3.2", "rssi": -59,
  "lastSeenAt": "2026-12-12T17:32:55.227Z", "createdAt": "2026-12-12T17:32:46.511Z",
  "buildingName": "Toà A", "gatewayName": "Gateway Toà A",
  "connection": "online",
  "latestReading": {
    "pm25": 229.3, "temp": 28.7, "humidity": 65.6,
    "prediction": "smoke", "confidence": 0.9, "createdAt": "2026-12-12T17:32:55.243Z"
  },
  "activeSmokeLog": { "id": 43, "status": "detected", "createdAt": "2026-12-12T17:32:50.186Z" }
}
```

- `connection`: see [Enums](#enums). A device is `offline` when nothing arrived for `OFFLINE_AFTER_SECONDS` (default 120).
- `latestReading` and `activeSmokeLog` are `null` when there are none.

### Other device endpoints

| Method | Path | Who |
|---|---|---|
| GET | `/devices/:id` | anyone logged in (device fields only, no live state) |
| POST | `/devices` | admin |
| PATCH | `/devices/:id` | admin |
| DELETE | `/devices/:id` | admin |
| POST | `/devices/:id/rotate-key` | admin |

Body for POST:

| Field | Type | Rules |
|---|---|---|
| `universityId` | integer | required |
| `deviceCode` | string | required, 2-50, unique |
| `name` | string | required, 2-100 |
| `gatewayId` | integer or null | gateway of the same customer; `null` for a standalone Wi-Fi node |
| `buildingId`, `floor` | integer or null | building of the same customer, floor within its `floors` |
| `location` | string | max 255 |
| `status` | string | `active` (default), `inactive`, `maintenance` |

PATCH takes `name`, `location`, `status`, `buildingId`, `floor`. `gatewayId` cannot change, because it decides which key the node uses.

POST `201` returns `{ "device": { ... }, "apiKey": "sg_dev_..." }` for a standalone node, or `"apiKey": null` for a node behind a gateway. `rotate-key` works only for standalone nodes; for a node behind a gateway it returns `400` (rotate the gateway key instead).

DELETE returns `409` when the device already has readings; set `status` to `inactive` instead.

---

## Readings

### POST /readings

Who: hardware, with `x-api-key`.

| Field | Type | Rules |
|---|---|---|
| `deviceId` | integer | required; must match the key (the node itself, or a node behind that gateway) |
| `temp` | number | required, °C |
| `humidity` | number | required, 0-100 % |
| `pressure` | number | required, hPa |
| `gasRes` | number | required, gas resistance, kΩ |
| `pm1`, `pm25`, `pm10` | number | required, µg/m³ |
| `prediction` | string | required: `normal`, `smoke`, `vape`, `spray` |
| `confidence` | number | required, 0-1 |
| `firmwareVersion` | string | optional, max 20 |
| `rssi` | integer | optional, -120 to 0 dBm |

```json
{
  "deviceId": 5, "temp": 29.4, "humidity": 64, "pressure": 1008, "gasRes": 21,
  "pm1": 150, "pm25": 212.5, "pm10": 240,
  "prediction": "smoke", "confidence": 0.93,
  "firmwareVersion": "1.3.2", "rssi": -61
}
```

`201` returns `{ "reading": { ... }, "smokeLog": { ... } | null }`. `smokeLog` is set when this reading opened or changed a smoke log (see [Smoke logs](#smoke-logs)).

Errors: `401` no key, `403` wrong key, key does not match `deviceId`, or device or gateway `inactive`, `404` device not found.

Only `smoke` raises alerts. `vape` and `spray` are stored but treated as clean air.

### GET /readings/device/:deviceId?limit=50

Who: anyone logged in who can see the device. Latest readings first. `limit` default 50, max 500.

```json
{
  "id": 25968, "deviceId": 5, "temp": 28.7, "humidity": 65.6, "pressure": 1007.1, "gasRes": 18.8,
  "pm1": 150.9, "pm25": 229.3, "pm10": 234, "prediction": "smoke", "confidence": 0.9,
  "createdAt": "2026-12-12T17:32:55.243Z"
}
```

### GET /readings/device/:deviceId/series?range=24h

Who: anyone logged in who can see the device. Readings grouped into time buckets for a chart.

| `range` | Span | Bucket |
|---|---|---|
| `30m` (default) | 30 minutes | 30 seconds |
| `24h` | 24 hours | 15 minutes |
| `7d` | 7 days | 2 hours |

```json
{
  "range": "24h",
  "points": [
    { "time": "2026-12-12T17:00:00.000Z", "pm25": 13.7, "pm10": 19.8, "temp": 27.3, "humidity": 65, "smoke": false },
    { "time": "2026-12-12T17:30:00.000Z", "pm25": 229.3, "pm10": 238.9, "temp": 28.6, "humidity": 66, "smoke": true }
  ]
}
```

`pm25` and `pm10` are the highest value in the bucket; `smoke` is true if any reading in the bucket was `smoke`. Buckets with no readings are left out.

Readings older than `READINGS_RETENTION_DAYS` (default 30) are deleted daily, except readings that a smoke log points to.

---

## Smoke logs

One smoke log is one smoke episode on one device, not one reading.

1. The first `smoke` reading opens a log with `status: detected` and sends `SMOKE_ALERT`.
2. More `smoke` readings from that device join the open log.
3. The first non-smoke reading sets `endedAt` and sends `SMOKE_LOG_UPDATED`.
4. Smoke again within 2 minutes reopens the same log, so a flickering sensor does not raise new alerts.
5. If nobody acknowledges within `ESCALATE_AFTER_MINUTES` (default 5), `escalatedAt` is set and `SMOKE_ESCALATED` goes to everyone at that customer.

Smoke log object:

```json
{
  "id": 43, "status": "acknowledged",
  "createdAt": "2026-12-12T17:32:50.186Z", "endedAt": null, "escalatedAt": null,
  "acknowledgedAt": "2026-12-12T17:32:57.244Z", "acknowledgedBy": { "id": 3, "fullName": "Trần Thị Giám" },
  "handledAt": null, "handledBy": null,
  "confidence": 0.9, "peakPm25": 229.3,
  "universityId": 1, "universityName": "Trường ĐH Mẫu",
  "device": {
    "id": 5, "deviceCode": "SCH-TOAA-3-WCNAM", "name": "WC nam", "location": "Toà A, tầng 3",
    "buildingId": 1, "buildingName": "Toà A", "floor": 3
  }
}
```

- `confidence`: model confidence of the reading that opened the log.
- `peakPm25`: highest PM2.5 during the episode.
- `acknowledgedBy`, `handledBy`: `null` until someone acts, or if that account was deleted.

### GET /smoke-logs

Who: anyone logged in. Supervisors only get logs in their zones. Newest first.

| Query | Default | Meaning |
|---|---|---|
| `active=true` | off | only logs still `detected` or `acknowledged` |
| `days` | all | only logs from the last N days (max 366) |
| `limit` | 50 | max 500 |
| `universityId` | | admin only |

### GET /smoke-logs/stats?days=30

Who: admin, manager.

```json
{
  "days": 30, "total": 25, "previousTotal": 0,
  "handled": 21, "falseAlarms": 3, "escalated": 3,
  "avgResponseSeconds": 201,
  "topPlaces": [
    { "deviceId": 5, "name": "WC nam", "location": "Toà A, tầng 3", "buildingName": "Toà A", "floor": 3, "count": 6 }
  ],
  "byHour": [1, 0, 0, 0, 0, 0, 0, 0, 0, 2, 5, 2, 1, 0, 0, 2, 4, 1, 0, 0, 2, 0, 0, 2]
}
```

- `previousTotal`: count in the `days` before that, for comparison.
- `avgResponseSeconds`: from the alert until someone acknowledged or closed it; `null` if none.
- `topPlaces`: up to 5 devices with the most logs.
- `byHour`: 24 counts, index = hour of day in `APP_TIMEZONE`.

### PATCH /smoke-logs/:id/handle

Who: manager, supervisor of the same customer. A supervisor may also take a log outside their zones, so anyone can step in after it is escalated. Admins cannot handle logs.

| Field | Type | Rules |
|---|---|---|
| `status` | string | required: `acknowledged`, `handled`, `false_alarm` |

| `status` | Meaning | Allowed from |
|---|---|---|
| `acknowledged` | "I am going to check" | `detected` only, so two people do not both go |
| `handled` | Checked and dealt with | `detected`, `acknowledged` |
| `false_alarm` | Not smoke, kept for retraining the model | `detected`, `acknowledged` |

`200` returns the updated smoke log and sends `SMOKE_LOG_UPDATED`. `409` when someone already acknowledged it (`Someone has already taken this smoke log`) or it is already closed (`This smoke log is already closed`).

---

## Realtime (WebSocket)

Connect to `ws://<host>/ws?token=<accessToken>`. A missing or expired token closes the socket with code `1008`; refresh the token and connect again. The server pings every 30 seconds and drops clients that do not answer.

On connect:

```json
{
  "type": "WELCOME",
  "message": "Đã kết nối kênh cảnh báo thời gian thực SmokeGuard",
  "user": { "id": 2, "role": "manager", "universityId": 1 },
  "timestamp": "2026-12-12T17:33:00.000Z"
}
```

Every event after that:

```json
{ "type": "SMOKE_ALERT", "data": { }, "timestamp": "2026-12-12T17:33:00.000Z" }
```

| `type` | `data` | Sent to |
|---|---|---|
| `SMOKE_ALERT` | `{ "smokeLog": { ... } }` | managers; supervisors of that floor who are on shift |
| `SMOKE_LOG_UPDATED` | `{ "smokeLog": { ... } }` | managers; supervisors of that floor |
| `SMOKE_ESCALATED` | `{ "smokeLog": { ... } }` | everyone at that customer |
| `READING` | `{ "deviceId", "pm25", "temp", "humidity", "prediction", "createdAt" }` | everyone at that customer |
| `DEVICE_STATUS` | `{ "deviceId", "connection", "lastSeenAt" }` | everyone at that customer, when a device's `connection` changes |

Admins get every event of every customer. Events never go to staff of another customer.

---

## Enums

| Name | Values |
|---|---|
| User `role` | `admin`, `manager`, `supervisor` |
| Customer `type` | `school`, `restaurant`, `hospital`, `office`, `other` |
| Device / gateway `status` | `active`, `inactive`, `maintenance` |
| Device `connection` | `online`, `offline` (no data for `OFFLINE_AFTER_SECONDS`), `gateway_offline` (its gateway is offline), `never` (never sent data), `inactive` (status is `inactive`) |
| Gateway `connection` | `online`, `offline`, `never`, `inactive` |
| Reading `prediction` | `normal`, `smoke`, `vape`, `spray` |
| Smoke log `status` | `detected`, `acknowledged`, `handled`, `false_alarm` |

### Settings (`.env`)

| Name | Default | Effect |
|---|---|---|
| `OFFLINE_AFTER_SECONDS` | 120 | when a device counts as offline |
| `ESCALATE_AFTER_MINUTES` | 5 | when an unacknowledged smoke log is escalated |
| `READINGS_RETENTION_DAYS` | 30 | how long readings are kept |
| `APP_TIMEZONE` | `Asia/Ho_Chi_Minh` | time zone for shifts and `byHour` |
