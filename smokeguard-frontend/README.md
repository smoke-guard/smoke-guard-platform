# SmokeGuard web app

The website staff use to see smoke alerts. Plain HTML, CSS and JavaScript, no build step.

## How to run

Start the backend first (see `../smokeguard-backend/README.md`), then open http://localhost:5000.

You can also open `index.html` with Live Server. It still talks to the backend on port 5000.

Demo accounts are in the backend README.

## Files

| File | What it does |
|---|---|
| `index.html` | the page and the icons |
| `css/style.css` | all styles, light and dark |
| `js/main.js` | starts the app, pages, buttons and forms |
| `js/pages.js` | the pages for each role |
| `js/views.js` | parts used on many pages: floors, device panel, chart |
| `js/api.js` | calls the API and keeps the login |
| `js/realtime.js` | WebSocket for live alerts, reconnects by itself |
| `js/store.js` | the data on screen |
| `js/alarm.js` | alert sound and notifications |
| `js/theme.js` | light / dark button |
| `js/format.js` | dates, times and text helpers |
| `js/config.js` | backend address |

## What each role sees

- **Supervisor**: alerts on their floors, their floors, history.
- **Manager**: all floors, alerts with stats and CSV export, devices, supervisors.
- **Admin**: all customers, buildings, gateways, devices and accounts.

The text on screen is in Vietnamese because the users are Vietnamese.
