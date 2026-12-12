export class SmokeLog {
  constructor({id, reading_id, ended_at, status, handled_by, handled_at, created_at,}) {
    this.id = id;
    this.readingId = Number(reading_id);
    this.endedAt = ended_at;
    this.status = status;
    this.handledBy = handled_by;
    this.handledAt = handled_at;
    this.createdAt = created_at;
  }
}