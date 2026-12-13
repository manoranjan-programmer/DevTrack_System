import { Router } from 'express';
import {
  listNotificationsHandler,
  markAllNotificationsReadHandler,
  markNotificationReadHandler,
} from '../controllers/notificationController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validateParams, validateQuery } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  notificationListQuerySchema,
  notificationParamsSchema,
} from '../validators/notificationSchemas.js';

const router = Router();

router.use(requireAuth);
router.get('/', validateQuery(notificationListQuerySchema), asyncHandler(listNotificationsHandler));
router.patch('/read-all', asyncHandler(markAllNotificationsReadHandler));
router.patch(
  '/:notificationId/read',
  validateParams(notificationParamsSchema),
  asyncHandler(markNotificationReadHandler),
);

export default router;
