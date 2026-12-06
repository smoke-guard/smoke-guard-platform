// Vai trò tài khoản: giá trị lưu trong database → tên hiển thị
const ROLES = {
  admin: "Quản trị hệ thống",
  manager: "Cán bộ quản lý",
  supervisor: "Giám thị",
};

// Vai trò thuộc về một trường, được tạo từ giao diện và API (admin chỉ tạo bằng lệnh)
const UNIVERSITY_ROLES = ["manager", "supervisor"];

module.exports = { ROLES, UNIVERSITY_ROLES };
