export class Device {
  constructor({
    id, university_id, gateway_id, building_id, floor, device_code, name, location, status,
    firmware_version, rssi, last_seen_at, created_at,
  }) {
    this.id = id;
    this.universityId = university_id;
    this.gatewayId = gateway_id;
    this.buildingId = building_id;
    this.floor = floor;
    this.deviceCode = device_code;
    this.name = name;
    this.location = location;
    this.status = status;
    this.firmwareVersion = firmware_version;
    this.rssi = rssi;
    this.lastSeenAt = last_seen_at;
    this.createdAt = created_at;
  }
}
