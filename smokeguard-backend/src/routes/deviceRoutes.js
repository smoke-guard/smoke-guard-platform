import express from 'express';
import { DeviceController } from '../controllers/DeviceController.js';
import { authenticateToken, authorizeRoles } from '../middlewares/authMiddleware.js';
import { DeviceValidator } from '../validators/DeviceValidator.js';

const router = express.Router();
const controller = new DeviceController();

router.use(authenticateToken);

router.get('/', controller.getAll);
router.get('/:id', controller.getById);
// Installing hardware is done by the SmokeGuard team, so only admins change devices.
router.post('/', authorizeRoles('admin'), DeviceValidator.validateCreate, controller.create);
router.patch('/:id', authorizeRoles('admin'), DeviceValidator.validateUpdate, controller.update);
router.delete('/:id', authorizeRoles('admin'), controller.delete);
router.post('/:id/rotate-key', authorizeRoles('admin'), controller.rotateKey);

export default router;
