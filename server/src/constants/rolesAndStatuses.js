export const PROJECT_ROLES = Object.freeze(['manager', 'developer', 'tester']);
export const ASSIGNABLE_PROJECT_ROLES = Object.freeze(['developer', 'tester']);

export const ISSUE_STATUSES = Object.freeze([
  'Open',
  'Assigned',
  'In Progress',
  'Ready for Testing',
  'Testing',
  'Verified',
  'Reopened',
  'Closed',
  'Resolved',
]);

export const BOARD_STATUSES = Object.freeze([
  'Open',
  'Assigned',
  'In Progress',
  'Ready for Testing',
  'Testing',
  'Verified',
  'Reopened',
  'Closed',
]);

export const TERMINAL_ISSUE_STATUSES = Object.freeze(['Closed', 'Resolved']);

export const TEST_CASE_STATUSES = Object.freeze(['Not Executed', 'Passed', 'Failed', 'Blocked']);
