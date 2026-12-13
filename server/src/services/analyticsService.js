import mongoose from 'mongoose';
import { BOARD_STATUSES, TERMINAL_ISSUE_STATUSES } from '../constants/rolesAndStatuses.js';
import { Activity } from '../models/Activity.js';
import { Issue } from '../models/Issue.js';
import { Project } from '../models/Project.js';
import { TestCase, TestExecution } from '../models/TestCase.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { getUserProjectRole, projectAccessQuery } from '../utils/projectAccess.js';

const priorities = ['Low', 'Medium', 'High', 'Critical'];

function zeroCounts() {
  return {
    totalIssues: 0,
    totalDevTasks: 0,
    reportedBugs: 0,
    openIssues: 0,
    assignedIssues: 0,
    unassignedIssues: 0,
    inProgressIssues: 0,
    readyForTestingIssues: 0,
    testingIssues: 0,
    verifiedIssues: 0,
    reopenedIssues: 0,
    closedIssues: 0,
    resolvedIssues: 0,
    criticalIssues: 0,
    overdueIssues: 0,
  };
}

async function getIssueCounts(match) {
  const [counts] = await Issue.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        totalIssues: { $sum: 1 },
        totalDevTasks: { $sum: { $cond: [{ $ne: ['$type', 'Bug'] }, 1, 0] } },
        reportedBugs: { $sum: { $cond: [{ $eq: ['$type', 'Bug'] }, 1, 0] } },
        openIssues: { $sum: { $cond: [{ $eq: ['$status', 'Open'] }, 1, 0] } },
        assignedIssues: { $sum: { $cond: [{ $eq: ['$status', 'Assigned'] }, 1, 0] } },
        unassignedIssues: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ['$assignedDeveloper', null] },
                  { $eq: ['$assignedTo', null] },
                  { $not: [{ $in: ['$status', TERMINAL_ISSUE_STATUSES] }] },
                ],
              },
              1,
              0,
            ],
          },
        },
        inProgressIssues: { $sum: { $cond: [{ $eq: ['$status', 'In Progress'] }, 1, 0] } },
        readyForTestingIssues: {
          $sum: { $cond: [{ $eq: ['$status', 'Ready for Testing'] }, 1, 0] },
        },
        testingIssues: { $sum: { $cond: [{ $eq: ['$status', 'Testing'] }, 1, 0] } },
        verifiedIssues: { $sum: { $cond: [{ $eq: ['$status', 'Verified'] }, 1, 0] } },
        reopenedIssues: { $sum: { $cond: [{ $eq: ['$status', 'Reopened'] }, 1, 0] } },
        closedIssues: {
          $sum: { $cond: [{ $in: ['$status', TERMINAL_ISSUE_STATUSES] }, 1, 0] },
        },
        resolvedIssues: {
          $sum: { $cond: [{ $in: ['$status', TERMINAL_ISSUE_STATUSES] }, 1, 0] },
        },
        criticalIssues: { $sum: { $cond: [{ $eq: ['$priority', 'Critical'] }, 1, 0] } },
        overdueIssues: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $ne: ['$deadline', null] },
                  { $lt: ['$deadline', new Date()] },
                  { $not: [{ $in: ['$status', TERMINAL_ISSUE_STATUSES] }] },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
  ]);
  if (!counts) return zeroCounts();
  const { _id, ...result } = counts;
  return result;
}

