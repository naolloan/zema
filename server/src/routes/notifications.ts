import { Router } from 'express';
import { userController } from '../controllers/userController';
import { authenticateToken } from '../middleware/auth';

const router = Router();

router.get('/', authenticateToken, userController.getMyNotifications);
router.post('/read', authenticateToken, userController.markNotificationsRead);
router.post('/:notificationId/read', authenticateToken, userController.markNotificationReadState);

export { router as notificationRoutes };
