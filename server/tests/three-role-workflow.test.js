import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/app.js';

const origin = 'http://localhost:5173';
let mongoServer;

async function register(email, name = 'Test User') {
  const response = await request(app)
    .post('/api/v1/auth/register')
    .set('Origin', origin)
    .send({ name, email, password: 'strong-password-123' });
  return {
    cookie: response.headers['set-cookie'][0].split(';')[0],
    user: response.body.data.user,
  };
}

describe('three-role workflow, test cases, and QA lifecycle API', () => {
  let manager;
  let developer;
  let tester;
  let outsider;
  let project;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    const collections = await mongoose.connection.db.collections();
    await Promise.all(collections.map((collection) => collection.deleteMany({})));

    manager = await register('manager@example.com', 'Project Manager');
    developer = await register('dev@example.com', 'Lead Developer');
    tester = await register('qa@example.com', 'QA Tester');
    outsider = await register('outsider@example.com', 'Outsider');

    const createdProject = await request(app)
      .post('/api/v1/projects')
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ name: 'QA Platform', key: 'QA' });
    project = createdProject.body.data.project;

    await request(app)
      .post(`/api/v1/projects/${project._id}/members`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ email: developer.user.email, role: 'developer' });
    await request(app)
      .post(`/api/v1/projects/${project._id}/members`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ email: tester.user.email, role: 'tester' });
  });

  it('enforces tester-only bug reporting and rejects assigning wrong project roles or non-project members', async () => {
    const validBugPayload = {
      projectId: project._id,
      title: 'Unauthorized bug attempt',
      description: 'Only testers can report bugs.',
      type: 'Bug',
      affectedModule: 'Auth',
      severity: 'Major',
      reproducibility: 'Always',
      reproductionSteps: '1. Open login',
      expectedBehavior: 'Works',
      actualBehavior: 'Fails',
    };
    const managerBug = await request(app)
      .post('/api/v1/issues')
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send(validBugPayload);
    const devBug = await request(app)
      .post('/api/v1/issues')
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send(validBugPayload);
    expect(managerBug.status).toBe(403);
    expect(devBug.status).toBe(403);

    const created = await request(app)
      .post('/api/v1/issues')
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({
        projectId: project._id,
        title: 'Role validation check',
        description: 'Ensure only developers can be assigned as developers and testers as testers.',
        type: 'Task',
      });
    const issueId = created.body.data.issue._id;
    expect(created.body.data.issue.status).toBe('Open');

    const testerAsDev = await request(app)
      .patch(`/api/v1/issues/${issueId}/assign-developer`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ assignedDeveloper: tester.user.id });

    const devAsTester = await request(app)
      .patch(`/api/v1/issues/${issueId}/assign-tester`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ assignedTester: developer.user.id });

    const outsiderAsDev = await request(app)
      .patch(`/api/v1/issues/${issueId}/assign-developer`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ assignedDeveloper: outsider.user.id });

    expect(testerAsDev.status).toBe(400);
    expect(devAsTester.status).toBe(400);
    expect(outsiderAsDev.status).toBe(400);
  });

  it('executes the complete three-role lifecycle including failed test reopening, resubmission, verification, and closure', async () => {
    // 1. Tester reports bug -> Manager assigns Developer and Tester
    const created = await request(app)
      .post('/api/v1/issues')
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({
        projectId: project._id,
        title: 'Login redirect drops query params',
        description: 'Redirect after sign in ignores return URL.',
        type: 'Bug',
        affectedModule: 'Authentication',
        severity: 'Major',
        reproducibility: 'Always',
        reproductionSteps: '1. Visit /issues?priority=High\n2. Sign in',
        expectedBehavior: 'Redirects to /issues?priority=High',
        actualBehavior: 'Redirects to /dashboard without query params',
        suggestedPriority: 'High',
        environment: 'Chrome 131 / Windows 11',
        appVersion: 'v1.4.0',
      });
    expect(created.status).toBe(201);
    const issueId = created.body.data.issue._id;
    expect(created.body.data.issue.status).toBe('Open');

    const assigned = await request(app)
      .patch(`/api/v1/issues/${issueId}/assign`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({
        assignedDeveloper: developer.user.id,
        assignedTester: tester.user.id,
      });
    expect(assigned.status).toBe(200);
    expect(assigned.body.data.issue.status).toBe('Assigned');

    // Manager cannot bypass testing to close directly
    const bypassClose = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ status: 'Closed' });
    expect(bypassClose.status).toBe(400);

    // 2. Developer starts work and submits for testing
    const devStart = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({ status: 'In Progress' });
    expect(devStart.status).toBe(200);
    expect(devStart.body.data.issue.status).toBe('In Progress');

    const devSubmit = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({
        status: 'Ready for Testing',
        resolutionNotes: 'Preserved query string on redirect.',
        testingInstructions: 'Visit /issues?priority=High, login, and confirm query string remains.',
        completionConfirmed: true,
      });
    expect(devSubmit.status).toBe(200);
    expect(devSubmit.body.data.issue.status).toBe('Ready for Testing');
    expect(devSubmit.body.data.issue.testAttempt).toBe(1);

    // 3. Tester sees issue in Testing Queue and starts testing
    const queue = await request(app)
      .get('/api/v1/issues/testing-queue?tab=ready')
      .set('Cookie', tester.cookie);
    expect(queue.status).toBe(200);
    expect(queue.body.data.map((i) => i._id)).toContain(issueId);

    const testerStart = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({ status: 'Testing' });
    expect(testerStart.status).toBe(200);

    // 4. Tester creates a test case and records a Failed execution
    const tcRes = await request(app)
      .post(`/api/v1/issues/${issueId}/test-cases`)
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({
        title: 'Preserve query string after login',
        testSteps: '1. Visit /issues?priority=High\n2. Sign in',
        expectedResult: 'Redirects to /issues?priority=High',
      });
    expect(tcRes.status).toBe(201);
    const testCaseId = tcRes.body.data.testCase._id;

    // Developer cannot execute test cases
    const devExecute = await request(app)
      .post(`/api/v1/test-cases/${testCaseId}/execute`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({ status: 'Passed', actualResult: 'Attempted bypass' });
    expect(devExecute.status).toBe(403);

    const failedExec = await request(app)
      .post(`/api/v1/test-cases/${testCaseId}/execute`)
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({ status: 'Failed', actualResult: 'Query string was stripped on Safari.' });
    expect(failedExec.status).toBe(200);

    // Verification must fail when test case failed
    const blockedVerify = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({ status: 'Verified' });
    expect(blockedVerify.status).toBe(400);

    // 5. Tester rejects fix -> Reopened
    const rejected = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({ status: 'Reopened', testingFeedback: 'Query string still stripped.' });
    expect(rejected.status).toBe(200);
    expect(rejected.body.data.issue.status).toBe('Reopened');
    expect(rejected.body.data.issue.reopenCount).toBe(1);

    // 6. Developer fixes & resubmits -> testAttempt increments to 2
    await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({ status: 'In Progress' });
    const resubmit = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({
        status: 'Ready for Testing',
        resolutionNotes: 'Encoded URLSearchParams properly.',
        testingInstructions: 'Test Safari redirect with query params.',
        completionConfirmed: true,
      });
    expect(resubmit.status).toBe(200);
    expect(resubmit.body.data.issue.testAttempt).toBe(2);

    // 7. Tester starts testing attempt #2, executes test case as Passed, and verifies
    await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({ status: 'Testing' });
    const passedExec = await request(app)
      .post(`/api/v1/test-cases/${testCaseId}/execute`)
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({ status: 'Passed', actualResult: 'Query params preserved across login.' });
    expect(passedExec.status).toBe(200);

    const verified = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({ status: 'Verified', testingFeedback: 'All checks passed on attempt #2.' });
    expect(verified.status).toBe(200);
    expect(verified.body.data.issue.status).toBe('Verified');

    // Tester cannot close the issue directly
    const testerClose = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({ status: 'Closed' });
    expect(testerClose.status).toBe(400);

    // 8. Manager sees issue in Approvals and closes it
    const approvals = await request(app)
      .get('/api/v1/issues/approvals')
      .set('Cookie', manager.cookie);
    expect(approvals.status).toBe(200);
    expect(approvals.body.data.map((i) => i._id)).toContain(issueId);

    const closed = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ status: 'Closed' });
    expect(closed.status).toBe(200);
    expect(closed.body.data.issue.status).toBe('Closed');
    expect(closed.body.data.issue.closedAt).toBeTruthy();

    // 9. Verify role-specific dashboards and test history
    const [mgrDash, devDash, qaDash, history] = await Promise.all([
      request(app).get('/api/v1/dashboard/stats').set('Cookie', manager.cookie),
      request(app).get('/api/v1/dashboard/stats').set('Cookie', developer.cookie),
      request(app).get('/api/v1/dashboard/stats').set('Cookie', tester.cookie),
      request(app).get('/api/v1/test-cases/history').set('Cookie', tester.cookie),
    ]);

    expect(mgrDash.body.data.role).toBe('manager');
    expect(mgrDash.body.data.issues.closedIssues).toBe(1);
    expect(devDash.body.data.role).toBe('developer');
    expect(devDash.body.data.issues.resolvedAssigned).toBe(1);
    expect(qaDash.body.data.role).toBe('tester');
    expect(qaDash.body.data.testing.passedCount).toBe(1);
    expect(qaDash.body.data.testing.failedCount).toBe(1);
    expect(qaDash.body.data.testing.passRate).toBe(50);
    expect(history.body.data).toHaveLength(2);
  });

  it('allows manager to update a member role and safely clears incompatible assignments', async () => {
    const created = await request(app)
      .post('/api/v1/issues')
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({
        projectId: project._id,
        title: 'Reassign on role change',
        description: 'Developer switching to tester should unassign active dev work.',
        type: 'Task',
        assignedDeveloper: developer.user.id,
      });
    const issueId = created.body.data.issue._id;

    const updatedRole = await request(app)
      .patch(`/api/v1/projects/${project._id}/members/${developer.user.id}`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ role: 'tester' });

    const refreshedIssue = await request(app)
      .get(`/api/v1/issues/${issueId}`)
      .set('Cookie', manager.cookie);

    expect(updatedRole.status).toBe(200);
    expect(updatedRole.body.data.member.role).toBe('tester');
    expect(refreshedIssue.body.data.issue.assignedDeveloper).toBeNull();
  });

  it('rejects incomplete bug reports, enforces blocking-bug closure guard, and restricts developer field edits', async () => {
    // Missing required bug fields returns 400
    const missingBugFields = await request(app)
      .post('/api/v1/issues')
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({
        projectId: project._id,
        title: 'Incomplete bug report',
        description: 'Missing severity, module, and repro steps.',
        type: 'Bug',
      });
    expect(missingBugFields.status).toBe(400);

    // Manager creates feature task and assigns dev & tester
    const taskRes = await request(app)
      .post('/api/v1/issues')
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({
        projectId: project._id,
        title: 'Implement OAuth callback handler',
        description: 'Support callback state validation.',
        type: 'Feature Request',
        assignedDeveloper: developer.user.id,
        assignedTester: tester.user.id,
      });
    expect(taskRes.status).toBe(201);
    const taskId = taskRes.body.data.issue._id;

    // Developer can update implementationNotes and prUrl, but cannot change priority
    await request(app)
      .patch(`/api/v1/issues/${taskId}/status`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({ status: 'In Progress' });
    const devEditOk = await request(app)
      .patch(`/api/v1/issues/${taskId}`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({
        implementationNotes: 'Added state nonce verification.',
        prUrl: 'https://github.com/example/devtrack/pull/12',
      });
    const devEditPriority = await request(app)
      .patch(`/api/v1/issues/${taskId}`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({ priority: 'Critical' });
    expect(devEditOk.status).toBe(200);
    expect(devEditOk.body.data.issue.prUrl).toContain('github.com');
    expect(devEditPriority.status).toBe(403);

    // Developer submits feature for testing; tester creates & passes test case, verifies task
    await request(app)
      .patch(`/api/v1/issues/${taskId}/status`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({
        status: 'Ready for Testing',
        resolutionNotes: 'State nonce implemented.',
        testingInstructions: 'Verify callback with valid and expired state.',
        completionConfirmed: true,
      });
    await request(app)
      .patch(`/api/v1/issues/${taskId}/status`)
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({ status: 'Testing' });
    const tc = await request(app)
      .post(`/api/v1/issues/${taskId}/test-cases`)
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({
        title: 'Validate callback state',
        testScenario: 'Happy path',
        testInput: 'state=abc123',
        testSteps: 'Send callback with valid state',
        expectedResult: 'Accepted',
      });
    await request(app)
      .post(`/api/v1/test-cases/${tc.body.data.testCase._id}/execute`)
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({ status: 'Passed', actualResult: 'Accepted' });
    await request(app)
      .patch(`/api/v1/issues/${taskId}/status`)
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({ status: 'Verified' });

    // Tester reports a linked bug against the task
    const linkedBug = await request(app)
      .post('/api/v1/issues')
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({
        projectId: project._id,
        title: 'Expired state shows 500 instead of 400',
        description: 'Error page crashes when state token is expired.',
        type: 'Bug',
        affectedModule: 'Auth Callback',
        severity: 'Critical',
        reproducibility: 'Always',
        reproductionSteps: '1. Wait 10m\n2. Submit callback',
        expectedBehavior: '400 error message',
        actualBehavior: '500 crash',
        relatedTask: taskId,
      });
    expect(linkedBug.status).toBe(201);

    // Manager cannot close parent task while linked bug is unresolved
    const blockedClose = await request(app)
      .patch(`/api/v1/issues/${taskId}/status`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ status: 'Closed' });
    expect(blockedClose.status).toBe(400);

    // My Reported Bugs query returns the tester's reported bug
    const myBugs = await request(app)
      .get('/api/v1/issues?reportedBy=me&type=Bug')
      .set('Cookie', tester.cookie);
    expect(myBugs.status).toBe(200);
    expect(myBugs.body.data.map((b) => b._id)).toContain(linkedBug.body.data.issue._id);
  });

  it('validates submission fields, prevents duplicate submissions, persists notifications, and enforces project completion', async () => {
    const taskRes = await request(app)
      .post('/api/v1/issues')
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({
        projectId: project._id,
        title: 'Build notification bell',
        description: 'Add persistent in-app notifications.',
        acceptanceCriteria: 'Unread count updates and persists.',
        type: 'Task',
        assignedDeveloper: developer.user.id,
      });
    const taskId = taskRes.body.data.issue._id;

    // Developer receives task_assigned notification
    const devNotifs = await request(app).get('/api/v1/notifications').set('Cookie', developer.cookie);
    expect(devNotifs.status).toBe(200);
    expect(devNotifs.body.unreadCount).toBe(1);
    const firstNotifId = devNotifs.body.data[0]._id;

    const markOne = await request(app)
      .patch(`/api/v1/notifications/${firstNotifId}/read`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin);
    expect(markOne.status).toBe(200);
    const devNotifsAfter = await request(app)
      .get('/api/v1/notifications')
      .set('Cookie', developer.cookie);
    expect(devNotifsAfter.body.unreadCount).toBe(0);

    await request(app)
      .patch(`/api/v1/issues/${taskId}/status`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({ status: 'In Progress' });

    // Missing testingInstructions or completionConfirmed fails with 400
    const incompleteSub = await request(app)
      .patch(`/api/v1/issues/${taskId}/status`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({ status: 'Ready for Testing', resolutionNotes: 'Done' });
    expect(incompleteSub.status).toBe(400);

    // Valid submission without tester notifies manager with tester_required
    const validSub = await request(app)
      .patch(`/api/v1/issues/${taskId}/status`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({
        status: 'Ready for Testing',
        resolutionNotes: 'Implemented notification bell.',
        testingInstructions: 'Trigger task assignment and check bell.',
        testingAppUrl: 'https://staging.devtrack.local',
        completionConfirmed: true,
      });
    expect(validSub.status).toBe(200);

    // Duplicate submission is rejected
    const dupSub = await request(app)
      .patch(`/api/v1/issues/${taskId}/status`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({
        status: 'Ready for Testing',
        resolutionNotes: 'Duplicate',
        testingInstructions: 'Duplicate',
        completionConfirmed: true,
      });
    expect(dupSub.status).toBe(400);

    const mgrNotifs = await request(app).get('/api/v1/notifications').set('Cookie', manager.cookie);
    expect(mgrNotifs.body.data.some((n) => n.type === 'tester_required')).toBe(true);

    // Manager submissions endpoint and Developer my-submissions endpoint both return the submitted task
    const [submissionsRes, mySubmissionsRes] = await Promise.all([
      request(app)
        .get('/api/v1/issues/submissions?status=Ready%20for%20Testing')
        .set('Cookie', manager.cookie),
      request(app).get('/api/v1/issues/my-submissions').set('Cookie', developer.cookie),
    ]);
    expect(submissionsRes.status).toBe(200);
    expect(submissionsRes.body.data).toHaveLength(1);
    expect(submissionsRes.body.data[0].submissions).toHaveLength(1);
    expect(mySubmissionsRes.status).toBe(200);
    expect(mySubmissionsRes.body.data).toHaveLength(1);
    expect(mySubmissionsRes.body.data[0].implementationSummary).toBe('Implemented notification bell.');

    // Project cannot be marked completed while dev task is still open
    const blockedComplete = await request(app)
      .patch(`/api/v1/projects/${project._id}`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ status: 'completed' });
    expect(blockedComplete.status).toBe(400);
  });

  it('separates development tasks from assigned bugs in developer My Tasks and My Issues queries', async () => {
    const devTaskRes = await request(app)
      .post('/api/v1/issues')
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({
        projectId: project._id,
        title: 'Build user preferences API',
        description: 'Persist notification preferences per user.',
        type: 'Task',
        acceptanceCriteria: 'GET and PATCH /preferences return 200.',
        assignedDeveloper: developer.user.id,
        assignedTester: tester.user.id,
      });
    expect(devTaskRes.status).toBe(201);

    const assignedBugRes = await request(app)
      .post('/api/v1/issues')
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({
        projectId: project._id,
        title: 'Crash when saving empty preferences',
        description: 'Submitting empty payload triggers 500 error.',
        type: 'Bug',
        affectedModule: 'Settings',
        severity: 'Major',
        reproductionSteps: '1. Open Settings\n2. Clear form\n3. Save',
        expectedBehavior: 'Validation error 400 returned',
        actualBehavior: 'Server returns 500',
        reproducibility: 'Always',
      });
    expect(assignedBugRes.status).toBe(201);

    const unassignedBugRes = await request(app)
      .post('/api/v1/issues')
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({
        projectId: project._id,
        title: 'Minor tooltip alignment glitch',
        description: 'Tooltip overlaps border on mobile.',
        type: 'Bug',
        affectedModule: 'Navbar',
        severity: 'Minor',
        reproductionSteps: '1. Hover bell icon on 375px screen',
        expectedBehavior: 'Aligned inside viewport',
        actualBehavior: 'Clipped by 4px',
        reproducibility: 'Always',
      });
    expect(unassignedBugRes.status).toBe(201);

    const assignBug = await request(app)
      .patch(`/api/v1/issues/${assignedBugRes.body.data.issue._id}/assign`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ assignedDeveloper: developer.user.id });
    expect(assignBug.status).toBe(200);

    const [tasksRes, bugsRes, scopedRes] = await Promise.all([
      request(app)
        .get(`/api/v1/issues/my?category=tasks&role=developer&projectId=${project._id}`)
        .set('Cookie', developer.cookie),
      request(app)
        .get(`/api/v1/issues/my?category=bugs&role=developer&projectId=${project._id}`)
        .set('Cookie', developer.cookie),
      request(app)
        .get('/api/v1/issues/my?category=bugs&projectId=507f1f77bcf86cd799439011')
        .set('Cookie', developer.cookie),
    ]);

    expect(tasksRes.status).toBe(200);
    expect(tasksRes.body.data).toHaveLength(1);
    expect(tasksRes.body.data[0].type).toBe('Task');
    expect(tasksRes.body.data[0].acceptanceCriteria).toContain('/preferences');

    expect(bugsRes.status).toBe(200);
    expect(bugsRes.body.data).toHaveLength(1);
    expect(bugsRes.body.data[0].type).toBe('Bug');
    expect(bugsRes.body.data[0].issueId).toBe(assignedBugRes.body.data.issue.issueId);

    expect(scopedRes.status).toBe(200);
    expect(scopedRes.body.data).toHaveLength(0);
  });
});
