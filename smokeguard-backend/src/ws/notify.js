// Who hears what:
// - SMOKE_ALERT: supervisors only for their own floors and only during their shift.
// - SMOKE_LOG_UPDATED: supervisors of those floors at any time, so open screens stay correct.
// - SMOKE_ESCALATED: everyone at that customer, because nobody in the zone acknowledged it.
const AUDIENCE = {
  SMOKE_ALERT: { byPlace: true, onShiftOnly: true },
  SMOKE_LOG_UPDATED: { byPlace: true, onShiftOnly: false },
  SMOKE_ESCALATED: { byPlace: false, onShiftOnly: false },
};

export const notifySmokeLog = (realtime, type, smokeLog) => {
  if (!realtime || !smokeLog) return;
  const { byPlace, onShiftOnly } = AUDIENCE[type];
  const place = byPlace ? { buildingId: smokeLog.device.buildingId, floor: smokeLog.device.floor } : null;
  realtime.broadcast(smokeLog.universityId, type, { smokeLog }, { place, onShiftOnly });
};
