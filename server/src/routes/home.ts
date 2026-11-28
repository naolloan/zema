import { Router } from 'express';
import { homeController } from '../controllers/homeController';
import { authenticateToken } from '../middleware/auth';

const router = Router();

router.get('/', homeController.getHome);
router.get('/dashboard', authenticateToken, homeController.getDashboard);

export { router as homeRoutes };
