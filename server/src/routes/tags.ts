import { Router } from 'express';
import { optionalAuth } from '../middleware/auth';
import { tagController } from '../controllers/tagController';

const router = Router();

router.get('/popular', optionalAuth, tagController.getPopularTags);
router.get('/:tag', optionalAuth, tagController.getTagFeed);

export { router as tagRoutes };
