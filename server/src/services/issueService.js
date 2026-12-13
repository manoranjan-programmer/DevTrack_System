import mongoose from 'mongoose';
import { TERMINAL_ISSUE_STATUSES } from '../constants/rolesAndStatuses.js';
import { Activity } from '../models/Activity.js';
import { Issue } from '../models/Issue.js';
import { Notification } from '../models/Notification.js';
import { Project } from '../models/Project.js';
import { Submission } from '../models/Submission.js';
import { TestCase, TestExecution } from '../models/TestCase.js';
import { ApiError } from '../utils/ApiError.js';
import {
  getUserProjectRole,
  isProjectManager,
  projectAccessQuery,
  recordActivity,
} from '../utils/projectAccess.js';
import { executeStatusTransition } from './lifecycleService.js';
import { createNotifications } from './notificationService.js';

const priorityOrder = { Critical: 4, High: 3, Medium: 2, Low: 1 };

const issuePopulatePaths = [
  { path: 'project', select: 'name key testingUrl' },
  { path: 'reportedBy', select: 'name email' },
  { path: 'assignedDeveloper', select: 'name email' },
  { path: 'assignedTester', select: 'name email' },
  { path: 'assignedTo', select: 'name email' },
  { path: 'relatedTask', select: 'issueId title status type' },
  { path: 'verifiedBy', select: 'name email' },
  { path: 'closedBy', select: 'name email' },
];

async function getProjectForMember(projectId, userId) {
  const project = await Project.findOne({
    _id: projectId,
    ...projectAccessQuery(userId),
  });
  if (!project) throw new ApiError(404, 'Project not found');
  return project;
}

export async function getIssueForMember(issueId, userId) {
  const issue = await Issue.findById(issueId).populate('project');
  if (!issue?.project) throw new ApiError(404, 'Issue not found');
  const role = getUserProjectRole(issue.project, userId);
  if (!role) throw new ApiError(404, 'Issue not found');
  return issue;
}

function validateProjectMemberRole(project, targetUserId, expectedRole) {
  const member = (project.members ?? []).find((entry) => entry.user.equals(targetUserId));
  if (!member || member.role !== expectedRole) {
    throw new ApiError(
      400,
      `Assignee must be a registered ${expectedRole} member of this project`,
    );
  }
}

export async function createIssue(reporterId, details) {
  const project = await getProjectForMember(details.projectId, reporterId);
  const role = getUserProjectRole(project, reporterId);
  const { assignedDeveloper = null, assignedTester = null, ...issueFields } = details;

  if (issueFields.type === 'Bug' && role !== 'tester') {
    throw new ApiError(403, 'Only project testers can report bugs');
  }

  if (issueFields.type !== 'Bug' && role === 'developer') {
    throw new ApiError(403, 'Developers cannot create development tasks or report bugs');
  }

  if ((assignedDeveloper || assignedTester) && !isProjectManager(project, reporterId)) {
    throw new ApiError(403, 'Only the project manager can assign developers or testers');
  }
  if (assignedDeveloper) validateProjectMemberRole(project, assignedDeveloper, 'developer');
  if (assignedTester) validateProjectMemberRole(project, assignedTester, 'tester');

  if (issueFields.relatedTask) {
    const related = await Issue.findOne({
      _id: issueFields.relatedTask,
      project: project._id,
    }).select('_id');
    if (!related) {
      throw new ApiError(400, 'Related development task must belong to the same project');
    }
  }

  const updatedProject = await Project.findOneAndUpdate(
    { _id: project._id },
    { $inc: { issueCounter: 1 } },
    { new: true, runValidators: true },
  );
  if (!updatedProject) throw new ApiError(404, 'Project not found');

  const issueNumber = updatedProject.issueCounter;
  const issue = await Issue.create({
    ...issueFields,
    project: project._id,
    issueNumber,
    issueId: `${project.key}-${String(issueNumber).padStart(3, '0')}`,
    reportedBy: reporterId,
    assignedDeveloper: assignedDeveloper || null,
    assignedTo: assignedDeveloper || null,
    assignedTester: assignedTester || null,
    status: assignedDeveloper ? 'Assigned' : 'Open',
  });

  await recordActivity({
    projectId: project._id,
    issueId: issue._id,
    performedBy: reporterId,
    action: 'created',
    newValue: issue.issueId,
  });

  if (assignedDeveloper) {
    await recordActivity({
      projectId: project._id,
      issueId: issue._id,
      performedBy: reporterId,
      action: 'developer_assigned',
      newValue: assignedDeveloper.toString(),
    });
  }
  if (assignedTester) {
    await recordActivity({
      projectId: project._id,
      issueId: issue._id,
      performedBy: reporterId,
      action: 'tester_assigned',
      newValue: assignedTester.toString(),
    });
  }

  const notifications = [];
  if (issue.type === 'Bug') {
    notifications.push({
      recipient: project.owner,
      project: project._id,
      issue: issue._id,
      actor: reporterId,
      type: 'bug_reported',
      title: `New bug reported: ${issue.issueId}`,
      message: `${issue.severity || 'Major'} bug in ${issue.affectedModule || 'project'}: ${issue.title}`,
    });
  }
  if (assignedDeveloper) {
    notifications.push({
      recipient: assignedDeveloper,
      project: project._id,
      issue: issue._id,
      actor: reporterId,
      type: issue.type === 'Bug' ? 'bug_assigned' : 'task_assigned',
      title: `${issue.issueId} assigned to you`,
      message: `You were assigned to ${issue.type === 'Bug' ? 'bug' : 'task'}: ${issue.title}`,
    });
  }
  await createNotifications(notifications);

  await issue.populate(issuePopulatePaths);
  return serializeIssue(issue);
}

