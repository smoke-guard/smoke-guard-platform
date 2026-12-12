import express from 'express';
import { UniversityController } from '../controllers/UniversityController.js';
import { authenticateToken, authorizeRoles } from '../middlewares/authMiddleware.js';
import { UniversityValidator } from '../validators/UniversityValidator.js';

const router = express.Router();
const controller = new UniversityController();

router.use(authenticateToken);

router.get('/', controller.getAll);
router.get('/:id', controller.getById);
router.post('/', authorizeRoles('admin'), UniversityValidator.validateCreate, controller.create);
router.patch('/:id', authorizeRoles('admin'), UniversityValidator.validateUpdate, controller.update);
router.delete('/:id', authorizeRoles('admin'), controller.delete);

export default router;
