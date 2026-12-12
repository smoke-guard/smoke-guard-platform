import { settings } from '../config/settings.js';

export const currentHour = (date = new Date()) =>
  Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: settings.timeZone }).format(date));

// A shift like 22 -> 6 runs past midnight.
export const isOnShift = ({ shiftStart, shiftEnd }, date = new Date()) => {
  if (shiftStart === null || shiftEnd === null || shiftStart === shiftEnd) return true;
  const hour = currentHour(date);
  return shiftStart < shiftEnd
    ? hour >= shiftStart && hour < shiftEnd
    : hour >= shiftStart || hour < shiftEnd;
};

export const coversPlace = ({ zones }, { buildingId, floor }) =>
  zones.length === 0 || zones.some((zone) => zone.buildingId === buildingId && zone.floor === floor);
