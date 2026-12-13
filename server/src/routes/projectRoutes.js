import { Router } from 'express';
import {
  addMember,
  createProjectHandler,
  deleteProject,
  getProject,
  getProjectMembers,
  listProjects,
  removeMember,
  updateMemberRole,
  updateProject,
} from '../controllers/projectController.js';
import { projectAnalytics } from '../controllers/analyticsController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  addMemberSchema,
  createProjectSchema,
  memberParamsSchema,
  projectListQuerySchema,
  projectParamsSchema,
  updateMemberRoleSchema,
  updateProjectSchema,
} from '../validators/projectSchemas.js';

const router = Router();

router.use(requireAuth);
router.get('/', validateQuery(projectListQuerySchema), asyncHandler(listProjects));
router.post('/', validateBody(createProjectSchema), asyncHandler(createProjectHandler));
router.get('/:projectId/members', validateParams(projectParamsSchema), asyncHandler(getProjectMembers));
router.get('/:projectId/analytics', validateParams(projectParamsSchema), asyncHandler(projectAnalytics));
router.post(
  '/:projectId/members',
  validateParams(projectParamsSchema),
  validateBody(addMemberSchema),
  asyncHandler(addMember),
);
router.patch(
  '/:projectId/members/:userId',
  validateParams(memberParamsSchema),
  validateBody(updateMemberRoleSchema),
  asyncHandler(updateMemberRole),
);
router.delete('/:projectId/members/:userId', validateParams(memberParamsSchema), asyncHandler(removeMember));
router.get('/:projectId', validateParams(projectParamsSchema), asyncHandler(getProject));
router.patch(
  '/:projectId',
  validateParams(projectParamsSchema),
  validateBody(updateProjectSchema),
  asyncHandler(updateProject),
);
router.delete('/:projectId', validateParams(projectParamsSchema), asyncHandler(deleteProject));

export default router;
