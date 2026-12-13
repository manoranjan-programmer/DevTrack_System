import { Project } from '../models/Project.js';
import { TestCase, TestExecution } from '../models/TestCase.js';
import { ApiError } from '../utils/ApiError.js';
import { getUserProjectRole, projectAccessQuery, recordActivity } from '../utils/projectAccess.js';
import { getIssueForMember } from './issueService.js';

async function getTestCaseWithAccess(testCaseId, userId) {
  const testCase = await TestCase.findById(testCaseId);
  if (!testCase) throw new ApiError(404, 'Test case not found');
  const issue = await getIssueForMember(testCase.issue, userId);
  return { testCase, issue };
}

export async function listIssueTestCases(issueId, userId) {
  const issue = await getIssueForMember(issueId, userId);
  const [testCases, executions] = await Promise.all([
    TestCase.find({ issue: issue._id })
      .sort({ testCaseNumber: 1 })
      .populate('assignedTester', 'name email')
      .populate('createdBy', 'name email')
      .populate('executedBy', 'name email')
      .lean(),
    TestExecution.find({ issue: issue._id })
      .sort({ executedAt: -1 })
      .populate('executedBy', 'name email')
      .lean(),
  ]);
  return { testCases, executions };
}

export async function createIssueTestCase(issueId, userId, details) {
  const issue = await getIssueForMember(issueId, userId);
  const role = getUserProjectRole(issue.project, userId);
  const isAssignedTester = Boolean(issue.assignedTester && issue.assignedTester.equals(userId));

  if (role !== 'manager' && !(role === 'tester' && isAssignedTester)) {
    throw new ApiError(403, 'Only the assigned tester or project manager can create test cases');
  }

  const lastCase = await TestCase.findOne({ issue: issue._id })
    .sort({ testCaseNumber: -1 })
    .select('testCaseNumber')
    .lean();
  const testCaseNumber = (lastCase?.testCaseNumber ?? 0) + 1;
  const testCaseId = `TC-${issue.issueId}-${String(testCaseNumber).padStart(2, '0')}`;

  const testCase = await TestCase.create({
    ...details,
    testCaseNumber,
    testCaseId,
    project: issue.project._id,
    issue: issue._id,
    assignedTester: issue.assignedTester ?? null,
    createdBy: userId,
    testAttempt: issue.testAttempt || 1,
    status: 'Not Executed',
  });

  await testCase.populate([
    { path: 'assignedTester', select: 'name email' },
    { path: 'createdBy', select: 'name email' },
  ]);
  return testCase;
}

export async function updateTestCase(testCaseId, userId, updates) {
  const { testCase, issue } = await getTestCaseWithAccess(testCaseId, userId);
  const role = getUserProjectRole(issue.project, userId);
  const isAssignedTester = Boolean(issue.assignedTester && issue.assignedTester.equals(userId));

  if (role !== 'manager' && !(role === 'tester' && isAssignedTester)) {
    throw new ApiError(403, 'Only the assigned tester or project manager can update test cases');
  }

  Object.assign(testCase, updates);
  await testCase.save();
  await testCase.populate([
    { path: 'assignedTester', select: 'name email' },
    { path: 'createdBy', select: 'name email' },
    { path: 'executedBy', select: 'name email' },
  ]);
  return testCase;
}

export async function executeTestCase(testCaseId, userId, { status, actualResult, remarks }) {
  const { testCase, issue } = await getTestCaseWithAccess(testCaseId, userId);
  const role = getUserProjectRole(issue.project, userId);
  const isAssignedTester = Boolean(issue.assignedTester && issue.assignedTester.equals(userId));

  if (role !== 'tester' || !isAssignedTester) {
    throw new ApiError(403, 'Only the assigned tester can execute test cases');
  }
  if (issue.status !== 'Testing') {
    throw new ApiError(400, 'Issue must be in Testing status before executing test cases');
  }

  const attempt = issue.testAttempt || 1;
  const executedAt = new Date();

  testCase.status = status;
  testCase.actualResult = actualResult.trim();
  testCase.remarks = remarks?.trim() ?? '';
  testCase.executedBy = userId;
  testCase.executedAt = executedAt;
  testCase.testAttempt = attempt;
  await testCase.save();

  const execution = await TestExecution.create({
    project: issue.project._id,
    issue: issue._id,
    testCase: testCase._id,
    testCaseId: testCase.testCaseId,
    testCaseTitle: testCase.title,
    testAttempt: attempt,
    status,
    actualResult: testCase.actualResult,
    remarks: testCase.remarks,
    executedBy: userId,
    executedAt,
  });

  await recordActivity({
    projectId: issue.project._id,
    issueId: issue._id,
    performedBy: userId,
    action: 'test_executed',
    previousValue: testCase.testCaseId,
    newValue: `${status} (Attempt #${attempt})`,
  });

  await testCase.populate([
    { path: 'assignedTester', select: 'name email' },
    { path: 'createdBy', select: 'name email' },
    { path: 'executedBy', select: 'name email' },
  ]);

  return { testCase, execution };
}

export async function deleteTestCase(testCaseId, userId) {
  const { testCase, issue } = await getTestCaseWithAccess(testCaseId, userId);
  const role = getUserProjectRole(issue.project, userId);
  const isAssignedTester = Boolean(issue.assignedTester && issue.assignedTester.equals(userId));

  if (role !== 'manager' && !(role === 'tester' && isAssignedTester)) {
    throw new ApiError(403, 'Only the assigned tester or project manager can delete test cases');
  }

  await Promise.all([
    TestExecution.deleteMany({ testCase: testCase._id }),
    testCase.deleteOne(),
  ]);
}

export async function listMyTestCases(userId, { projectId, status, page, limit }) {
  const projectFilter = projectId
    ? { _id: projectId, ...projectAccessQuery(userId) }
    : projectAccessQuery(userId);
  const projects = await Project.find(projectFilter).select('_id').lean();
  const projectIds = projects.map(({ _id }) => _id);

  const filter = {
    project: { $in: projectIds },
    $or: [{ assignedTester: userId }, { createdBy: userId }],
  };
  if (status) filter.status = status;

  const [testCases, total] = await Promise.all([
    TestCase.find(filter)
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('project', 'name key')
      .populate('issue', 'issueId title status priority')
      .populate('executedBy', 'name email')
      .lean(),
    TestCase.countDocuments(filter),
  ]);

  return {
    testCases,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}

export async function listTestHistory(userId, { projectId, page, limit }) {
  const projectFilter = projectId
    ? { _id: projectId, ...projectAccessQuery(userId) }
    : projectAccessQuery(userId);
  const projects = await Project.find(projectFilter).select('_id').lean();
  const projectIds = projects.map(({ _id }) => _id);

  const filter = { project: { $in: projectIds } };
  const [executions, total] = await Promise.all([
    TestExecution.find(filter)
      .sort({ executedAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('project', 'name key')
      .populate('issue', 'issueId title status priority')
      .populate('executedBy', 'name email')
      .lean(),
    TestExecution.countDocuments(filter),
  ]);

  return {
    executions,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}
