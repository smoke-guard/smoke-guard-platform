const bcrypt = require("bcryptjs");

const SALT_ROUNDS = 10; // độ "kỹ" khi băm mật khẩu

const hashPassword = (password) => bcrypt.hash(password, SALT_ROUNDS);

module.exports = { hashPassword };
