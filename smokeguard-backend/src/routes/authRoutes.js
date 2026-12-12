import express from 'express';
import { AuthController } from '../controllers/AuthController.js';
import { AuthValidator } from '../validators/AuthValidator.js';

const router = express.Router();
const controller = new AuthController();

// No public register route: accounts are created by an admin or manager via /api/users.
router.post('/login', AuthValidator.validateLogin, controller.login);
router.post('/token', AuthValidator.validateRefreshToken, controller.refreshToken);
router.delete('/logout', AuthValidator.validateRefreshToken, controller.logout);

export default router;
