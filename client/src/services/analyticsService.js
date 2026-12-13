import { api } from './api.js';

export async function getDashboardStats(projectId) {
  const response = await api.get('/dashboard/stats', {
    params: projectId ? { projectId } : undefined,
  });
  return response.data.data;
}

export async function getDashboardActivity(params = {}) {
  const response = await api.get('/dashboard/activity', { params });
  return response.data;
}

export async function getProjectAnalytics(projectId) {
  const response = await api.get(`/projects/${projectId}/analytics`);
  return response.data.data;
}
