import { api } from './api.js';

export async function getIssueComments(issueId, params = {}) {
  const response = await api.get(`/issues/${issueId}/comments`, { params });
  return response.data;
}

export async function addIssueComment(issueId, message) {
  const response = await api.post(`/issues/${issueId}/comments`, { message });
  return response.data.data.comment;
}

export async function updateIssueComment(commentId, message) {
  const response = await api.patch(`/comments/${commentId}`, { message });
  return response.data.data.comment;
}

export async function deleteIssueComment(commentId) {
  await api.delete(`/comments/${commentId}`);
}
