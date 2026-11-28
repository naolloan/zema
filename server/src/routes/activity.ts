import { Router } from 'express';
import { activityController } from '../controllers/activityController';
import { authenticateToken } from '../middleware/auth';

const router = Router();

router.get('/feed', authenticateToken, activityController.getFeed);

export { router as activityRoutes };
