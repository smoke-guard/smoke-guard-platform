import express from 'express';
import { GatewayController } from '../controllers/GatewayController.js';
import { authenticateToken, authorizeRoles } from '../middlewares/authMiddleware.js';
import { GatewayValidator } from '../validators/GatewayValidator.js';

const router = express.Router();
const controller = new GatewayController();

router.use(authenticateToken);

router.get('/', controller.getAll);
router.post('/', authorizeRoles('admin', 'manager'), GatewayValidator.validateCreate, controller.create);

export default router;