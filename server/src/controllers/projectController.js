import {
  addProjectMember,
  createProject,
  deleteOwnedProject,
  getAccessibleProject,
  listAccessibleProjects,
  listProjectMembers,
  removeProjectMember,
  updateOwnedProject,
  updateProjectMemberRole,
} from '../services/projectService.js';

export async function listProjects(request, response) {
  const result = await listAccessibleProjects(request.user.id, request.validatedQuery);
  response.status(200).json({
    success: true,
    data: result.projects,
    pagination: result.pagination,
  });
}

export async function createProjectHandler(request, response) {
  const project = await createProject(request.user.id, request.validatedBody);
  const populatedProject = await getAccessibleProject(request.user.id, project.id);
  response.status(201).json({
    success: true,
    message: 'Project created',
    data: { project: populatedProject },
  });
}

export async function getProject(request, response) {
  const project = await getAccessibleProject(request.user.id, request.params.projectId);
  response.status(200).json({ success: true, data: { project } });
}

export async function updateProject(request, response) {
  const project = await updateOwnedProject(
    request.user.id,
    request.params.projectId,
    request.validatedBody,
  );
  response.status(200).json({
    success: true,
    message: 'Project updated',
    data: { project },
  });
}

export async function deleteProject(request, response) {
  await deleteOwnedProject(request.user.id, request.params.projectId);
  response.status(200).json({
    success: true,
    message: 'Project deleted',
    data: null,
  });
}

export async function getProjectMembers(request, response) {
  const members = await listProjectMembers(request.user.id, request.params.projectId);
  response.status(200).json({ success: true, data: { members } });
}

export async function addMember(request, response) {
  const member = await addProjectMember(
    request.user.id,
    request.params.projectId,
    request.validatedBody,
  );
  response.status(201).json({
    success: true,
    message: 'Project member added',
    data: { member },
  });
}

export async function updateMemberRole(request, response) {
  const member = await updateProjectMemberRole(
    request.user.id,
    request.params.projectId,
    request.params.userId,
    request.validatedBody.role,
  );
  response.status(200).json({
    success: true,
    message: 'Project member role updated',
    data: { member },
  });
}

export async function removeMember(request, response) {
  await removeProjectMember(
    request.user.id,
    request.params.projectId,
    request.params.userId,
  );
  response.status(200).json({
    success: true,
    message: 'Project member removed and their issue assignments cleared',
    data: null,
  });
}
