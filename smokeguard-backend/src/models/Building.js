export class Building {
  constructor({ id, university_id, name, floors, created_at }) {
    this.id = id;
    this.universityId = university_id;
    this.name = name;
    this.floors = floors;
    this.createdAt = created_at;
  }
}
