import {
  createIssueTestCase,
  deleteTestCase,
  executeTestCase,
  listIssueTestCases,
  listMyTestCases,
  listTestHistory,
  updateTestCase,
} from '../services/testCaseService.js';

export async function listIssueTestCasesHandler(request, response) {
  const result = await listIssueTestCases(request.params.issueId, request.user.id);
  response.status(200).json({ success: true, data: result });
}

export async function createIssueTestCaseHandler(request, response) {
  const testCase = await createIssueTestCase(
    request.params.issueId,
    request.user.id,
    request.validatedBody,
  );
  response.status(201).json({
    success: true,
    message: 'Test case created',
    data: { testCase },
  });
}

export async function updateTestCaseHandler(request, response) {
  const testCase = await updateTestCase(
    request.params.testCaseId,
    request.user.id,
    request.validatedBody,
  );
  response.status(200).json({
    success: true,
    message: 'Test case updated',
    data: { testCase },
  });
}

export async function executeTestCaseHandler(request, response) {
  const result = await executeTestCase(
    request.params.testCaseId,
    request.user.id,
    request.validatedBody,
  );
  response.status(200).json({
    success: true,
    message: `Test case marked as ${result.testCase.status}`,
    data: result,
  });
}

export async function deleteTestCaseHandler(request, response) {
  await deleteTestCase(request.params.testCaseId, request.user.id);
  response.status(200).json({
    success: true,
    message: 'Test case deleted',
    data: null,
  });
}

export async function listMyTestCasesHandler(request, response) {
  const result = await listMyTestCases(request.user.id, request.validatedQuery);
  response.status(200).json({
    success: true,
    data: result.testCases,
    pagination: result.pagination,
  });
}

export async function listTestHistoryHandler(request, response) {
  const result = await listTestHistory(request.user.id, request.validatedQuery);
  response.status(200).json({
    success: true,
    data: result.executions,
    pagination: result.pagination,
  });
}
