# SmokeGuard backend

Node.js + Express + PostgreSQL.

## Run

```bash
npm install
copy .env.example .env
docker compose up -d
npm run seed-demo -- demo1234
npm run dev
```

Open http://localhost:5000

Open another terminal and run fake sensors:

```bash
npm run simulate
```

Test smoke alert:

```bash
npm run simulate -- --smoke SCH-TOAA-1-WCNAM
```

If the database has errors, reset it:

```bash
docker compose down -v
docker compose up -d
```

## Demo accounts

Password: `demo1234`

| Email                   | Role                      |
| ----------------------- | ------------------------- |
| admin@example.com       | Admin                     |
| manager@example.com     | School manager            |
| sup_allday@example.com  | Supervisor (all day)      |
| sup_morning@example.com | Supervisor (6:00 - 14:00) |
| res_manager@example.com | Restaurant manager        |

## Roles

- Admin: adds customers and devices
- Manager: sees all alerts, adds supervisors
- Supervisor: gets alerts for their floors during their shift

## Docs

- `docs/API.md`: API
- `docs/HARDWARE.md`: for gateways and sensor nodes

Do not commit `.env` and `demo-keys.json`.