export async function listIssues(userId, filters) {
  const projectFilter = filters.projectId
    ? { _id: filters.projectId, ...projectAccessQuery(userId) }
    : projectAccessQuery(userId);
  const projects = await Project.find(projectFilter).select('_id').lean();
  const projectIds = projects.map(({ _id }) => _id);
  const filter = { project: { $in: projectIds } };

  if (filters.status) filter.status = filters.status;
  if (filters.priority) filter.priority = filters.priority;
  if (filters.severity) filter.severity = filters.severity;
  if (filters.type) filter.type = filters.type;
  if (filters.reportedBy) {
    filter.reportedBy = new mongoose.Types.ObjectId(
      filters.reportedBy === 'me' ? userId : filters.reportedBy,
    );
  }
  if (filters.relatedTask) {
    filter.relatedTask = new mongoose.Types.ObjectId(filters.relatedTask);
  }
  if (filters.assignedDeveloper) {
    filter.$and = [
      ...(filter.$and ?? []),
      {
        $or: [
          { assignedDeveloper: new mongoose.Types.ObjectId(filters.assignedDeveloper) },
          { assignedTo: new mongoose.Types.ObjectId(filters.assignedDeveloper) },
        ],
      },
    ];
  }
  if (filters.assignedTester) {
    filter.assignedTester = new mongoose.Types.ObjectId(filters.assignedTester);
  }
  if (filters.assignedTo) {
    const targetId = new mongoose.Types.ObjectId(filters.assignedTo);
    filter.$and = [
      ...(filter.$and ?? []),
      {
        $or: [{ assignedDeveloper: targetId }, { assignedTo: targetId }, { assignedTester: targetId }],
      },
    ];
  }
  if (filters.search) {
    const safeSearch = escapeRegex(filters.search);
    filter.$and = [
      ...(filter.$and ?? []),
      {
        $or: [
          { title: { $regex: safeSearch, $options: 'i' } },
          { issueId: { $regex: safeSearch, $options: 'i' } },
        ],
      },
    ];
  }
  if (filters.overdue === true) {
    filter.deadline = { $lt: new Date() };
    filter.status = { $nin: TERMINAL_ISSUE_STATUSES };
  } else if (filters.overdue === false) {
    filter.$and = [
      ...(filter.$and ?? []),
      {
        $or: [
          { deadline: null },
          { deadline: { $gte: new Date() } },
          { status: { $in: TERMINAL_ISSUE_STATUSES } },
        ],
      },
    ];
  }

  const issuesPromise =
    filters.sortBy === 'priority'
      ? Issue.aggregate([
          { $match: filter },
          {
            $addFields: {
              priorityRank: {
                $switch: {
                  branches: Object.entries(priorityOrder).map(([priority, rank]) => ({
                    case: { $eq: ['$priority', priority] },
                    then: rank,
                  })),
                  default: 0,
                },
              },
            },
          },
          {
            $sort: {
              priorityRank: filters.sortOrder === 'asc' ? 1 : -1,
              createdAt: -1,
            },
          },
          { $skip: (filters.page - 1) * filters.limit },
          { $limit: filters.limit },
          { $project: { priorityRank: 0 } },
        ]).then((results) => Issue.populate(results, issuePopulatePaths))
      : Issue.find(filter)
          .sort(sortFor(filters.sortBy, filters.sortOrder))
          .skip((filters.page - 1) * filters.limit)
          .limit(filters.limit)
          .populate(issuePopulatePaths)
          .lean();

  const [issues, total] = await Promise.all([issuesPromise, Issue.countDocuments(filter)]);
  const enriched = await attachIssueMetadata(
    issues.map((issue) => (issue.toObject ? issue.toObject() : issue)),
  );
  return {
    issues: enriched.map(serializeIssue),
    pagination: pagination(filters.page, filters.limit, total),
  };
}

