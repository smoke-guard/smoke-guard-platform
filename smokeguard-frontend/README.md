# SmokeGuard web app

Plain HTML, CSS and ES modules. No build step.

## Run

Start the backend (see `../smokeguard-backend/README.md`), then open http://localhost:5000. The backend serves this folder.

Opening `index.html` with Live Server (port 5500) also works; the app then calls the API on port 5000.

For a quick demo:

```bash
cd ../smokeguard-backend
npm run seed-demo -- <password>
npm run simulate
npm run simulate -- --smoke SCH-TOAA-3-WCNAM
```

Sign in as `demo_manager@example.com`, `demo_sup_night@example.com` (or another seeded account) with that password.

## Files

| File | What it does |
|---|---|
| `js/api.js` | Calls the API, keeps the tokens, refreshes the access token when it expires |
| `js/realtime.js` | WebSocket that reconnects on its own |
| `js/store.js` | Loaded data and how realtime events change it |
| `js/pages.js` | One function per page, by role |
| `js/views.js` | Pieces shared by pages: floor list, device panel, chart, alert cards |
| `js/main.js` | Start-up, routing, clicks and forms |
| `js/alarm.js` | Sound and browser notifications |

## What each role sees

- Supervisor: open alerts in their floors, their floors, history. Gets sound only during their shift.
- Manager: every floor of the site, alerts with stats and CSV export, devices, supervisors with their floors and shifts.
- Admin: every customer, buildings, gateways, devices and API keys, manager accounts. Admins watch alerts but do not handle them.

UI text is Vietnamese because the people using it are Vietnamese staff.
