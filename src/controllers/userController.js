const userStore = require("../data/userStore");
const { parseNewUserInput } = require("../validators/userValidator");
const { hashPassword } = require("../utils/password");
const PG_ERROR = require("../constants/pgErrorCodes");

// GET /users
const listUsers = async (req, res) => {
  try {
    res.json(await userStore.getAllUsers());
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Lỗi server khi lấy danh sách tài khoản" });
  }
};

// GET /users/:id
const getUser = async (req, res) => {
  try {
    const user = await userStore.getUserById(Number(req.params.id));
    if (!user) {
      return res.status(404).json({ message: "Không tìm thấy tài khoản" });
    }
    res.json(user);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Lỗi server khi lấy tài khoản" });
  }
};

// POST /users
const createUser = async (req, res) => {
  const { data, error } = parseNewUserInput(req.body);
  if (error) {
    return res.status(400).json({ message: error });
  }

  try {
    const passwordHash = await bcrypt.hash(data.password, SALT_ROUNDS);
    const user = await userStore.createUser({ ...data, passwordHash });
    res.status(201).json(user);
  } catch (err) {
    if (err.code === UNIQUE_VIOLATION) {
      return res.status(409).json({ message: "Tên đăng nhập đã tồn tại" });
    }
    if (err.code === FOREIGN_KEY_VIOLATION) {
      return res
        .status(400)
        .json({ message: "Trường (universityId) không tồn tại" });
    }
    console.error(err);
    res.status(500).json({ message: "Lỗi server khi tạo tài khoản" });
  }
};

// DELETE /users/:id
const deleteUser = async (req, res) => {
  try {
    const isDeleted = await userStore.deleteUser(Number(req.params.id));
    if (!isDeleted) {
      return res.status(404).json({ message: "Không tìm thấy tài khoản" });
    }
    res.status(204).end();
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Lỗi server khi xoá tài khoản" });
  }
};

module.exports = { listUsers, getUser, createUser, deleteUser };