export async function listMyIssues(userId, { status, role, category, projectId, page, limit }) {
  const projectFilter = projectId
    ? { _id: projectId, ...projectAccessQuery(userId) }
    : projectAccessQuery(userId);
  const projects = await Project.find(projectFilter).select('_id').lean();
  const projectIds = projects.map(({ _id }) => _id);

  let assignmentFilter;
  if (role === 'developer') {
    assignmentFilter = { $or: [{ assignedDeveloper: userId }, { assignedTo: userId }] };
  } else if (role === 'tester') {
    assignmentFilter = { assignedTester: userId };
  } else {
    assignmentFilter = {
      $or: [{ assignedDeveloper: userId }, { assignedTo: userId }, { assignedTester: userId }],
    };
  }

  const filter = { project: { $in: projectIds }, ...assignmentFilter };
  if (status) filter.status = status;
  if (category === 'tasks') filter.type = { $ne: 'Bug' };
  else if (category === 'bugs') filter.type = 'Bug';

  const [issues, total] = await Promise.all([
    Issue.find(filter)
      .sort({ deadline: 1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(issuePopulatePaths)
      .lean(),
    Issue.countDocuments(filter),
  ]);
  const enriched = await attachIssueMetadata(issues);
  return {
    issues: enriched.map(serializeIssue),
    pagination: pagination(page, limit, total),
  };
}

export async function listTestingQueue(userId, { tab, projectId, category, page, limit }) {
  const projectFilter = projectId
    ? { _id: projectId, ...projectAccessQuery(userId) }
    : projectAccessQuery(userId);
  const projects = await Project.find(projectFilter).select('_id owner members').lean();
  const managedIds = [];
  const testerProjectIds = [];
  for (const project of projects) {
    const role = getUserProjectRole(project, userId);
    if (role === 'manager') managedIds.push(project._id);
    else if (role === 'tester') testerProjectIds.push(project._id);
  }

  const scopeConditions = [];
  if (testerProjectIds.length > 0) {
    scopeConditions.push({ project: { $in: testerProjectIds }, assignedTester: userId });
  }
  if (managedIds.length > 0) {
    scopeConditions.push({
      project: { $in: managedIds },
      status: { $in: ['Ready for Testing', 'Testing', 'Verified', 'Reopened'] },
    });
  }

  const filter =
    scopeConditions.length > 0 ? { $or: scopeConditions } : { _id: null };

  if (tab === 'ready') filter.status = 'Ready for Testing';
  else if (tab === 'testing') filter.status = 'Testing';
  else if (tab === 'verified') filter.status = 'Verified';
  else if (tab === 'reopened') filter.status = 'Reopened';
  if (category === 'tasks') filter.type = { $ne: 'Bug' };
  else if (category === 'bugs') filter.type = 'Bug';

  const [issues, total] = await Promise.all([
    Issue.find(filter)
      .sort({ deadline: 1, updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(issuePopulatePaths)
      .lean(),
    Issue.countDocuments(filter),
  ]);
  const enriched = await attachIssueMetadata(issues);
  return {
    issues: enriched.map(serializeIssue),
    pagination: pagination(page, limit, total),
  };
}

export async function listManagerApprovals(userId, { projectId, page, limit }) {
  const projectFilter = projectId ? { _id: projectId, owner: userId } : { owner: userId };
  const managedProjects = await Project.find(projectFilter).select('_id').lean();
  const projectIds = managedProjects.map(({ _id }) => _id);

  const filter = {
    project: { $in: projectIds },
    status: 'Verified',
  };

  const [issues, total] = await Promise.all([
    Issue.find(filter)
      .sort({ verifiedAt: -1, updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(issuePopulatePaths)
      .lean(),
    Issue.countDocuments(filter),
  ]);
  const enriched = await attachIssueMetadata(issues);
  return {
    issues: enriched.map(serializeIssue),
    pagination: pagination(page, limit, total),
  };
}

export async function listManagerSubmissions(userId, { status, projectId, page, limit }) {
  const projectFilter = projectId ? { _id: projectId, owner: userId } : { owner: userId };
  const managedProjects = await Project.find(projectFilter).select('_id').lean();
  const projectIds = managedProjects.map(({ _id }) => _id);

  const filter = {
    project: { $in: projectIds },
    testAttempt: { $gt: 0 },
    ...(status
      ? { status }
      : { status: { $in: ['Ready for Testing', 'Testing', 'Verified', 'Reopened', 'Closed'] } }),
  };

  const [issues, total] = await Promise.all([
    Issue.find(filter)
      .sort({ submittedForTestingAt: -1, updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(issuePopulatePaths)
      .lean(),
    Issue.countDocuments(filter),
  ]);

  const issueIds = issues.map((i) => i._id);
  const [enriched, allSubmissions] = await Promise.all([
    attachIssueMetadata(issues),
    issueIds.length > 0
      ? Submission.find({ issue: { $in: issueIds } })
          .sort({ attemptNumber: -1 })
          .populate('submittedBy', 'name email')
          .lean()
      : [],
  ]);

  const submissionsByIssue = new Map();
  for (const sub of allSubmissions) {
    const key = sub.issue.toString();
    const list = submissionsByIssue.get(key) ?? [];
    list.push(sub);
    submissionsByIssue.set(key, list);
  }

  return {
    issues: enriched.map((issue) => ({
      ...serializeIssue(issue),
      submissions: submissionsByIssue.get(issue._id.toString()) ?? [],
    })),
    pagination: pagination(page, limit, total),
  };
}

export async function listMySubmissions(userId, { projectId, page, limit }) {
  const projectFilter = projectId
    ? { _id: projectId, ...projectAccessQuery(userId) }
    : projectAccessQuery(userId);
  const accessibleProjects = await Project.find(projectFilter).select('_id').lean();
  const projectIds = accessibleProjects.map(({ _id }) => _id);

  const filter = {
    submittedBy: userId,
    project: { $in: projectIds },
  };

  const [submissions, total] = await Promise.all([
    Submission.find(filter)
      .sort({ submittedAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('project', 'name key testingUrl')
      .populate('issue', 'issueId title status type priority testingFeedback assignedTester')
      .lean(),
    Submission.countDocuments(filter),
  ]);

  return {
    submissions,
    pagination: pagination(page, limit, total),
  };
}

export async function getIssueDetails(issueId, userId) {
  const issue = await getIssueForMember(issueId, userId);
  const [activities, commentCount, testCases, testExecutions, linkedBugs, submissions] =
    await Promise.all([
      Activity.find({ issue: issue._id })
        .sort({ createdAt: 1 })
        .populate('performedBy', 'name email')
        .lean(),
      mongoose.connection.db.collection('comments').countDocuments({ issue: issue._id }),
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
      Issue.find({ relatedTask: issue._id })
        .sort({ createdAt: -1 })
        .select('issueId title status severity priority assignedDeveloper assignedTester')
        .populate('assignedDeveloper', 'name email')
        .lean(),
      Submission.find({ issue: issue._id })
        .sort({ attemptNumber: -1 })
        .populate('submittedBy', 'name email')
        .lean(),
    ]);
  await issue.populate(issuePopulatePaths);

  const plain = issue.toObject();
  const currentAttempt = plain.testAttempt || 1;
  const testCaseSummary = summarizeTestCases(testCases, currentAttempt);

  return {
    ...serializeIssue({ ...plain, commentCount, testCaseSummary }),
    activities,
    testCases,
    testExecutions,
    linkedBugs,
    submissions,
  };
}

export async function updateIssue(userId, issueId, updates) {
  const issue = await getIssueForMember(issueId, userId);
  const role = getUserProjectRole(issue.project, userId);
  const updateKeys = Object.keys(updates);

  const devId = issue.assignedDeveloper ?? issue.assignedTo;
  const isAssignedDev = Boolean(devId && devId.equals(userId));
  const devAllowedFields = new Set(['implementationNotes', 'resolutionNotes', 'prUrl']);

  if (role === 'developer') {
    const onlyDevFields = updateKeys.every((key) => devAllowedFields.has(key));
    if (!isAssignedDev || !onlyDevFields) {
      throw new ApiError(403, 'Only the project manager can edit issue fields');
    }
  } else if (role !== 'manager') {
    throw new ApiError(403, 'Only the project manager can edit issues');
  }

  const previousPriority = issue.priority;
  Object.assign(issue, updates);
  await issue.save();
  if (updates.priority && updates.priority !== previousPriority) {
    await recordActivity({
      projectId: issue.project._id,
      issueId: issue._id,
      performedBy: userId,
      action: 'priority_changed',
      previousValue: previousPriority,
      newValue: updates.priority,
    });
  }
  await issue.populate(issuePopulatePaths);
  return serializeIssue(issue);
}

export async function assignIssue(managerId, issueId, payload) {
  const issue = await getIssueForMember(issueId, managerId);
  if (!isProjectManager(issue.project, managerId)) {
    throw new ApiError(403, 'Only the project manager can assign issues');
  }

  const nextDev =
    payload.assignedDeveloper !== undefined ? payload.assignedDeveloper : payload.assignedTo;
  const nextTester = payload.assignedTester;

  const notifications = [];
  if (nextDev !== undefined) {
    if (nextDev) validateProjectMemberRole(issue.project, nextDev, 'developer');
    const prevDev = (issue.assignedDeveloper ?? issue.assignedTo)?.toString() ?? null;
    const targetDev = nextDev ?? null;
    if (prevDev !== targetDev) {
      issue.assignedDeveloper = targetDev;
      issue.assignedTo = targetDev;
      if (targetDev && issue.status === 'Open') {
        issue.status = 'Assigned';
      } else if (!targetDev && issue.status === 'Assigned') {
        issue.status = 'Open';
      }
      await recordActivity({
        projectId: issue.project._id,
        issueId: issue._id,
        performedBy: managerId,
        action: 'developer_assigned',
        previousValue: prevDev,
        newValue: targetDev,
      });
      if (targetDev) {
        notifications.push({
          recipient: targetDev,
          project: issue.project._id,
          issue: issue._id,
          actor: managerId,
          type: issue.type === 'Bug' ? 'bug_assigned' : 'task_assigned',
          title: `${issue.issueId} assigned to you`,
          message: `You were assigned to ${issue.type === 'Bug' ? 'bug' : 'task'}: ${issue.title}`,
        });
      }
    }
  }

  if (nextTester !== undefined) {
    if (nextTester) validateProjectMemberRole(issue.project, nextTester, 'tester');
    const prevTester = issue.assignedTester?.toString() ?? null;
    const targetTester = nextTester ?? null;
    if (prevTester !== targetTester) {
      issue.assignedTester = targetTester;
      await recordActivity({
        projectId: issue.project._id,
        issueId: issue._id,
        performedBy: managerId,
        action: 'tester_assigned',
        previousValue: prevTester,
        newValue: targetTester,
      });
      if (targetTester && issue.status === 'Ready for Testing') {
        notifications.push({
          recipient: targetTester,
          project: issue.project._id,
          issue: issue._id,
          actor: managerId,
          type: 'submission_received',
          title: `${issue.issueId} ready for testing`,
          message: `You were assigned to test ${issue.title} in your Testing Queue.`,
        });
      }
    }
  }

  await issue.save();
  await createNotifications(notifications);
  await issue.populate(issuePopulatePaths);
  return serializeIssue(issue);
}

export async function transitionIssueStatus(userId, issueId, payload) {
  const issue = await getIssueForMember(issueId, userId);
  await executeStatusTransition(issue, userId, payload);
  await issue.populate(issuePopulatePaths);
  return serializeIssue(issue);
}

export async function deleteIssue(managerId, issueId) {
  const issue = await getIssueForMember(issueId, managerId);
  if (!isProjectManager(issue.project, managerId)) {
    throw new ApiError(403, 'Only the project manager can delete issues');
  }
  await Promise.all([
    mongoose.connection.db.collection('comments').deleteMany({ issue: issue._id }),
    Submission.deleteMany({ issue: issue._id }),
    Notification.deleteMany({ issue: issue._id }),
    TestCase.deleteMany({ issue: issue._id }),
    TestExecution.deleteMany({ issue: issue._id }),
    Activity.deleteMany({ issue: issue._id }),
    issue.deleteOne(),
  ]);
}

function sortFor(sortBy, sortOrder) {
  const direction = sortOrder === 'asc' ? 1 : -1;
  if (sortBy === 'priority') {
    return { priority: direction, createdAt: -1 };
  }
  return { [sortBy]: direction, createdAt: -1 };
}

function summarizeTestCases(cases, currentAttempt) {
  const summary = { total: cases.length, passed: 0, failed: 0, blocked: 0, notExecuted: 0 };
  for (const tc of cases) {
    if (currentAttempt && tc.testAttempt !== currentAttempt) {
      summary.notExecuted += 1;
    } else if (tc.status === 'Passed') summary.passed += 1;
    else if (tc.status === 'Failed') summary.failed += 1;
    else if (tc.status === 'Blocked') summary.blocked += 1;
    else summary.notExecuted += 1;
  }
  return summary;
}

async function attachIssueMetadata(issues) {
  if (issues.length === 0) return issues;
  const issueIds = issues.map((issue) => issue._id);
  const [commentCounts, testCases] = await Promise.all([
    mongoose.connection.db
      .collection('comments')
      .aggregate([
        { $match: { issue: { $in: issueIds } } },
        { $group: { _id: '$issue', commentCount: { $sum: 1 } } },
      ])
      .toArray(),
    TestCase.find({ issue: { $in: issueIds } })
      .select('issue status testAttempt required')
      .lean(),
  ]);

  const countByIssueId = new Map(
    commentCounts.map((count) => [count._id.toString(), count.commentCount]),
  );
  const casesByIssueId = new Map();
  for (const tc of testCases) {
    const key = tc.issue.toString();
    const list = casesByIssueId.get(key) ?? [];
    list.push(tc);
    casesByIssueId.set(key, list);
  }

  return issues.map((issue) => {
    const key = issue._id.toString();
    const issueCases = casesByIssueId.get(key) ?? [];
    const currentAttempt = issue.testAttempt || 1;
    return {
      ...issue,
      commentCount: countByIssueId.get(key) ?? 0,
      testCaseSummary: summarizeTestCases(issueCases, currentAttempt),
      isOverdue:
        Boolean(issue.deadline && issue.deadline < new Date()) &&
        !TERMINAL_ISSUE_STATUSES.includes(issue.status),
    };
  });
}

function serializeIssue(issue) {
  const plainIssue = issue.toObject ? issue.toObject() : issue;
  const devRef = plainIssue.assignedDeveloper ?? plainIssue.assignedTo ?? null;
  return {
    ...plainIssue,
    project: serializeReference(plainIssue.project),
    reportedBy: serializeReference(plainIssue.reportedBy),
    assignedDeveloper: devRef ? serializeReference(devRef) : null,
    assignedTo: devRef ? serializeReference(devRef) : null,
    assignedTester: plainIssue.assignedTester
      ? serializeReference(plainIssue.assignedTester)
      : null,
    verifiedBy: plainIssue.verifiedBy ? serializeReference(plainIssue.verifiedBy) : null,
    closedBy: plainIssue.closedBy ? serializeReference(plainIssue.closedBy) : null,
    isOverdue:
      Boolean(plainIssue.deadline && plainIssue.deadline < new Date()) &&
      !TERMINAL_ISSUE_STATUSES.includes(plainIssue.status),
  };
}

function serializeReference(reference) {
  if (!reference) return null;
  const isPopulated = typeof reference === 'object' && reference.name;
  const id = (isPopulated ? reference._id : reference).toString();
  if (!isPopulated) return { id };
  return {
    id,
    name: reference.name,
    ...(reference.email ? { email: reference.email } : {}),
    ...(reference.key ? { key: reference.key } : {}),
    ...(reference.testingUrl !== undefined ? { testingUrl: reference.testingUrl } : {}),
    ...(reference.issueId ? { issueId: reference.issueId } : {}),
    ...(reference.title ? { title: reference.title } : {}),
  };
}

function pagination(page, limit, total) {
  return { page, limit, total, pages: Math.ceil(total / limit) };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
