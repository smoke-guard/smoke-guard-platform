export class BaseController {
  sendSuccess(res, data, message = 'Thành công', statusCode = 200) {
    return res.status(statusCode).json({
      status: statusCode,
      message,
      data,
    });
  }

  sendCreated(res, data, message = 'Tạo mới thành công') {
    return res.status(201).json({ status: 201, message, data });
  }
}