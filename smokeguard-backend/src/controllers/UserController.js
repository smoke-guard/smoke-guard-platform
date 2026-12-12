import { BaseController } from './BaseController.js';
import { UserService } from '../services/UserService.js';

export class UserController extends BaseController {
  constructor() {
    super();
    this.userService = new UserService();
  }

  getAll = async (req, res, next) => {
    try {
      const users = await this.userService.getAll(req.user);
      return this.sendSuccess(res, users, 'Users retrieved');
    } catch (error) {
      next(error);
    }
  };

  getById = async (req, res, next) => {
    try {
      const user = await this.userService.getById(Number(req.params.id), req.user);
      return this.sendSuccess(res, user, 'User retrieved');
    } catch (error) {
      next(error);
    }
  };

  create = async (req, res, next) => {
    try {
      const user = await this.userService.create(req.body, req.user);
      return this.sendCreated(res, user, 'User created');
    } catch (error) {
      next(error);
    }
  };

  getMe = async (req, res, next) => {
    try {
      const user = await this.userService.getMe(req.user);
      return this.sendSuccess(res, user, 'User retrieved');
    } catch (error) {
      next(error);
    }
  };

  update = async (req, res, next) => {
    try {
      const user = await this.userService.update(Number(req.params.id), req.body, req.user);
      req.app.locals.realtime?.refreshUser(user.id);
      return this.sendSuccess(res, user, 'User updated');
    } catch (error) {
      next(error);
    }
  };

  delete = async (req, res, next) => {
    try {
      await this.userService.delete(Number(req.params.id), req.user);
      return res.sendStatus(204);
    } catch (error) {
      next(error);
    }
  };
}
