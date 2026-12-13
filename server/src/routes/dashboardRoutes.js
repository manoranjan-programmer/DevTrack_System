import { Router } from 'express';
import { dashboardActivity, dashboardStats } from '../controllers/analyticsController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validateQuery } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { activityQuerySchema, statsQuerySchema } from '../validators/analyticsSchemas.js';

const router = Router();

router.use(requireAuth);
router.get('/stats', validateQuery(statsQuerySchema), asyncHandler(dashboardStats));
router.get('/activity', validateQuery(activityQuerySchema), asyncHandler(dashboardActivity));

export default router;
