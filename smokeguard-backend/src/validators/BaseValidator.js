export class BaseValidator {
  static validate(schema) {
    return (req, res, next) => {
      const { error, value } = schema.validate(req.body, {
        abortEarly: false,
        stripUnknown: true,
      });

      if (error) {
        return res.status(400).json({
          status: 400,
          message: error.details.map((d) => d.message).join('; '),
        });
      }

      req.body = value;
      next();
    };
  }
}