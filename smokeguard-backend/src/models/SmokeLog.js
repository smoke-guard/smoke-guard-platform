export class SmokeLog {
  constructor({ id, device_id, reading_id, ended_at, status, acknowledged_by, acknowledged_at, handled_by, handled_at, escalated_at, created_at }) {
    this.id = id;
    this.deviceId = device_id;
    this.readingId = Number(reading_id);
    this.endedAt = ended_at;
    this.status = status;
    this.acknowledgedBy = acknowledged_by;
    this.acknowledgedAt = acknowledged_at;
    this.handledBy = handled_by;
    this.handledAt = handled_at;
    this.escalatedAt = escalated_at;
    this.createdAt = created_at;
  }
}
