export class Device {
  constructor({ id, university_id, gateway_id, device_code, name, location, status, last_seen_at, created_at }) {
    this.id = id;
    this.universityId = university_id;
    this.gatewayId = gateway_id;
    this.deviceCode = device_code;
    this.name = name;
    this.location = location;
    this.status = status;
    this.lastSeenAt = last_seen_at;
    this.createdAt = created_at;
  }
}