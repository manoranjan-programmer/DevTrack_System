import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { config } from '../src/config/env.js';
import { Activity } from '../src/models/Activity.js';
import { Issue } from '../src/models/Issue.js';
import { Project } from '../src/models/Project.js';
import { User } from '../src/models/User.js';

const origin = 'http://localhost:5173';
let mongoServer;

async function createUser(email, name = 'Test User') {
  const user = await User.create({
    name,
    email,
    passwordHash: 'test-hash-not-used-for-authentication',
  });
  const token = jwt.sign({ sessionVersion: user.sessionVersion }, config.jwtSecret, {
    algorithm: 'HS256',
    subject: user.id,
    expiresIn: config.jwtExpiresIn,
    issuer: 'devtrack',
    audience: 'devtrack-api',
  });
  return {
    id: user.id,
    email: user.email,
    cookie: `${config.jwtCookieName}=${token}`,
  };
}

async function postIssue(cookie, projectId, fields = {}) {
  return request(app)
    .post('/api/v1/issues')
    .set('Cookie', cookie)
    .set('Origin', origin)
    .send({
      projectId,
      title: 'Broken save action',
      description: 'Saving the settings form returns an error.',
      type: 'Task',
      ...fields,
    });
}

describe('issue management and lifecycle API', () => {
  let manager;
  let developer;
  let stranger;
  let project;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  beforeEach(async () => {
    manager = await createUser('manager@example.com', 'Manager');
    developer = await createUser('developer@example.com', 'Developer');
    stranger = await createUser('stranger@example.com', 'Stranger');
    project = await Project.create({
      name: 'DevTrack',
      key: 'DEV',
      owner: manager.id,
      members: [{ user: developer.id, role: 'developer' }],
    });
  });

  afterEach(async () => {
    await Promise.all([Activity.deleteMany({}), Issue.deleteMany({}), Project.deleteMany({}), User.deleteMany({})]);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it('creates issues with project-atomic human-readable IDs and Open status and blocks developer task creation', async () => {
    const first = await postIssue(manager.cookie, project.id);
    const second = await postIssue(manager.cookie, project.id, { type: 'Task' });
    const devBlocked = await postIssue(developer.cookie, project.id, { type: 'Task' });

    expect(first.status).toBe(201);
    expect(first.body.data.issue).toMatchObject({
      issueId: 'DEV-001',
      issueNumber: 1,
      status: 'Open',
      priority: 'Medium',
      type: 'Task',
    });
    expect(second.body.data.issue.issueId).toBe('DEV-002');
    expect(devBlocked.status).toBe(403);
    expect(await Activity.countDocuments({ action: 'created' })).toBe(2);
  });

  it('allocates unique issue numbers when multiple issues are created concurrently', async () => {
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, index) =>
        postIssue(manager.cookie, project.id, { title: `Issue ${index}` }),
      ),
    );
    const issueIds = results.map((response) => response.body.data.issue.issueId).sort();

    expect(results.every((response) => response.status === 201)).toBe(true);
    expect(new Set(issueIds).size).toBe(12);
    expect(await Project.findById(project.id).then((record) => record.issueCounter)).toBe(12);
  });

  it('rejects invalid input and issue creation in inaccessible projects', async () => {
    const invalid = await postIssue(developer.cookie, project.id, { type: 'Incident' });
    const inaccessible = await postIssue(stranger.cookie, project.id);
    const invalidProjectId = await postIssue(manager.cookie, 'not-an-object-id');

    expect(invalid.status).toBe(400);
    expect(inaccessible.status).toBe(404);
    expect(invalidProjectId.status).toBe(400);
    expect(await Issue.countDocuments()).toBe(0);
  });

  it('allows only project managers to assign issues to project developers', async () => {
    const created = await postIssue(manager.cookie, project.id);
    const issueId = created.body.data.issue._id;
    const assigned = await request(app)
      .patch(`/api/v1/issues/${issueId}/assign`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ assignedTo: developer.id });
    const nonMemberAssignment = await request(app)
      .patch(`/api/v1/issues/${issueId}/assign`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ assignedTo: stranger.id });
    const developerAssignment = await request(app)
      .patch(`/api/v1/issues/${issueId}/assign`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({ assignedTo: null });

    expect(assigned.status).toBe(200);
    expect(assigned.body.data.issue.assignedTo.id).toBe(developer.id);
    expect(assigned.body.data.issue.assignedDeveloper.id).toBe(developer.id);
    expect(assigned.body.data.issue.status).toBe('Assigned');
    expect(nonMemberAssignment.status).toBe(400);
    expect(developerAssignment.status).toBe(403);
    expect(await Activity.countDocuments({ action: 'developer_assigned' })).toBe(1);
  });

  it('requires an assigned developer, tester, and resolution notes for permitted status transitions', async () => {
    const tester = await createUser('tester@example.com');
    await request(app)
      .post(`/api/v1/projects/${project.id}/members`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ email: tester.email, role: 'tester' });
    const created = await postIssue(manager.cookie, project.id);
    const issueId = created.body.data.issue._id;
    const unassignedTransition = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({ status: 'In Progress' });
    await request(app)
      .patch(`/api/v1/issues/${issueId}/assign`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ assignedDeveloper: developer.id, assignedTester: tester.id });
    const started = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({ status: 'In Progress' });
    const missingNotes = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({ status: 'Ready for Testing' });
    const submitted = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({
        status: 'Ready for Testing',
        resolutionNotes: 'Added a null guard and regression test.',
        testingInstructions: 'Submit empty settings form and verify 400 validation.',
        completionConfirmed: true,
      });

    expect(unassignedTransition.status).toBe(403);
    expect(started.status).toBe(200);
    expect(missingNotes.status).toBe(400);
    expect(submitted.status).toBe(200);
    expect(submitted.body.data.issue.resolutionNotes).toContain('null guard');
  });

  it('rejects invalid transitions and prevents developers from approving fixes', async () => {
    const created = await postIssue(manager.cookie, project.id);
    const issueId = created.body.data.issue._id;
    await request(app)
      .patch(`/api/v1/issues/${issueId}/assign`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ assignedTo: developer.id });
    const invalidSkip = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({ status: 'Closed' });
    const managerInvalidStart = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ status: 'In Progress' });

    expect(invalidSkip.status).toBe(400);
    expect(managerInvalidStart.status).toBe(400);
  });

  it('enforces full QA verification before manager closure and allows reopening', async () => {
    const tester = await createUser('qa-tester@example.com');
    await request(app)
      .post(`/api/v1/projects/${project.id}/members`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ email: tester.email, role: 'tester' });
    const created = await postIssue(manager.cookie, project.id);
    const issueId = created.body.data.issue._id;
    await request(app)
      .patch(`/api/v1/issues/${issueId}/assign`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ assignedDeveloper: developer.id, assignedTester: tester.id });
    await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({ status: 'In Progress' });
    await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({
        status: 'Ready for Testing',
        resolutionNotes: 'First fix attempt.',
        testingInstructions: 'Test validation edge case.',
        completionConfirmed: true,
      });
    await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({ status: 'Testing' });
    const rejected = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({ status: 'Reopened', testingFeedback: 'Edge case failed validation.' });
    await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({ status: 'In Progress' });
    await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({
        status: 'Ready for Testing',
        resolutionNotes: 'Corrected fix.',
        testingInstructions: 'Re-run validation edge case.',
        completionConfirmed: true,
      });
    await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({ status: 'Testing' });
    const tc = await request(app)
      .post(`/api/v1/issues/${issueId}/test-cases`)
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({
        title: 'Verify corrected fix',
        testSteps: 'Run validation check',
        expectedResult: 'Passes cleanly',
      });
    await request(app)
      .post(`/api/v1/test-cases/${tc.body.data.testCase._id}/execute`)
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({ status: 'Passed', actualResult: 'Passed cleanly' });
    const verified = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', tester.cookie)
      .set('Origin', origin)
      .send({ status: 'Verified' });
    const closed = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ status: 'Closed' });
    const reopened = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ status: 'Reopened', testingFeedback: 'Regression spotted in staging.' });

    expect(rejected.status).toBe(200);
    expect(rejected.body.data.issue.status).toBe('Reopened');
    expect(verified.status).toBe(200);
    expect(verified.body.data.issue.verifiedAt).toBeTruthy();
    expect(closed.status).toBe(200);
    expect(closed.body.data.issue.status).toBe('Closed');
    expect(closed.body.data.issue.closedAt).toBeTruthy();
    expect(reopened.body.data.issue.status).toBe('Reopened');
    expect(reopened.body.data.issue.closedAt).toBeNull();
    expect(await Activity.countDocuments({ action: 'issue_closed' })).toBe(1);
    expect(await Activity.countDocuments({ action: 'issue_reopened' })).toBe(1);
  });

  it('scopes issue reads and search, filters overdue issues, and paginates results', async () => {
    await postIssue(manager.cookie, project.id, {
      title: 'Overdue critical bug',
      priority: 'Critical',
      deadline: new Date(Date.now() - 60_000).toISOString(),
    });
    await postIssue(developer.cookie, project.id, {
      title: 'Future low task',
      type: 'Task',
      priority: 'Low',
      deadline: new Date(Date.now() + 86_400_000).toISOString(),
    });

    const overdue = await request(app)
      .get('/api/v1/issues?overdue=true&search=Overdue&page=1&limit=1')
      .set('Cookie', developer.cookie);
    const priority = await request(app)
      .get('/api/v1/issues?sortBy=priority&sortOrder=desc')
      .set('Cookie', developer.cookie);
    const hidden = await request(app)
      .get('/api/v1/issues')
      .set('Cookie', stranger.cookie);

    expect(overdue.status).toBe(200);
    expect(overdue.body.data[0]).toMatchObject({ title: 'Overdue critical bug', isOverdue: true });
    expect(overdue.body.pagination).toMatchObject({ page: 1, limit: 1, total: 1 });
    expect(priority.body.data[0].priority).toBe('Critical');
    expect(hidden.body.data).toHaveLength(0);
  });

  it('allows only the assigned developer to update status and exposes personal assignments', async () => {
    const created = await postIssue(manager.cookie, project.id);
    const issueId = created.body.data.issue._id;
    await request(app)
      .patch(`/api/v1/issues/${issueId}/assign`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ assignedTo: developer.id });
    const strangerRead = await request(app)
      .get(`/api/v1/issues/${issueId}`)
      .set('Cookie', stranger.cookie);
    const developerEdit = await request(app)
      .patch(`/api/v1/issues/${issueId}`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({ title: 'Unauthorized edit' });
    const myIssues = await request(app)
      .get('/api/v1/issues/my')
      .set('Cookie', developer.cookie);

    expect(strangerRead.status).toBe(404);
    expect(developerEdit.status).toBe(403);
    expect(myIssues.status).toBe(200);
    expect(myIssues.body.data[0].issueId).toBe('DEV-001');
  });
});
