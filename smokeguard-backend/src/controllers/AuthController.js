import { BaseController } from './BaseController.js';
import { AuthService } from '../services/AuthService.js';

export class AuthController extends BaseController {
  constructor() {
    super();
    this.authService = new AuthService();
  }

  login = async (req, res, next) => {
    try {
      const data = await this.authService.login(req.body);
      return this.sendSuccess(res, data, 'Đăng nhập thành công');
    } catch (error) {
      next(error);
    }
  };

  refreshToken = async (req, res, next) => {
    try {
      const data = await this.authService.refreshAccessToken(req.body.token);
      return this.sendSuccess(res, data, 'Làm mới token thành công');
    } catch (error) {
      next(error);
    }
  };

  logout = async (req, res, next) => {
    try {
      await this.authService.logout(req.body.token);
      return res.sendStatus(204);
    } catch (error) {
      next(error);
    }
  };
}
