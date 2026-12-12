import express from 'express';
import { BuildingController } from '../controllers/BuildingController.js';
import { authenticateToken, authorizeRoles } from '../middlewares/authMiddleware.js';
import { BuildingValidator } from '../validators/BuildingValidator.js';

const router = express.Router();
const controller = new BuildingController();

router.use(authenticateToken);

router.get('/', controller.getAll);
router.post('/', authorizeRoles('admin'), BuildingValidator.validateCreate, controller.create);
router.patch('/:id', authorizeRoles('admin'), BuildingValidator.validateUpdate, controller.update);
router.delete('/:id', authorizeRoles('admin'), controller.delete);

export default router;
