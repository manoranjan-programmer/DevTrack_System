import { api } from './api.js';

export async function getIssues(params = {}) {
  const response = await api.get('/issues', { params });
  return response.data;
}

export async function getAllIssues() {
  const firstPage = await getIssues({ page: 1, limit: 50 });
  const issues = [...firstPage.data];
  for (let page = 2; page <= firstPage.pagination.pages; page += 1) {
    const response = await getIssues({ page, limit: 50 });
    issues.push(...response.data);
  }
  return { ...firstPage, data: issues };
}

export async function getMyIssues(params = {}) {
  const response = await api.get('/issues/my', { params });
  return response.data;
}

export async function getTestingQueue(params = {}) {
  const response = await api.get('/issues/testing-queue', { params });
  return response.data;
}

export async function getManagerApprovals(params = {}) {
  const response = await api.get('/issues/approvals', { params });
  return response.data;
}

export async function getManagerSubmissions(params = {}) {
  const response = await api.get('/issues/submissions', { params });
  return response.data;
}

export async function getMySubmissions(params = {}) {
  const response = await api.get('/issues/my-submissions', { params });
  return response.data;
}

export async function getIssue(issueId) {
  const response = await api.get(`/issues/${issueId}`);
  return response.data.data.issue;
}

export async function createIssue(details) {
  const response = await api.post('/issues', details);
  return response.data.data.issue;
}

export async function updateIssue(issueId, details) {
  const response = await api.patch(`/issues/${issueId}`, details);
  return response.data.data.issue;
}

export async function assignIssue(issueId, payload) {
  const body =
    typeof payload === 'string' || payload === null
      ? { assignedDeveloper: payload }
      : payload;
  const response = await api.patch(`/issues/${issueId}/assign`, body);
  return response.data.data.issue;
}

export async function assignDeveloper(issueId, assignedDeveloper) {
  const response = await api.patch(`/issues/${issueId}/assign-developer`, {
    assignedDeveloper: assignedDeveloper || null,
  });
  return response.data.data.issue;
}

export async function assignTester(issueId, assignedTester) {
  const response = await api.patch(`/issues/${issueId}/assign-tester`, {
    assignedTester: assignedTester || null,
  });
  return response.data.data.issue;
}

export async function updateIssueStatus(issueId, status, extra = {}) {
  const extraPayload =
    typeof extra === 'string'
      ? { resolutionNotes: extra }
      : extra;
  const response = await api.patch(`/issues/${issueId}/status`, {
    status,
    ...(extraPayload?.implementationNotes
      ? { implementationNotes: extraPayload.implementationNotes }
      : {}),
    ...(extraPayload?.resolutionNotes ? { resolutionNotes: extraPayload.resolutionNotes } : {}),
    ...(extraPayload?.testingInstructions
      ? { testingInstructions: extraPayload.testingInstructions }
      : {}),
    ...(extraPayload?.testingAppUrl !== undefined
      ? { testingAppUrl: extraPayload.testingAppUrl }
      : {}),
    ...(extraPayload?.completionConfirmed !== undefined
      ? { completionConfirmed: extraPayload.completionConfirmed }
      : {}),
    ...(extraPayload?.prUrl !== undefined ? { prUrl: extraPayload.prUrl } : {}),
    ...(extraPayload?.testingFeedback ? { testingFeedback: extraPayload.testingFeedback } : {}),
  });
  return response.data.data.issue;
}

export async function deleteIssue(issueId) {
  await api.delete(`/issues/${issueId}`);
}
