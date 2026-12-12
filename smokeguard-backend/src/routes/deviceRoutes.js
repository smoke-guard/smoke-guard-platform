import express from 'express';
import { DeviceController } from '../controllers/DeviceController.js';
import { authenticateToken, authorizeRoles } from '../middlewares/authMiddleware.js';
import { DeviceValidator } from '../validators/DeviceValidator.js';

const router = express.Router();
const controller = new DeviceController();

router.use(authenticateToken);

router.get('/', controller.getAll);
router.get('/:id', controller.getById);
router.post('/', authorizeRoles('admin', 'manager'), DeviceValidator.validateCreate, controller.create);
router.patch('/:id', authorizeRoles('admin', 'manager'), DeviceValidator.validateUpdate, controller.update);
router.delete('/:id', authorizeRoles('admin', 'manager'), controller.delete);
export default router;