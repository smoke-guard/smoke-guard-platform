const { UNIVERSITY_ROLES } = require("../constants/roles");

const MIN_PASSWORD_LENGTH = 6;
const USERNAME_PATTERN = /^[a-z0-9_]{3,50}$/; // chữ thường, số, dấu gạch dưới, 3–50 ký tự

// Kiểm tra dữ liệu tạo tài khoản; sai thì trả về { error }, đúng thì { data }
const parseNewUserInput = (body) => {
  const username = body.username?.trim().toLowerCase();
  const fullName = body.fullName?.trim();
  const password = body.password;
  const role = body.role || "supervisor";
  const universityId = Number(body.universityId);

  if (!username || !fullName || !password || !body.universityId) {
    return { error: "Thiếu trường, tên đăng nhập, họ tên hoặc mật khẩu" };
  }
  if (!USERNAME_PATTERN.test(username)) {
    return {
      error: "Tên đăng nhập chỉ gồm chữ thường, số, dấu _ và dài 3–50 ký tự",
    };
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { error: `Mật khẩu phải có ít nhất ${MIN_PASSWORD_LENGTH} ký tự` };
  }
  if (!UNIVERSITY_ROLES.includes(role)) {
    return { error: "Chỉ tạo được tài khoản cán bộ quản lý hoặc giám thị" };
  }
  if (!Number.isInteger(universityId)) {
    return { error: "universityId phải là số" };
  }
  return { data: { universityId, username, fullName, password, role } };
};

module.exports = { parseNewUserInput };
