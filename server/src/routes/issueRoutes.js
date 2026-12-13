import { Router } from 'express';
import {
  assignIssueHandler,
  createIssueHandler,
  deleteIssueHandler,
  getIssueHandler,
  listApprovalsHandler,
  listIssuesHandler,
  listMyIssuesHandler,
  listMySubmissionsHandler,
  listSubmissionsHandler,
  listTestingQueueHandler,
  updateIssueHandler,
  updateIssueStatusHandler,
} from '../controllers/issueController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  approvalsQuerySchema,
  assignDeveloperSchema,
  assignIssueSchema,
  assignTesterSchema,
  createIssueSchema,
  issueListQuerySchema,
  issueParamsSchema,
  myIssuesQuerySchema,
  mySubmissionsQuerySchema,
  submissionsQuerySchema,
  testingQueueQuerySchema,
  updateIssueSchema,
  updateIssueStatusSchema,
} from '../validators/issueSchemas.js';

const router = Router();

router.use(requireAuth);
router.get('/my', validateQuery(myIssuesQuerySchema), asyncHandler(listMyIssuesHandler));
router.get(
  '/testing-queue',
  validateQuery(testingQueueQuerySchema),
  asyncHandler(listTestingQueueHandler),
);
router.get('/approvals', validateQuery(approvalsQuerySchema), asyncHandler(listApprovalsHandler));
router.get('/submissions', validateQuery(submissionsQuerySchema), asyncHandler(listSubmissionsHandler));
router.get('/my-submissions', validateQuery(mySubmissionsQuerySchema), asyncHandler(listMySubmissionsHandler));
router.get('/', validateQuery(issueListQuerySchema), asyncHandler(listIssuesHandler));
router.post('/', validateBody(createIssueSchema), asyncHandler(createIssueHandler));
router.patch(
  '/:issueId/assign',
  validateParams(issueParamsSchema),
  validateBody(assignIssueSchema),
  asyncHandler(assignIssueHandler),
);
router.patch(
  '/:issueId/assign-developer',
  validateParams(issueParamsSchema),
  validateBody(assignDeveloperSchema),
  asyncHandler(assignIssueHandler),
);
router.patch(
  '/:issueId/assign-tester',
  validateParams(issueParamsSchema),
  validateBody(assignTesterSchema),
  asyncHandler(assignIssueHandler),
);
router.patch(
  '/:issueId/status',
  validateParams(issueParamsSchema),
  validateBody(updateIssueStatusSchema),
  asyncHandler(updateIssueStatusHandler),
);
router.get('/:issueId', validateParams(issueParamsSchema), asyncHandler(getIssueHandler));
router.patch(
  '/:issueId',
  validateParams(issueParamsSchema),
  validateBody(updateIssueSchema),
  asyncHandler(updateIssueHandler),
);
router.delete('/:issueId', validateParams(issueParamsSchema), asyncHandler(deleteIssueHandler));

export default router;
