export class User {
  constructor({ id, university_id, username, email, full_name, role, shift_start, shift_end, zones, created_at }) {
    this.id = id;
    this.universityId = university_id;
    this.username = username;
    this.email = email;
    this.fullName = full_name;
    this.role = role;
    this.shiftStart = shift_start ?? null;
    this.shiftEnd = shift_end ?? null;
    this.zones = zones ?? [];
    this.createdAt = created_at;
  }
}
