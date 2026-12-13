export const BOARD_STATUSES = [
  'Open',
  'Assigned',
  'In Progress',
  'Ready for Testing',
  'Testing',
  'Verified',
  'Reopened',
  'Closed',
];

export const ALL_ISSUE_STATUSES = [...BOARD_STATUSES, 'Resolved'];

export function allowedStatusTransitions(issue, roleOrIsManager, userId) {
  if (!issue) return [];
  const role =
    typeof roleOrIsManager === 'boolean'
      ? roleOrIsManager
        ? 'manager'
        : 'developer'
      : roleOrIsManager;

  const devId =
    issue.assignedDeveloper?.id ||
    issue.assignedDeveloper?._id ||
    issue.assignedDeveloper ||
    issue.assignedTo?.id ||
    issue.assignedTo?._id ||
    issue.assignedTo;
  const testerId =
    issue.assignedTester?.id || issue.assignedTester?._id || issue.assignedTester;

  if (role === 'manager') {
    if (issue.status === 'Verified') return ['Closed', 'Reopened'];
    if (issue.status === 'Closed' || issue.status === 'Resolved') return ['Reopened'];
    return [];
  }

  if (role === 'developer') {
    if (!devId || String(devId) !== String(userId)) return [];
    if (issue.status === 'Assigned' || issue.status === 'Reopened') return ['In Progress'];
    if (issue.status === 'In Progress') return ['Ready for Testing'];
    return [];
  }

  if (role === 'tester') {
    if (!testerId || String(testerId) !== String(userId)) return [];
    if (issue.status === 'Ready for Testing') return ['Testing'];
    if (issue.status === 'Testing') return ['Verified', 'Reopened'];
    return [];
  }

  return [];
}
