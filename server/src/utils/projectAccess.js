import { Activity } from '../models/Activity.js';

export function projectAccessQuery(userId) {
  return {
    $or: [{ owner: userId }, { 'members.user': userId }],
  };
}

export function getUserProjectRole(project, userId) {
  if (!project || !userId) return null;
  const ownerId = project.owner?._id ?? project.owner;
  if (ownerId && ownerId.toString() === userId.toString()) {
    return 'manager';
  }
  const member = (project.members ?? []).find((entry) => {
    const memberId = entry.user?._id ?? entry.user;
    return memberId && memberId.toString() === userId.toString();
  });
  return member ? member.role : null;
}

export function isProjectManager(project, userId) {
  return getUserProjectRole(project, userId) === 'manager';
}

export async function recordActivity({
  projectId,
  issueId = null,
  performedBy,
  action,
  previousValue = null,
  newValue = null,
}) {
  await Activity.create({
    project: projectId,
    issue: issueId,
    performedBy,
    action,
    previousValue,
    newValue,
  });
}
