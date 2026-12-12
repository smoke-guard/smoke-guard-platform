import express from 'express';
import { SmokeLogController } from '../controllers/SmokeLogController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';
import { SmokeLogValidator } from '../validators/SmokeLogValidator.js';

const router = express.Router();
const controller = new SmokeLogController();

router.use(authenticateToken);

router.get('/', controller.getRecent);
router.patch('/:id/handle', SmokeLogValidator.validateUpdateStatus, controller.handle);

export default router;