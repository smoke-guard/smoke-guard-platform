// Mã lỗi PostgreSQL hay gặp
const PG_ERROR = {
  UNIQUE_VIOLATION: "23505", // trùng giá trị ở cột UNIQUE
  FOREIGN_KEY_VIOLATION: "23503", // khoá ngoại trỏ tới dòng không tồn tại, hoặc dòng đang bị trỏ tới
};

module.exports = PG_ERROR;
