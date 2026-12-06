// Kiểm tra dữ liệu trường gửi lên; sai thì trả về { error }, đúng thì { data }
const parseUniversityInput = (body) => {
  const name = body.name?.trim();
  const code = body.code?.trim().toUpperCase(); // mã trường luôn viết hoa

  if (!name || !code) {
    return { error: "Thiếu tên trường hoặc mã trường" };
  }
  return { data: { name, code } };
};

module.exports = { parseUniversityInput };
