import { Router } from 'express';
import {
  createComment,
  deleteComment,
  listComments,
  updateComment,
} from '../controllers/commentController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  commentIssueParamsSchema,
  commentListQuerySchema,
  commentParamsSchema,
  createCommentSchema,
  updateCommentSchema,
} from '../validators/commentSchemas.js';

const router = Router();

router.use(requireAuth);
router.get(
  '/issues/:issueId/comments',
  validateParams(commentIssueParamsSchema),
  validateQuery(commentListQuerySchema),
  asyncHandler(listComments),
);
router.post(
  '/issues/:issueId/comments',
  validateParams(commentIssueParamsSchema),
  validateBody(createCommentSchema),
  asyncHandler(createComment),
);
router.patch(
  '/comments/:commentId',
  validateParams(commentParamsSchema),
  validateBody(updateCommentSchema),
  asyncHandler(updateComment),
);
router.delete(
  '/comments/:commentId',
  validateParams(commentParamsSchema),
  asyncHandler(deleteComment),
);

export default router;
