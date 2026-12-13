import { api } from './api.js';

export async function getIssueTestCases(issueId) {
  const response = await api.get(`/issues/${issueId}/test-cases`);
  return response.data.data;
}

export async function createTestCase(issueId, details) {
  const response = await api.post(`/issues/${issueId}/test-cases`, details);
  return response.data.data.testCase;
}

export async function updateTestCase(testCaseId, details) {
  const response = await api.patch(`/test-cases/${testCaseId}`, details);
  return response.data.data.testCase;
}

export async function executeTestCase(testCaseId, payload) {
  const response = await api.post(`/test-cases/${testCaseId}/execute`, payload);
  return response.data.data;
}

export async function deleteTestCase(testCaseId) {
  await api.delete(`/test-cases/${testCaseId}`);
}

export async function getMyTestCases(params = {}) {
  const response = await api.get('/test-cases/my', { params });
  return response.data;
}

export async function getTestHistory(params = {}) {
  const response = await api.get('/test-cases/history', { params });
  return response.data;
}
