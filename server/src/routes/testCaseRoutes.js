import { Router } from 'express';
import {
  createIssueTestCaseHandler,
  deleteTestCaseHandler,
  executeTestCaseHandler,
  listIssueTestCasesHandler,
  listMyTestCasesHandler,
  listTestHistoryHandler,
  updateTestCaseHandler,
} from '../controllers/testCaseController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { issueParamsSchema } from '../validators/issueSchemas.js';
import {
  createTestCaseSchema,
  executeTestCaseSchema,
  testCaseListQuerySchema,
  testCaseParamsSchema,
  updateTestCaseSchema,
} from '../validators/testCaseSchemas.js';

const router = Router();

router.use(requireAuth);
router.get('/test-cases/my', validateQuery(testCaseListQuerySchema), asyncHandler(listMyTestCasesHandler));
router.get('/test-cases/history', validateQuery(testCaseListQuerySchema), asyncHandler(listTestHistoryHandler));
router.get(
  '/issues/:issueId/test-cases',
  validateParams(issueParamsSchema),
  asyncHandler(listIssueTestCasesHandler),
);
router.post(
  '/issues/:issueId/test-cases',
  validateParams(issueParamsSchema),
  validateBody(createTestCaseSchema),
  asyncHandler(createIssueTestCaseHandler),
);
router.patch(
  '/test-cases/:testCaseId',
  validateParams(testCaseParamsSchema),
  validateBody(updateTestCaseSchema),
  asyncHandler(updateTestCaseHandler),
);
router.post(
  '/test-cases/:testCaseId/execute',
  validateParams(testCaseParamsSchema),
  validateBody(executeTestCaseSchema),
  asyncHandler(executeTestCaseHandler),
);
router.delete(
  '/test-cases/:testCaseId',
  validateParams(testCaseParamsSchema),
  asyncHandler(deleteTestCaseHandler),
);

export default router;
