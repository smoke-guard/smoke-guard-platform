export class University {
  constructor({ id, name, code, type, address, created_at, updated_at }) {
    this.id = id;
    this.name = name;
    this.code = code;
    this.type = type;
    this.address = address;
    this.createdAt = created_at;
    this.updatedAt = updated_at;
  }
}
