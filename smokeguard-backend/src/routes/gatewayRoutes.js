import express from 'express';
import { GatewayController } from '../controllers/GatewayController.js';
import { authenticateToken, authorizeRoles } from '../middlewares/authMiddleware.js';
import { GatewayValidator } from '../validators/GatewayValidator.js';

const router = express.Router();
const controller = new GatewayController();

router.use(authenticateToken);

router.get('/', controller.getAll);
router.post('/', authorizeRoles('admin'), GatewayValidator.validateCreate, controller.create);
router.patch('/:id', authorizeRoles('admin'), GatewayValidator.validateUpdate, controller.update);
router.delete('/:id', authorizeRoles('admin'), controller.delete);
router.post('/:id/rotate-key', authorizeRoles('admin'), controller.rotateKey);

export default router;
