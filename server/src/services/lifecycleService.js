import { TERMINAL_ISSUE_STATUSES } from '../constants/rolesAndStatuses.js';
import { Issue } from '../models/Issue.js';
import { Submission } from '../models/Submission.js';
import { TestCase } from '../models/TestCase.js';
import { ApiError } from '../utils/ApiError.js';
import { getUserProjectRole, recordActivity } from '../utils/projectAccess.js';
import { createNotifications } from './notificationService.js';

const developerTransitions = new Map([
  ['Assigned', new Set(['In Progress'])],
  ['Reopened', new Set(['In Progress'])],
  ['In Progress', new Set(['Ready for Testing'])],
]);

const testerTransitions = new Map([
  ['Ready for Testing', new Set(['Testing'])],
  ['Testing', new Set(['Verified', 'Reopened'])],
]);

const managerTransitions = new Map([
  ['Open', new Set(['Assigned'])],
  ['Verified', new Set(['Closed', 'Reopened'])],
  ['Closed', new Set(['Reopened'])],
  ['Resolved', new Set(['Reopened'])],
]);

async function assertRequiredTestsPassed(issue) {
  const requiredCases = await TestCase.find({ issue: issue._id, required: true }).lean();
  if (requiredCases.length === 0) {
    throw new ApiError(
      400,
      'At least one required test case must be created and passed before verification or closure',
    );
  }
  const currentAttempt = issue.testAttempt || 1;
  const incompleteOrFailed = requiredCases.filter(
    (tc) => tc.testAttempt !== currentAttempt || tc.status !== 'Passed',
  );
  if (incompleteOrFailed.length > 0) {
    throw new ApiError(
      400,
      'All required test cases for the current fix attempt must pass before verification or closure',
    );
  }
}

async function assertNoUnresolvedBlockingBugs(issue) {
  if (issue.type === 'Bug') return;
  const unresolvedBugs = await Issue.countDocuments({
    relatedTask: issue._id,
    type: 'Bug',
    status: { $nin: TERMINAL_ISSUE_STATUSES },
  });
  if (unresolvedBugs > 0) {
    throw new ApiError(
      400,
      'Cannot close development task while linked bugs remain unresolved',
    );
  }
}

