// Tạo tài khoản admin từ dòng lệnh (admin không tạo được qua API hay giao diện)
// Cách dùng: npm run create-admin -- <username> "<Họ tên>" <mật khẩu>
require("dotenv").config();

const pool = require("../src/db");
const { hashPassword } = require("../src/utils/password");
const PG_ERROR = require("../src/constants/pgErrorCodes");

const [rawUsername, rawFullName, password] = process.argv.slice(2);

const main = async () => {
  const username = rawUsername?.trim().toLowerCase();
  const fullName = rawFullName?.trim();

  if (!username || !fullName || !password) {
    console.log(
      'Cách dùng: npm run create-admin -- <username> "<Họ tên>" <mật khẩu>',
    );
    process.exitCode = 1;
    return;
  }
  if (password.length < 6) {
    console.log("Mật khẩu phải có ít nhất 6 ký tự");
    process.exitCode = 1;
    return;
  }

  try {
    const passwordHash = await hashPassword(password);
    await pool.query(
      `INSERT INTO users (university_id, username, full_name, password_hash, role)
       VALUES (NULL, $1, $2, $3, 'admin')`,
      [username, fullName, passwordHash],
    );
    console.log(`Đã tạo tài khoản admin "${username}"`);
  } catch (err) {
    if (err.code === PG_ERROR.UNIQUE_VIOLATION) {
      console.log("Tên đăng nhập đã tồn tại");
    } else {
      console.error(err);
    }
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
};

main();