async function getDistributions(match) {
  const [statusCounts, priorityCounts] = await Promise.all([
    Issue.aggregate([
      { $match: match },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Issue.aggregate([
      { $match: match },
      { $group: { _id: '$priority', count: { $sum: 1 } } },
    ]),
  ]);
  const statusMap = new Map(statusCounts.map(({ _id, count }) => [_id, count]));
  const priorityMap = new Map(priorityCounts.map(({ _id, count }) => [_id, count]));
  return {
    status: BOARD_STATUSES.map((name) => ({
      name,
      count:
        name === 'Closed'
          ? (statusMap.get('Closed') ?? 0) + (statusMap.get('Resolved') ?? 0)
          : (statusMap.get(name) ?? 0),
    })),
    priority: priorities.map((name) => ({ name, count: priorityMap.get(name) ?? 0 })),
  };
}

async function getTrends(match, fromDate) {
  const [created, closed] = await Promise.all([
    Issue.aggregate([
      { $match: { ...match, createdAt: { $gte: fromDate } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Issue.aggregate([
      {
        $match: {
          ...match,
          status: { $in: TERMINAL_ISSUE_STATUSES },
          $or: [{ closedAt: { $gte: fromDate } }, { resolvedAt: { $gte: fromDate } }],
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: { $ifNull: ['$closedAt', '$resolvedAt'] },
              timezone: 'UTC',
            },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);
  const trendByDate = new Map();
  for (const [records, field] of [
    [created, 'created'],
    [closed, 'resolved'],
  ]) {
    for (const record of records) {
      const current = trendByDate.get(record._id) ?? { date: record._id, created: 0, resolved: 0 };
      current[field] = record.count;
      trendByDate.set(record._id, current);
    }
  }
  return Array.from({ length: 14 }, (_, index) => {
    const date = new Date(fromDate);
    date.setUTCDate(date.getUTCDate() + index);
    const day = date.toISOString().slice(0, 10);
    return trendByDate.get(day) ?? { date: day, created: 0, resolved: 0 };
  });
}

async function getProjectProgress(projects) {
  const projectIds = projects.map((project) => project._id);
  if (projectIds.length === 0) return [];
  const counts = await Issue.aggregate([
    { $match: { project: { $in: projectIds } } },
    {
      $group: {
        _id: '$project',
        totalIssues: { $sum: 1 },
        closedIssues: {
          $sum: { $cond: [{ $in: ['$status', TERMINAL_ISSUE_STATUSES] }, 1, 0] },
        },
        totalDevTasks: {
          $sum: { $cond: [{ $ne: ['$type', 'Bug'] }, 1, 0] },
        },
        closedDevTasks: {
          $sum: {
            $cond: [
              { $and: [{ $ne: ['$type', 'Bug'] }, { $in: ['$status', TERMINAL_ISSUE_STATUSES] }] },
              1,
              0,
            ],
          },
        },
      },
    },
  ]);
  const countByProject = new Map(counts.map((record) => [record._id.toString(), record]));
  return projects.map((project) => {
    const projectCounts = countByProject.get(project._id.toString());
    const totalIssues = projectCounts?.totalIssues ?? 0;
    const closedIssues = projectCounts?.closedIssues ?? 0;
    const totalDevTasks = projectCounts?.totalDevTasks ?? 0;
    const closedDevTasks = projectCounts?.closedDevTasks ?? 0;
    const completionPercentage =
      totalDevTasks > 0
        ? Math.round((closedDevTasks / totalDevTasks) * 100)
        : totalIssues === 0
          ? 0
          : Math.round((closedIssues / totalIssues) * 100);
    return {
      projectId: project._id,
      name: project.name,
      key: project.key,
      totalIssues,
      closedIssues,
      resolvedIssues: closedIssues,
      totalDevTasks,
      closedDevTasks,
      completionPercentage,
    };
  });
}

async function getWorkloadByField(projectIds, fieldName) {
  if (projectIds.length === 0) return [];
  const match =
    fieldName === 'assignedDeveloper'
      ? {
          project: { $in: projectIds },
          $or: [{ assignedDeveloper: { $ne: null } }, { assignedTo: { $ne: null } }],
        }
      : { project: { $in: projectIds }, assignedTester: { $ne: null } };

  const groupId =
    fieldName === 'assignedDeveloper' ? { $ifNull: ['$assignedDeveloper', '$assignedTo'] } : '$assignedTester';

  const grouped = await Issue.aggregate([
    { $match: match },
    {
      $group: {
        _id: groupId,
        totalIssues: { $sum: 1 },
        openIssues: {
          $sum: { $cond: [{ $in: ['$status', ['Open', 'Assigned', 'Reopened']] }, 1, 0] },
        },
        inProgressIssues: { $sum: { $cond: [{ $eq: ['$status', 'In Progress'] }, 1, 0] } },
        testingIssues: {
          $sum: { $cond: [{ $in: ['$status', ['Ready for Testing', 'Testing']] }, 1, 0] },
        },
        verifiedIssues: { $sum: { $cond: [{ $eq: ['$status', 'Verified'] }, 1, 0] } },
        resolvedIssues: {
          $sum: { $cond: [{ $in: ['$status', TERMINAL_ISSUE_STATUSES] }, 1, 0] },
        },
      },
    },
    { $sort: { totalIssues: -1, _id: 1 } },
    { $limit: 50 },
  ]);

  const users = await User.find({ _id: { $in: grouped.map((record) => record._id) } })
    .select('name email')
    .lean();
  const usersById = new Map(users.map((user) => [user._id.toString(), user]));
  return grouped
    .map((record) => {
      const user = usersById.get(record._id.toString());
      return {
        user: user ? { id: user._id, name: user.name, email: user.email } : null,
        totalIssues: record.totalIssues,
        openIssues: record.openIssues,
        inProgressIssues: record.inProgressIssues,
        testingIssues: record.testingIssues,
        verifiedIssues: record.verifiedIssues,
        resolvedIssues: record.resolvedIssues,
      };
    })
    .filter((record) => record.user);
}

async function getTestingSummary(projectIds, extraExecutionFilter = {}) {
  if (projectIds.length === 0) {
    return {
      totalCases: 0,
      executedCount: 0,
      passedCount: 0,
      failedCount: 0,
      blockedCount: 0,
      passRate: 0,
      recentExecutions: [],
    };
  }

  const execMatch = { project: { $in: projectIds }, ...extraExecutionFilter };
  const [totalCases, groupedExecs, recentExecutions] = await Promise.all([
    TestCase.countDocuments({ project: { $in: projectIds } }),
    TestExecution.aggregate([
      { $match: execMatch },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    TestExecution.find(execMatch)
      .sort({ executedAt: -1 })
      .limit(10)
      .populate('issue', 'issueId title status')
      .populate('executedBy', 'name email')
      .lean(),
  ]);

  const map = new Map(groupedExecs.map(({ _id, count }) => [_id, count]));
  const passedCount = map.get('Passed') ?? 0;
  const failedCount = map.get('Failed') ?? 0;
  const blockedCount = map.get('Blocked') ?? 0;
  const executedCount = passedCount + failedCount + blockedCount;
  const passRate = executedCount === 0 ? 0 : Math.round((passedCount / executedCount) * 100);

  return {
    totalCases,
    executedCount,
    passedCount,
    failedCount,
    blockedCount,
    passRate,
    recentExecutions,
  };
}

export async function getDashboardStats(userId, projectId) {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const accessFilter = projectId
    ? { _id: projectId, ...projectAccessQuery(userId) }
    : projectAccessQuery(userId);

  const accessibleProjects = await Project.find(accessFilter)
    .select('name key owner members')
    .populate('owner', 'name')
    .lean();

  if (projectId && accessibleProjects.length === 0) {
    throw new ApiError(404, 'Project not found');
  }

  const managedProjects = accessibleProjects.filter(
    (project) => (project.owner?._id ?? project.owner)?.toString() === userId.toString(),
  );
  const accessibleIds = accessibleProjects.map(({ _id }) => _id);
  const managedIds = managedProjects.map(({ _id }) => _id);

  const developerIds = new Set();
  const testerIds = new Set();
  let userIsTesterAnywhere = false;
  let userIsDeveloperAnywhere = false;
  for (const project of accessibleProjects) {
    for (const member of project.members ?? []) {
      const mid = member.user?.toString();
      if (!mid) continue;
      if (member.role === 'developer') {
        developerIds.add(mid);
        if (mid === userId.toString()) userIsDeveloperAnywhere = true;
      } else if (member.role === 'tester') {
        testerIds.add(mid);
        if (mid === userId.toString()) userIsTesterAnywhere = true;
      }
    }
  }

  const effectiveRole = projectId
    ? getUserProjectRole(accessibleProjects[0], userId)
    : managedIds.length > 0
      ? 'manager'
      : userIsTesterAnywhere && !userIsDeveloperAnywhere
        ? 'tester'
        : 'developer';

  const allIssuesMatch = { project: { $in: accessibleIds } };
  const devAssignedMatch = {
    ...allIssuesMatch,
    $or: [{ assignedDeveloper: userObjectId }, { assignedTo: userObjectId }],
  };
  const testerAssignedMatch = {
    ...allIssuesMatch,
    assignedTester: userObjectId,
  };
  const reportedByMeMatch = {
    ...allIssuesMatch,
    reportedBy: userObjectId,
    type: 'Bug',
  };

  const trendFrom = new Date();
  trendFrom.setUTCDate(trendFrom.getUTCDate() - 13);
  trendFrom.setUTCHours(0, 0, 0, 0);

  const [
    issues,
    devAssignedCounts,
    testerAssignedCounts,
    reportedCounts,
    distributions,
    trends,
    projectProgress,
    developerWorkload,
    testerWorkload,
    testingSummary,
    myTestingSummary,
    upcomingDeadlines,
    recentTesterFeedback,
  ] = await Promise.all([
    getIssueCounts(allIssuesMatch),
    getIssueCounts(devAssignedMatch),
    getIssueCounts(testerAssignedMatch),
    getIssueCounts(reportedByMeMatch),
    getDistributions(allIssuesMatch),
    getTrends(allIssuesMatch, trendFrom),
    getProjectProgress(managedProjects.length > 0 ? managedProjects : accessibleProjects),
    getWorkloadByField(managedIds.length > 0 ? managedIds : accessibleIds, 'assignedDeveloper'),
    getWorkloadByField(managedIds.length > 0 ? managedIds : accessibleIds, 'assignedTester'),
    getTestingSummary(accessibleIds),
    getTestingSummary(accessibleIds, { executedBy: userObjectId }),
    Issue.find({
      project: { $in: managedIds.length > 0 ? managedIds : accessibleIds },
      ...(effectiveRole === 'manager'
        ? {}
        : effectiveRole === 'tester'
          ? { assignedTester: userObjectId }
          : { $or: [{ assignedDeveloper: userObjectId }, { assignedTo: userObjectId }] }),
      deadline: { $gte: new Date() },
      status: { $nin: TERMINAL_ISSUE_STATUSES },
    })
      .sort({ deadline: 1 })
      .limit(5)
      .populate('project', 'name key')
      .populate('assignedDeveloper', 'name email')
      .populate('assignedTester', 'name email')
      .populate('assignedTo', 'name email')
      .lean(),
    Issue.find({
      ...devAssignedMatch,
      testingFeedback: { $ne: '' },
    })
      .sort({ updatedAt: -1 })
      .limit(5)
      .select('issueId title status testingFeedback updatedAt project')
      .populate('project', 'name key')
      .lean(),
  ]);

  const totalIssues = issues.totalIssues;
  const closedPercentage =
    totalIssues === 0 ? 0 : Math.round((issues.closedIssues / totalIssues) * 100);

  return {
    role: effectiveRole,
    projects: {
      totalAccessible: accessibleProjects.length,
      totalManaged: managedProjects.length,
      totalJoined: accessibleProjects.filter(
        (project) => (project.owner?._id ?? project.owner)?.toString() !== userId.toString(),
      ).length,
      totalDevelopers: developerIds.size,
      totalTesters: testerIds.size,
      progress: projectProgress,
    },
    issues: {
      ...issues,
      closedPercentage,
      totalAssigned: devAssignedCounts.totalIssues,
      assignedTasksCount: devAssignedCounts.totalDevTasks ?? 0,
      assignedBugsCount: devAssignedCounts.reportedBugs ?? 0,
      pendingAssigned: devAssignedCounts.openIssues + devAssignedCounts.assignedIssues,
      inProgressAssigned: devAssignedCounts.inProgressIssues,
      reopenedAssigned: devAssignedCounts.reopenedIssues,
      submittedForTestingAssigned:
        devAssignedCounts.readyForTestingIssues + devAssignedCounts.testingIssues,
      resolvedAssigned: devAssignedCounts.closedIssues + devAssignedCounts.verifiedIssues,
      overdueAssigned: devAssignedCounts.overdueIssues,
      reportedByMe: reportedCounts.totalIssues,
    },
    recentTesterFeedback,
    testing: {
      assignedTasks: testerAssignedCounts.totalIssues,
      readyForTesting: testerAssignedCounts.readyForTestingIssues,
      underTesting: testerAssignedCounts.testingIssues,
      verifiedCount: testerAssignedCounts.verifiedIssues,
      reopenedCount: testerAssignedCounts.reopenedIssues,
      overdueTesting: testerAssignedCounts.overdueIssues,
      ...testingSummary,
      myExecutions: myTestingSummary,
    },
    charts: {
      status: distributions.status,
      priority: distributions.priority,
      trends,
      workload: developerWorkload,
      developerWorkload,
      testerWorkload,
    },
    upcomingDeadlines,
  };
}

export async function getProjectAnalytics(userId, projectId) {
  const project = await Project.findOne({
    _id: projectId,
    ...projectAccessQuery(userId),
  })
    .select('name key owner members')
    .populate('owner', 'name')
    .lean();
  if (!project) throw new ApiError(404, 'Project not found');

  const match = { project: project._id };
  const trendFrom = new Date();
  trendFrom.setUTCDate(trendFrom.getUTCDate() - 13);
  trendFrom.setUTCHours(0, 0, 0, 0);

  const [issues, distributions, trends, developerWorkload, testerWorkload, progress, testing] =
    await Promise.all([
      getIssueCounts(match),
      getDistributions(match),
      getTrends(match, trendFrom),
      getWorkloadByField([project._id], 'assignedDeveloper'),
      getWorkloadByField([project._id], 'assignedTester'),
      getProjectProgress([project]),
      getTestingSummary([project._id]),
    ]);

  return {
    project: {
      id: project._id,
      name: project.name,
      key: project.key,
      role: getUserProjectRole(project, userId),
      memberCount: 1 + project.members.length,
    },
    issues,
    testing,
    charts: {
      status: distributions.status,
      priority: distributions.priority,
      trends,
      workload: developerWorkload,
      developerWorkload,
      testerWorkload,
      progress: progress[0],
    },
  };
}

export async function getDashboardActivity(userId, { projectId, page, limit }) {
  const projectIds = projectId
    ? await Project.distinct('_id', { _id: projectId, ...projectAccessQuery(userId) })
    : await Project.distinct('_id', projectAccessQuery(userId));
  const filter = { project: { $in: projectIds } };
  const [activities, total] = await Promise.all([
    Activity.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('performedBy', 'name email')
      .populate('issue', 'issueId title')
      .populate('project', 'name key')
      .lean(),
    Activity.countDocuments(filter),
  ]);
  return {
    activities,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}
