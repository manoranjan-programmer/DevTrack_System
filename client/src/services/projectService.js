import { api } from './api.js';

export async function getProjects(params = {}) {
  const response = await api.get('/projects', { params });
  return response.data;
}

export async function getAllProjects() {
  const firstPage = await getProjects({ page: 1, limit: 50 });
  const projects = [...firstPage.data];
  for (let page = 2; page <= firstPage.pagination.pages; page += 1) {
    const response = await getProjects({ page, limit: 50 });
    projects.push(...response.data);
  }
  return { ...firstPage, data: projects };
}

export async function getProject(projectId) {
  const response = await api.get(`/projects/${projectId}`);
  return response.data.data.project;
}

export async function createProject(details) {
  const response = await api.post('/projects', details);
  return response.data.data.project;
}

export async function updateProject(projectId, details) {
  const response = await api.patch(`/projects/${projectId}`, details);
  return response.data.data.project;
}

export async function deleteProject(projectId) {
  await api.delete(`/projects/${projectId}`);
}

export async function getProjectMembers(projectId) {
  const response = await api.get(`/projects/${projectId}/members`);
  return response.data.data.members;
}

export async function addProjectMember(projectId, email, role = 'developer') {
  const response = await api.post(`/projects/${projectId}/members`, { email, role });
  return response.data.data.member;
}

export async function updateProjectMemberRole(projectId, userId, role) {
  const response = await api.patch(`/projects/${projectId}/members/${userId}`, { role });
  return response.data.data.member;
}

export async function removeProjectMember(projectId, userId) {
  await api.delete(`/projects/${projectId}/members/${userId}`);
}
