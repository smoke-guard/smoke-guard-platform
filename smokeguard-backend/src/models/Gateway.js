export class Gateway {
  constructor({ id, university_id, building_id, floor, gateway_code, name, location, status, last_seen_at, created_at }) {
    this.id = id;
    this.universityId = university_id;
    this.buildingId = building_id;
    this.floor = floor;
    this.gatewayCode = gateway_code;
    this.name = name;
    this.location = location;
    this.status = status;
    this.lastSeenAt = last_seen_at;
    this.createdAt = created_at;
  }
}
