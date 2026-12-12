import { settings } from '../config/settings.js';

const isStale = (lastSeenAt, now) =>
  !lastSeenAt || now - new Date(lastSeenAt).getTime() > settings.offlineAfterSeconds * 1000;

// online | offline | gateway_offline | never | inactive
export const connectionOf = (device, gatewayLastSeenAt, now = Date.now()) => {
  if (device.status === 'inactive') return 'inactive';
  if (device.gatewayId && isStale(gatewayLastSeenAt, now)) return 'gateway_offline';
  if (!device.lastSeenAt) return 'never';
  return isStale(device.lastSeenAt, now) ? 'offline' : 'online';
};

export const gatewayConnectionOf = (gateway, now = Date.now()) => {
  if (gateway.status === 'inactive') return 'inactive';
  if (!gateway.lastSeenAt) return 'never';
  return isStale(gateway.lastSeenAt, now) ? 'offline' : 'online';
};
