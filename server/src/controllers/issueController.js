import {
  assignIssue,
  createIssue,
  deleteIssue,
  getIssueDetails,
  listIssues,
  listManagerApprovals,
  listManagerSubmissions,
  listMyIssues,
  listMySubmissions,
  listTestingQueue,
  transitionIssueStatus,
  updateIssue,
} from '../services/issueService.js';

export async function listIssuesHandler(request, response) {
  const result = await listIssues(request.user.id, request.validatedQuery);
  response.status(200).json({
    success: true,
    data: result.issues,
    pagination: result.pagination,
  });
}

export async function listMyIssuesHandler(request, response) {
  const result = await listMyIssues(request.user.id, request.validatedQuery);
  response.status(200).json({
    success: true,
    data: result.issues,
    pagination: result.pagination,
  });
}

export async function listTestingQueueHandler(request, response) {
  const result = await listTestingQueue(request.user.id, request.validatedQuery);
  response.status(200).json({
    success: true,
    data: result.issues,
    pagination: result.pagination,
  });
}

export async function listApprovalsHandler(request, response) {
  const result = await listManagerApprovals(request.user.id, request.validatedQuery);
  response.status(200).json({
    success: true,
    data: result.issues,
    pagination: result.pagination,
  });
}

export async function listSubmissionsHandler(request, response) {
  const result = await listManagerSubmissions(request.user.id, request.validatedQuery);
  response.status(200).json({
    success: true,
    data: result.issues,
    pagination: result.pagination,
  });
}

export async function listMySubmissionsHandler(request, response) {
  const result = await listMySubmissions(request.user.id, request.validatedQuery);
  response.status(200).json({
    success: true,
    data: result.submissions,
    pagination: result.pagination,
  });
}

export async function createIssueHandler(request, response) {
  const issue = await createIssue(request.user.id, request.validatedBody);
  response.status(201).json({
    success: true,
    message: 'Issue created',
    data: { issue },
  });
}

export async function getIssueHandler(request, response) {
  const issue = await getIssueDetails(request.params.issueId, request.user.id);
  response.status(200).json({ success: true, data: { issue } });
}

export async function updateIssueHandler(request, response) {
  const issue = await updateIssue(
    request.user.id,
    request.params.issueId,
    request.validatedBody,
  );
  response.status(200).json({
    success: true,
    message: 'Issue updated',
    data: { issue },
  });
}

export async function assignIssueHandler(request, response) {
  const issue = await assignIssue(
    request.user.id,
    request.params.issueId,
    request.validatedBody,
  );
  response.status(200).json({
    success: true,
    message: 'Issue assignment updated',
    data: { issue },
  });
}

export async function updateIssueStatusHandler(request, response) {
  const issue = await transitionIssueStatus(
    request.user.id,
    request.params.issueId,
    request.validatedBody,
  );
  response.status(200).json({
    success: true,
    message: `Issue moved to ${issue.status}`,
    data: { issue },
  });
}

export async function deleteIssueHandler(request, response) {
  await deleteIssue(request.user.id, request.params.issueId);
  response.status(200).json({
    success: true,
    message: 'Issue deleted',
    data: null,
  });
}
