import express from 'express';
import { UserController } from '../controllers/UserController.js';
import { authenticateToken, authorizeRoles } from '../middlewares/authMiddleware.js';
import { UserValidator } from '../validators/UserValidator.js';

const router = express.Router();
const controller = new UserController();

router.use(authenticateToken);

// Every role needs its own zones and shift, so /me sits before the role check.
router.get('/me', controller.getMe);

router.use(authorizeRoles('admin', 'manager'));

router.get('/', controller.getAll);
router.get('/:id', controller.getById);
router.post('/', UserValidator.validateCreate, controller.create);
router.patch('/:id', UserValidator.validateUpdate, controller.update);
router.delete('/:id', controller.delete);

export default router;
