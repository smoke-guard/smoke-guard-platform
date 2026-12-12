import express from 'express';
import { AuthController } from '../controllers/AuthController.js';
import { AuthValidator } from '../validators/AuthValidator.js';

const router = express.Router();
const controller = new AuthController();

router.post('/register', AuthValidator.validateRegister, controller.register);
router.post('/login', AuthValidator.validateLogin, controller.login);
router.post('/token', AuthValidator.validateRefreshToken, controller.refreshToken);
router.delete('/logout', AuthValidator.validateRefreshToken, controller.logout);

export default router;