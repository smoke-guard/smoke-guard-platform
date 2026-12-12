const UNIQUE_MESSAGES = {
  universities_code_key: 'University code already exists',
  users_username_key: 'Username already exists',
  users_email_key: 'Email already exists',
  gateways_gateway_code_key: 'Gateway code already exists',
  devices_device_code_key: 'Device code already exists',
};

export const toHttpError = (err) => {
  // Checked first because the JSON parser error also carries a statusCode.
  if (err.type === 'entity.parse.failed') {
    return { status: 400, message: 'Invalid JSON body' };
  }

  // Lỗi nghiệp vụ có gắn statusCode từ Service
  if (err.statusCode) {
    return { status: err.statusCode, message: err.message };
  }

  // Một số mã lỗi phổ biến từ PostgreSQL
  switch (err.code) {
    case '23505':
      return { status: 409, message: UNIQUE_MESSAGES[err.constraint] || 'Dữ liệu đã tồn tại (trùng khóa duy nhất)' };
    case '23503':
      return { status: 409, message: 'Record is still referenced by other data' };
    case '23514':
      return { status: 400, message: 'Dữ liệu không hợp lệ hoặc vi phạm ràng buộc cơ sở dữ liệu' };
    case '22P02':
      return { status: 400, message: 'Invalid input value' };
    default:
      return { status: 500, message: 'Lỗi hệ thống nội bộ' };
  }
};

export const notFound = (req, res) => {
  res.status(404).json({ status: 404, message: 'Route not found' });
};

// Express only treats a middleware as an error handler when it has 4 parameters.
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  const { status, message } = toHttpError(err);
  if (status === 500) console.error(err);
  res.status(status).json({ status, message });
};
