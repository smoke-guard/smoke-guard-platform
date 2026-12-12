import express from 'express';
import { SmokeLogController } from '../controllers/SmokeLogController.js';
import { authenticateToken, authorizeRoles } from '../middlewares/authMiddleware.js';
import { SmokeLogValidator } from '../validators/SmokeLogValidator.js';

const router = express.Router();
const controller = new SmokeLogController();

router.use(authenticateToken);

router.get('/', controller.getRecent);
router.get('/stats', authorizeRoles('admin', 'manager'), controller.getStats);
// Admins only watch; each customer's own staff handle their alerts.
router.patch('/:id/handle', authorizeRoles('manager', 'supervisor'), SmokeLogValidator.validateUpdateStatus, controller.handle);

export default router;
