// The backend serves this app itself. Dev servers such as Live Server run on their own port, so they call port 5000.
const DEV_SERVER_PORTS = ['5500', '5501', '5173', '3000', '8080'];
const onDevServer = location.protocol === 'file:' || DEV_SERVER_PORTS.includes(location.port);
const apiOrigin = onDevServer ? `http://${location.hostname || 'localhost'}:5000` : location.origin;

export const API_BASE = `${apiOrigin}/api`;
export const WS_URL = `${apiOrigin.replace(/^http/, 'ws')}/ws`;

// Must match ESCALATE_AFTER_MINUTES on the server; only used in help text.
export const ESCALATE_AFTER_MINUTES = 5;
