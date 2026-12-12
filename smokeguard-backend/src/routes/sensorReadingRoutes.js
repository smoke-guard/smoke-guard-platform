import express from 'express';
import { SensorReadingController } from '../controllers/SensorReadingController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';
import { authenticateHardwareKey } from '../middlewares/apiKeyMiddleware.js';
import { SensorReadingValidator } from '../validators/SensorReadingValidator.js';

const router = express.Router();
const controller = new SensorReadingController();

// Phần cứng (Gateway hoặc Node đơn lẻ) đẩy dữ liệu lên bằng x-api-key
router.post('/', authenticateHardwareKey, SensorReadingValidator.validateCreate, controller.create);

// Dashboard xem lịch sử đo của 1 thiết bị bằng JWT
router.get('/device/:deviceId', authenticateToken, controller.getLatestByDevice);
router.get('/device/:deviceId/series', authenticateToken, controller.getSeries);

export default router;