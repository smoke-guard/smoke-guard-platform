export const errorHandler = (err, req, res, next) => {
  console.error('Server Error:', err);

  // Lỗi nghiệp vụ có gắn statusCode từ Service
  if (err.statusCode) {
    return res.status(err.statusCode).json({
      status: err.statusCode,
      message: err.message,
    });
  }

  // Một số mã lỗi phổ biến từ PostgreSQL
  if (err.code === '23505') {
    return res.status(409).json({
      status: 409,
      message: 'Dữ liệu đã tồn tại (trùng khóa duy nhất)',
    });
  }

  if (err.code === '23503' || err.code === '23514') {
    return res.status(400).json({
      status: 400,
      message: 'Dữ liệu không hợp lệ hoặc vi phạm ràng buộc cơ sở dữ liệu',
    });
  }

  return res.status(500).json({
    status: 500,
    message: err.message || 'Lỗi hệ thống nội bộ',
  });
};