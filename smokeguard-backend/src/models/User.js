export class User {
  constructor({ id, university_id, username, email, full_name, role, created_at }) {
    this.id = id;
    this.universityId = university_id;
    this.username = username;
    this.email = email;
    this.fullName = full_name;
    this.role = role;
    this.createdAt = created_at;
  }
}