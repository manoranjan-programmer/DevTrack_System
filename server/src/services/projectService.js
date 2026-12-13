import mongoose from 'mongoose';
import { TERMINAL_ISSUE_STATUSES } from '../constants/rolesAndStatuses.js';
import { Activity } from '../models/Activity.js';
import { Issue } from '../models/Issue.js';
import { Project } from '../models/Project.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { getUserProjectRole, projectAccessQuery, recordActivity } from '../utils/projectAccess.js';

function projectSummaryAggregation(projectIds) {
  return mongoose.connection.db
    .collection('issues')
    .aggregate([
      { $match: { project: { $in: projectIds } } },
      {
        $group: {
          _id: '$project',
          totalIssues: { $sum: 1 },
          closedIssues: {
            $sum: { $cond: [{ $in: ['$status', TERMINAL_ISSUE_STATUSES] }, 1, 0] },
          },
          openIssues: {
            $sum: { $cond: [{ $not: [{ $in: ['$status', TERMINAL_ISSUE_STATUSES] }] }, 1, 0] },
          },
          totalDevTasks: {
            $sum: { $cond: [{ $ne: ['$type', 'Bug'] }, 1, 0] },
          },
          assignedTasks: {
            $sum: {
              $cond: [{ $and: [{ $ne: ['$type', 'Bug'] }, { $eq: ['$status', 'Assigned'] }] }, 1, 0],
            },
          },
          inProgressTasks: {
            $sum: {
              $cond: [
                { $and: [{ $ne: ['$type', 'Bug'] }, { $eq: ['$status', 'In Progress'] }] },
                1,
                0,
              ],
            },
          },
          readyForTestingTasks: {
            $sum: {
              $cond: [
                { $and: [{ $ne: ['$type', 'Bug'] }, { $eq: ['$status', 'Ready for Testing'] }] },
                1,
                0,
              ],
            },
          },
          testingTasks: {
            $sum: {
              $cond: [{ $and: [{ $ne: ['$type', 'Bug'] }, { $eq: ['$status', 'Testing'] }] }, 1, 0],
            },
          },
          verifiedTasks: {
            $sum: {
              $cond: [{ $and: [{ $ne: ['$type', 'Bug'] }, { $eq: ['$status', 'Verified'] }] }, 1, 0],
            },
          },
          closedTasks: {
            $sum: {
              $cond: [
                { $and: [{ $ne: ['$type', 'Bug'] }, { $in: ['$status', TERMINAL_ISSUE_STATUSES] }] },
                1,
                0,
              ],
            },
          },
          unresolvedBlockingBugs: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$type', 'Bug'] },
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
    ])
    .toArray();
}

export async function listAccessibleProjects(userId, { search, status, page, limit }) {
  const filter = projectAccessQuery(userId);
  if (status) filter.status = status;
  if (search) {
    filter.$and = [
      projectAccessQuery(userId),
      {
        $or: [
          { name: { $regex: escapeRegex(search), $options: 'i' } },
          { key: { $regex: escapeRegex(search), $options: 'i' } },
        ],
      },
    ];
    delete filter.$or;
  }

  const [projects, total] = await Promise.all([
    Project.find(filter)
      .sort({ updatedAt: -1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('owner', 'name email')
      .populate('members.user', 'name email')
      .lean(),
    Project.countDocuments(filter),
  ]);
  const summaries = await projectSummaryAggregation(projects.map((project) => project._id));
  const byProjectId = new Map(summaries.map((summary) => [summary._id.toString(), summary]));

  return {
    projects: projects.map((project) =>
      withSummary(project, byProjectId.get(project._id.toString()), userId),
    ),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}

export async function createProject(ownerId, details) {
  try {
    return await Project.create({ ...details, owner: ownerId });
  } catch (error) {
    if (error?.code === 11000) throw new ApiError(409, 'A project with that key already exists');
    throw error;
  }
}

export async function getAccessibleProject(userId, projectId) {
  const project = await Project.findOne({
    _id: projectId,
    ...projectAccessQuery(userId),
  })
    .populate('owner', 'name email')
    .populate('members.user', 'name email');
  if (!project) throw new ApiError(404, 'Project not found');

  const [summary] = await projectSummaryAggregation([project._id]);
  return withSummary(project.toObject(), summary, userId);
}

export async function updateOwnedProject(userId, projectId, updates) {
  let project = await Project.findOne({ _id: projectId, owner: userId });
  if (!project) throw new ApiError(404, 'Project not found');

  const updatedStartDate = updates.startDate ?? project.startDate;
  const updatedDeadline = updates.deadline === undefined ? project.deadline : updates.deadline;
  if (updatedStartDate && updatedDeadline && updatedDeadline < updatedStartDate) {
    throw new ApiError(400, 'Deadline must not be before the start date');
  }

  if (updates.status === 'completed') {
    const [summary] = await projectSummaryAggregation([project._id]);
    const totalDevTasks = summary?.totalDevTasks ?? 0;
    const closedTasks = summary?.closedTasks ?? 0;
    const unresolvedBugs = summary?.unresolvedBlockingBugs ?? 0;
    if (totalDevTasks === 0 || closedTasks < totalDevTasks) {
      throw new ApiError(
        400,
        'All development tasks must be closed before marking the project as completed',
      );
    }
    if (unresolvedBugs > 0) {
      throw new ApiError(
        400,
        'All blocking bugs must be resolved and closed before marking the project as completed',
      );
    }
  }

  Object.assign(project, updates);
  try {
    project = await project.save();
  } catch (error) {
    if (error?.code === 11000) throw new ApiError(409, 'A project with that key already exists');
    throw error;
  }

  return getAccessibleProject(userId, project.id);
}

export async function deleteOwnedProject(userId, projectId) {
  const project = await Project.findOne({ _id: projectId, owner: userId });
  if (!project) throw new ApiError(404, 'Project not found');

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const issueIds = await getProjectIssueIds(project._id, session);
      await mongoose.connection.db
        .collection('comments')
        .deleteMany({ issue: { $in: issueIds.map(({ _id }) => _id) } }, { session });
      await mongoose.connection.db
        .collection('submissions')
        .deleteMany({ project: project._id }, { session });
      await mongoose.connection.db
        .collection('notifications')
        .deleteMany({ project: project._id }, { session });
      await mongoose.connection.db
        .collection('testexecutions')
        .deleteMany({ project: project._id }, { session });
      await mongoose.connection.db
        .collection('testcases')
        .deleteMany({ project: project._id }, { session });
      await mongoose.connection.db
        .collection('activities')
        .deleteMany({ project: project._id }, { session });
      await mongoose.connection.db.collection('issues').deleteMany({ project: project._id }, { session });
      await Project.deleteOne({ _id: project._id }, { session });
    });
  } catch (error) {
    if (error?.codeName === 'IllegalOperation' || error?.code === 20) {
      await deleteProjectRecordsWithoutTransaction(project._id);
      return;
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function listProjectMembers(userId, projectId) {
  const project = await Project.findOne({
    _id: projectId,
    ...projectAccessQuery(userId),
  })
    .populate('owner', 'name email')
    .populate('members.user', 'name email')
    .lean();
  if (!project) throw new ApiError(404, 'Project not found');

  const projectIssues = await Issue.find({ project: project._id })
    .select('assignedDeveloper assignedTester assignedTo status')
    .lean();

  const statsByUserId = new Map();
  const addStat = (uid, isCompleted) => {
    if (!uid) return;
    const key = uid.toString();
    const current = statsByUserId.get(key) ?? { assignedCount: 0, pendingCount: 0, completedCount: 0 };
    current.assignedCount += 1;
    if (isCompleted) current.completedCount += 1;
    else current.pendingCount += 1;
    statsByUserId.set(key, current);
  };

  for (const issue of projectIssues) {
    const devId = issue.assignedDeveloper ?? issue.assignedTo;
    const isCompleted = TERMINAL_ISSUE_STATUSES.includes(issue.status);
    const isTesterDone = ['Verified', ...TERMINAL_ISSUE_STATUSES].includes(issue.status);
    addStat(devId, isCompleted);
    if (issue.assignedTester && (!devId || issue.assignedTester.toString() !== devId.toString())) {
      addStat(issue.assignedTester, isTesterDone);
    }
  }

  const withStats = (userObj, role, joinedAt) => {
    const uid = (userObj?._id ?? userObj?.id)?.toString();
    const stats = statsByUserId.get(uid) ?? { assignedCount: 0, pendingCount: 0, completedCount: 0 };
    return {
      user: userObj,
      role,
      joinedAt,
      ...stats,
    };
  };

  return [
    withStats(project.owner, 'manager', project.createdAt),
    ...project.members
      .filter((member) => member.user)
      .map((member) => withStats(member.user, member.role, member.joinedAt)),
  ];
}

export async function addProjectMember(managerId, projectId, emailOrPayload, maybeRole) {
  const email = typeof emailOrPayload === 'string' ? emailOrPayload : emailOrPayload.email;
  const role =
    (typeof emailOrPayload === 'object' ? emailOrPayload.role : maybeRole) || 'developer';

  const project = await Project.findOne({ _id: projectId, owner: managerId });
  if (!project) throw new ApiError(404, 'Project not found');

  const user = await User.findOne({ email }).select('_id name email');
  if (!user) throw new ApiError(404, 'Registered user not found');
  if (user._id.equals(project.owner)) throw new ApiError(409, 'Project owner is already a manager');
  if (project.members.some((member) => member.user.equals(user._id))) {
    throw new ApiError(409, 'User is already a project member');
  }

  project.members.push({ user: user._id, role });
  await project.save();
  return {
    user,
    role,
    joinedAt: project.members.at(-1).joinedAt,
    assignedCount: 0,
    pendingCount: 0,
    completedCount: 0,
  };
}

export async function updateProjectMemberRole(managerId, projectId, userId, newRole) {
  const project = await Project.findOne({ _id: projectId, owner: managerId }).populate(
    'members.user',
    'name email',
  );
  if (!project) throw new ApiError(404, 'Project not found');
  if (project.owner.equals(userId)) {
    throw new ApiError(400, 'The project owner role cannot be changed');
  }

  const member = project.members.find((entry) => {
    const memberId = entry.user?._id ?? entry.user;
    return memberId && memberId.equals(userId);
  });
  if (!member) throw new ApiError(404, 'Project member not found');

  const previousRole = member.role;
  if (previousRole === newRole) {
    return { user: member.user, role: member.role, joinedAt: member.joinedAt };
  }

  // Safely unassign active role-specific issue assignments before switching role.
  if (previousRole === 'developer' && newRole !== 'developer') {
    const devIssues = await Issue.find({
      project: project._id,
      status: { $nin: TERMINAL_ISSUE_STATUSES },
      $or: [{ assignedDeveloper: userId }, { assignedTo: userId }],
    })
      .select('_id')
      .lean();
    if (devIssues.length > 0) {
      await Issue.updateMany(
        { _id: { $in: devIssues.map((i) => i._id) } },
        { $set: { assignedDeveloper: null, assignedTo: null, updatedAt: new Date() } },
      );
      await Activity.insertMany(
        devIssues.map((issue) => ({
          project: project._id,
          issue: issue._id,
          performedBy: managerId,
          action: 'developer_assigned',
          previousValue: userId,
          newValue: null,
        })),
      );
    }
  }

  if (previousRole === 'tester' && newRole !== 'tester') {
    const testerIssues = await Issue.find({
      project: project._id,
      status: { $nin: TERMINAL_ISSUE_STATUSES },
      assignedTester: userId,
    })
      .select('_id')
      .lean();
    if (testerIssues.length > 0) {
      await Issue.updateMany(
        { _id: { $in: testerIssues.map((i) => i._id) } },
        { $set: { assignedTester: null, updatedAt: new Date() } },
      );
      await Activity.insertMany(
        testerIssues.map((issue) => ({
          project: project._id,
          issue: issue._id,
          performedBy: managerId,
          action: 'tester_assigned',
          previousValue: userId,
          newValue: null,
        })),
      );
    }
  }

  member.role = newRole;
  await project.save();
  await recordActivity({
    projectId: project._id,
    performedBy: managerId,
    action: 'role_changed',
    previousValue: `${userId}:${previousRole}`,
    newValue: `${userId}:${newRole}`,
  });

  return { user: member.user, role: member.role, joinedAt: member.joinedAt };
}

export async function removeProjectMember(managerId, projectId, userId) {
  const project = await Project.findOne({ _id: projectId, owner: managerId });
  if (!project) throw new ApiError(404, 'Project not found');
  if (project.owner.equals(userId)) throw new ApiError(400, 'The project owner cannot be removed');

  const memberExists = project.members.some((member) => member.user.equals(userId));
  if (!memberExists) throw new ApiError(404, 'Project member not found');

  const [devIssues, testerIssues] = await Promise.all([
    Issue.find({
      project: project._id,
      $or: [{ assignedDeveloper: userId }, { assignedTo: userId }],
    })
      .select('_id')
      .lean(),
    Issue.find({ project: project._id, assignedTester: userId }).select('_id').lean(),
  ]);

  if (devIssues.length > 0) {
    await Issue.updateMany(
      { _id: { $in: devIssues.map((i) => i._id) } },
      { $set: { assignedDeveloper: null, assignedTo: null, updatedAt: new Date() } },
    );
    await Activity.insertMany(
      devIssues.map((issue) => ({
        project: project._id,
        issue: issue._id,
        performedBy: managerId,
        action: 'assignment_changed',
        previousValue: userId,
        newValue: null,
      })),
    );
  }

  if (testerIssues.length > 0) {
    await Issue.updateMany(
      { _id: { $in: testerIssues.map((i) => i._id) } },
      { $set: { assignedTester: null, updatedAt: new Date() } },
    );
    await Activity.insertMany(
      testerIssues.map((issue) => ({
        project: project._id,
        issue: issue._id,
        performedBy: managerId,
        action: 'tester_assigned',
        previousValue: userId,
        newValue: null,
      })),
    );
  }

  project.members = project.members.filter((member) => !member.user.equals(userId));
  await project.save();
}

function withSummary(project, summary, userId) {
  const totalIssues = summary?.totalIssues ?? 0;
  const closedIssues = summary?.closedIssues ?? 0;
  const totalDevTasks = summary?.totalDevTasks ?? 0;
  const closedTasks = summary?.closedTasks ?? 0;
  const developersCount = (project.members ?? []).filter((m) => m.role === 'developer').length;
  const testersCount = (project.members ?? []).filter((m) => m.role === 'tester').length;
  const completionPercentage =
    totalDevTasks > 0
      ? Math.round((closedTasks / totalDevTasks) * 100)
      : totalIssues === 0
        ? 0
        : Math.round((closedIssues / totalIssues) * 100);
  return {
    ...project,
    myRole: getUserProjectRole(project, userId),
    memberCount: 1 + (project.members?.length ?? 0),
    developersCount,
    testersCount,
    totalIssues,
    openIssues: summary?.openIssues ?? 0,
    closedIssues,
    resolvedIssues: closedIssues,
    totalDevTasks,
    assignedTasks: summary?.assignedTasks ?? 0,
    inProgressTasks: summary?.inProgressTasks ?? 0,
    readyForTestingTasks: summary?.readyForTestingTasks ?? 0,
    testingTasks: summary?.testingTasks ?? 0,
    verifiedTasks: summary?.verifiedTasks ?? 0,
    closedTasks,
    unresolvedBlockingBugs: summary?.unresolvedBlockingBugs ?? 0,
    completionPercentage,
  };
}

async function getProjectIssueIds(projectId, session) {
  return mongoose.connection.db
    .collection('issues')
    .find({ project: projectId }, { session, projection: { _id: 1 } })
    .toArray();
}

async function deleteProjectRecordsWithoutTransaction(projectId) {
  const issueIds = await getProjectIssueIds(projectId);
  await mongoose.connection.db
    .collection('comments')
    .deleteMany({ issue: { $in: issueIds.map(({ _id }) => _id) } });
  await mongoose.connection.db.collection('submissions').deleteMany({ project: projectId });
  await mongoose.connection.db.collection('notifications').deleteMany({ project: projectId });
  await mongoose.connection.db.collection('testexecutions').deleteMany({ project: projectId });
  await mongoose.connection.db.collection('testcases').deleteMany({ project: projectId });
  await mongoose.connection.db.collection('activities').deleteMany({ project: projectId });
  await mongoose.connection.db.collection('issues').deleteMany({ project: projectId });
  await Project.deleteOne({ _id: projectId });
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