export async function executeStatusTransition(
  issue,
  userId,
  {
    status,
    implementationNotes,
    resolutionNotes,
    testingInstructions,
    testingAppUrl,
    completionConfirmed,
    prUrl,
    testingFeedback,
  },
) {
  const role = getUserProjectRole(issue.project, userId);
  if (!role) throw new ApiError(404, 'Issue not found');

  const previousStatus = issue.status;
  if (previousStatus === status) {
    throw new ApiError(400, 'Issue is already in the requested status');
  }

  const projectId = issue.project?._id ?? issue.project;
  const managerId = issue.project?.owner;
  const devId = issue.assignedDeveloper ?? issue.assignedTo;
  const testerId = issue.assignedTester;
  const isAssignedDev = Boolean(devId && devId.equals(userId));
  const isAssignedTester = Boolean(testerId && testerId.equals(userId));

  let action = 'status_changed';
  const notificationsToCreate = [];

  if (role === 'manager') {
    if (!managerTransitions.get(previousStatus)?.has(status)) {
      throw new ApiError(400, 'Invalid issue status transition for manager');
    }
    if (status === 'Assigned') {
      if (!devId) {
        throw new ApiError(400, 'Assign a developer before moving issue to Assigned');
      }
    } else if (status === 'Closed') {
      if (!issue.verifiedAt) {
        throw new ApiError(400, 'Issue must be verified by the assigned tester before closing');
      }
      await assertRequiredTestsPassed(issue);
      await assertNoUnresolvedBlockingBugs(issue);
      issue.closedAt = new Date();
      issue.closedBy = userId;
      issue.resolvedAt = issue.resolvedAt ?? new Date();
      action = 'issue_closed';

      if (devId) {
        notificationsToCreate.push({
          recipient: devId,
          project: projectId,
          issue: issue._id,
          actor: userId,
          type: 'issue_closed',
          title: `${issue.issueId} closed`,
          message: `The manager approved and closed ${issue.issueId}.`,
        });
      }
      if (testerId) {
        notificationsToCreate.push({
          recipient: testerId,
          project: projectId,
          issue: issue._id,
          actor: userId,
          type: 'issue_closed',
          title: `${issue.issueId} closed`,
          message: `The manager approved and closed ${issue.issueId}.`,
        });
      }
    } else if (status === 'Reopened') {
      issue.reopenCount = (issue.reopenCount ?? 0) + 1;
      issue.verifiedAt = null;
      issue.verifiedBy = null;
      issue.closedAt = null;
      issue.closedBy = null;
      issue.resolvedAt = null;
      issue.legacyResolution = false;
      if (testingFeedback?.trim()) issue.testingFeedback = testingFeedback.trim();
      action = 'issue_reopened';

      if (devId) {
        notificationsToCreate.push({
          recipient: devId,
          project: projectId,
          issue: issue._id,
          actor: userId,
          type: 'testing_failed',
          title: `${issue.issueId} reopened by manager`,
          message: issue.testingFeedback || `Manager reopened ${issue.title} for additional work.`,
        });
      }
    }
  } else if (role === 'developer') {
    if (!isAssignedDev) {
      throw new ApiError(403, 'Only the assigned developer can update this issue');
    }
    if (!developerTransitions.get(previousStatus)?.has(status)) {
      throw new ApiError(400, 'Invalid issue status transition');
    }
    if (status === 'Ready for Testing') {
      const notes = resolutionNotes?.trim() || issue.resolutionNotes?.trim();
      const instructions = testingInstructions?.trim() || issue.testingInstructions?.trim();
      if (!notes) {
        throw new ApiError(
          400,
          'Implementation summary or resolution notes are required when submitting for testing',
        );
      }
      if (!instructions) {
        throw new ApiError(400, 'Testing instructions are required when submitting for testing');
      }
      if (completionConfirmed !== true) {
        throw new ApiError(400, 'Completion confirmation is required before submitting for testing');
      }

      const nextAttempt = (issue.testAttempt ?? 0) + 1;
      const appUrl = (testingAppUrl !== undefined ? testingAppUrl : issue.testingAppUrl || issue.project?.testingUrl || '').trim();
      const submittedAt = new Date();

      // Atomic status guard prevents duplicate concurrent submissions from In Progress.
      const locked = await Issue.findOneAndUpdate(
        { _id: issue._id, status: 'In Progress' },
        {
          $set: {
            status: 'Ready for Testing',
            resolutionNotes: notes,
            implementationNotes: implementationNotes?.trim() || issue.implementationNotes || notes,
            testingInstructions: instructions,
            testingAppUrl: appUrl,
            ...(prUrl !== undefined ? { prUrl: prUrl.trim() } : {}),
            testAttempt: nextAttempt,
            submittedForTestingAt: submittedAt,
            verifiedAt: null,
            verifiedBy: null,
          },
        },
        { new: true },
      );

      if (!locked) {
        throw new ApiError(409, 'Issue has already been submitted or changed status');
      }

      Object.assign(issue, {
        status: locked.status,
        resolutionNotes: locked.resolutionNotes,
        implementationNotes: locked.implementationNotes,
        testingInstructions: locked.testingInstructions,
        testingAppUrl: locked.testingAppUrl,
        prUrl: locked.prUrl,
        testAttempt: locked.testAttempt,
        submittedForTestingAt: locked.submittedForTestingAt,
        verifiedAt: null,
        verifiedBy: null,
      });

      await Submission.create({
        project: projectId,
        issue: issue._id,
        submittedBy: userId,
        attemptNumber: nextAttempt,
        implementationSummary: notes,
        testingInstructions: instructions,
        prUrl: locked.prUrl || '',
        testingAppUrl: appUrl,
        completionConfirmed: true,
        submittedAt,
      });

      if (nextAttempt > 1) {
        await TestCase.updateMany(
          { issue: issue._id },
          {
            $set: {
              status: 'Not Executed',
              actualResult: '',
              remarks: '',
              executedBy: null,
              executedAt: null,
              testAttempt: nextAttempt,
            },
          },
        );
      }

      action = issue.type === 'Bug' ? 'fix_submitted' : 'fix_submitted';
      const notifType = issue.type === 'Bug' ? 'fix_submitted' : 'submission_received';

      if (managerId) {
        notificationsToCreate.push({
          recipient: managerId,
          project: projectId,
          issue: issue._id,
          actor: userId,
          type: testerId ? notifType : 'tester_required',
          title: testerId
            ? `${issue.issueId} submitted for testing`
            : `Tester assignment required for ${issue.issueId}`,
          message: testerId
            ? `Developer submitted ${issue.title} (Attempt #${nextAttempt}) for QA testing.`
            : `Developer submitted ${issue.title}, but no tester is assigned yet.`,
        });
      }
      if (testerId) {
        notificationsToCreate.push({
          recipient: testerId,
          project: projectId,
          issue: issue._id,
          actor: userId,
          type: notifType,
          title: `${issue.issueId} ready for testing`,
          message: `Developer submitted ${issue.title} (Attempt #${nextAttempt}) to your Testing Queue.`,
        });
      }
    }
  } else if (role === 'tester') {
    if (!isAssignedTester) {
      throw new ApiError(403, 'Only the assigned tester can test or verify this issue');
    }
    if (!testerTransitions.get(previousStatus)?.has(status)) {
      throw new ApiError(400, 'Invalid issue status transition for tester');
    }
    if (status === 'Testing') {
      issue.testingStartedAt = new Date();
      if (managerId) {
        notificationsToCreate.push({
          recipient: managerId,
          project: projectId,
          issue: issue._id,
          actor: userId,
          type: 'testing_started',
          title: `Testing started on ${issue.issueId}`,
          message: `Tester started QA testing for ${issue.title}.`,
        });
      }
      if (devId) {
        notificationsToCreate.push({
          recipient: devId,
          project: projectId,
          issue: issue._id,
          actor: userId,
          type: 'testing_started',
          title: `Testing started on ${issue.issueId}`,
          message: `Tester started QA testing for ${issue.title}.`,
        });
      }
    } else if (status === 'Verified') {
      await assertRequiredTestsPassed(issue);
      issue.verifiedAt = new Date();
      issue.verifiedBy = userId;
      if (testingFeedback?.trim()) issue.testingFeedback = testingFeedback.trim();
      action = 'test_approved';

      if (managerId) {
        notificationsToCreate.push({
          recipient: managerId,
          project: projectId,
          issue: issue._id,
          actor: userId,
          type: 'testing_passed',
          title: `${issue.issueId} verified`,
          message: `Testing passed for ${issue.issueId}. This task is awaiting manager approval.`,
        });
      }
      if (devId) {
        notificationsToCreate.push({
          recipient: devId,
          project: projectId,
          issue: issue._id,
          actor: userId,
          type: 'testing_passed',
          title: `${issue.issueId} passed testing`,
          message: `Testing passed for ${issue.issueId}. Awaiting manager approval.`,
        });
      }
    } else if (status === 'Reopened') {
      const feedback = testingFeedback?.trim();
      if (!feedback) {
        throw new ApiError(400, 'Testing feedback explaining the failure is required');
      }
      issue.testingFeedback = feedback;
      issue.reopenCount = (issue.reopenCount ?? 0) + 1;
      issue.verifiedAt = null;
      issue.verifiedBy = null;
      action = 'test_rejected';

      if (devId) {
        notificationsToCreate.push({
          recipient: devId,
          project: projectId,
          issue: issue._id,
          actor: userId,
          type: 'testing_failed',
          title: `${issue.issueId} requires further changes`,
          message: `Your submitted fix requires further changes: ${feedback}`,
        });
      }
      if (managerId) {
        notificationsToCreate.push({
          recipient: managerId,
          project: projectId,
          issue: issue._id,
          actor: userId,
          type: 'testing_failed',
          title: `${issue.issueId} failed testing`,
          message: `${issue.issueId} failed testing and was returned to the developer.`,
        });
      }
    }
  } else {
    throw new ApiError(403, 'Unauthorized role for status transition');
  }

  if (status !== 'Ready for Testing') {
    issue.status = status;
    await issue.save();
  }

  await recordActivity({
    projectId,
    issueId: issue._id,
    performedBy: userId,
    action,
    previousValue: previousStatus,
    newValue: status,
  });

  await createNotifications(notificationsToCreate);

  return issue;
}
