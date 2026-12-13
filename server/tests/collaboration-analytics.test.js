import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { config } from '../src/config/env.js';
import { Activity } from '../src/models/Activity.js';
import { Comment } from '../src/models/Comment.js';
import { Issue } from '../src/models/Issue.js';
import { Project } from '../src/models/Project.js';
import { User } from '../src/models/User.js';

let mongoServer;

async function createUser(email, name) {
  const user = await User.create({ name, email, passwordHash: 'test-hash-not-used-for-authentication' });
  const token = jwt.sign({ sessionVersion: user.sessionVersion }, config.jwtSecret, {
    algorithm: 'HS256',
    subject: user.id,
    expiresIn: config.jwtExpiresIn,
    issuer: 'devtrack',
    audience: 'devtrack-api',
  });
  return { id: user.id, cookie: `${config.jwtCookieName}=${token}` };
}

async function createIssue(project, reporter, fields = {}) {
  const issueNumber = await Issue.countDocuments({ project: project.id }) + 1;
  return Issue.create({
    issueNumber,
    issueId: `${project.key}-${String(issueNumber).padStart(3, '0')}`,
    project: project.id,
    title: `Issue ${issueNumber}`,
    description: 'Issue details for analytics.',
    type: 'Bug',
    priority: 'Medium',
    status: 'Open',
    reportedBy: reporter.id,
    ...fields,
  });
}

describe('comments and analytics API', () => {
  let manager;
  let developer;
  let outsider;
  let project;
  let issue;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  beforeEach(async () => {
    manager = await createUser('manager@example.com', 'Manager');
    developer = await createUser('developer@example.com', 'Developer');
    outsider = await createUser('outsider@example.com', 'Outsider');
    project = await Project.create({
      name: 'Analytics Project',
      key: 'ANA',
      owner: manager.id,
      members: [{ user: developer.id, role: 'developer' }],
    });
    issue = await createIssue(project, developer);
  });

  afterEach(async () => {
    await Promise.all([
      Comment.deleteMany({}),
      Activity.deleteMany({}),
      Issue.deleteMany({}),
      Project.deleteMany({}),
      User.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it('scopes comment access to project members and restricts edits and deletion to the author', async () => {
    const created = await request(app)
      .post(`/api/v1/issues/${issue.id}/comments`)
      .set('Cookie', developer.cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ message: 'I reproduced this on the latest build.' });
    const outsiderRead = await request(app)
      .get(`/api/v1/issues/${issue.id}/comments`)
      .set('Cookie', outsider.cookie);
    const managerEdit = await request(app)
      .patch(`/api/v1/comments/${created.body.data.comment._id}`)
      .set('Cookie', manager.cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ message: 'Unauthorized edit.' });
    const authorEdit = await request(app)
      .patch(`/api/v1/comments/${created.body.data.comment._id}`)
      .set('Cookie', developer.cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ message: 'Updated reproduction details.' });
    const authorDelete = await request(app)
      .delete(`/api/v1/comments/${created.body.data.comment._id}`)
      .set('Cookie', developer.cookie)
      .set('Origin', 'http://localhost:5173');

    expect(created.status).toBe(201);
    expect(outsiderRead.status).toBe(404);
    expect(managerEdit.status).toBe(403);
    expect(authorEdit.status).toBe(200);
    expect(authorEdit.body.data.comment.message).toBe('Updated reproduction details.');
    expect(authorDelete.status).toBe(200);
    expect(await Comment.countDocuments()).toBe(0);
  });

  it('validates comment content and paginates member comment history', async () => {
    await Comment.create([
      { issue: issue.id, author: manager.id, message: 'First note' },
      { issue: issue.id, author: developer.id, message: 'Second note' },
    ]);
    const invalid = await request(app)
      .post(`/api/v1/issues/${issue.id}/comments`)
      .set('Cookie', developer.cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ message: '   ' });
    const page = await request(app)
      .get(`/api/v1/issues/${issue.id}/comments?page=2&limit=1`)
      .set('Cookie', developer.cookie);

    expect(invalid.status).toBe(400);
    expect(page.status).toBe(200);
    expect(page.body.data).toHaveLength(1);
    expect(page.body.data[0].message).toBe('Second note');
    expect(page.body.pagination).toMatchObject({ page: 2, limit: 1, total: 2, pages: 2 });
  });

  it('returns database-backed dashboard and project analytics only for accessible projects', async () => {
    await createIssue(project, developer, {
      title: 'Overdue critical',
      priority: 'Critical',
      deadline: new Date(Date.now() - 60_000),
    });
    await createIssue(project, developer, {
      title: 'Resolved issue',
      status: 'Resolved',
      resolvedAt: new Date(),
      assignedTo: developer.id,
    });
    const upcomingIssue = await createIssue(project, developer, {
      title: 'Upcoming deadline',
      assignedTo: developer.id,
      deadline: new Date(Date.now() + 86_400_000),
    });
    const hiddenProject = await Project.create({
      name: 'Private Project',
      key: 'PRV',
      owner: outsider.id,
    });
    await createIssue(hiddenProject, outsider, { title: 'Hidden issue' });
    await Activity.create({
      project: project.id,
      issue: issue.id,
      performedBy: developer.id,
      action: 'created',
    });

    const dashboard = await request(app).get('/api/v1/dashboard/stats').set('Cookie', developer.cookie);
    const managerDashboard = await request(app).get('/api/v1/dashboard/stats').set('Cookie', manager.cookie);
    const activity = await request(app)
      .get('/api/v1/dashboard/activity?page=1&limit=1')
      .set('Cookie', developer.cookie);
    const analytics = await request(app)
      .get(`/api/v1/projects/${project.id}/analytics`)
      .set('Cookie', developer.cookie);
    const hiddenAnalytics = await request(app)
      .get(`/api/v1/projects/${hiddenProject.id}/analytics`)
      .set('Cookie', developer.cookie);

    expect(dashboard.status).toBe(200);
    expect(dashboard.body.data).toMatchObject({
      role: 'developer',
      projects: { totalAccessible: 1 },
      issues: {
        totalIssues: 4,
        openIssues: 3,
        resolvedIssues: 1,
        criticalIssues: 1,
        overdueIssues: 1,
        totalAssigned: 2,
      },
    });
    expect(dashboard.body.data.charts.status).toContainEqual({ name: 'Closed', count: 1 });
    expect(dashboard.body.data.charts.priority).toContainEqual({ name: 'Critical', count: 1 });
    expect(activity.status).toBe(200);
    expect(activity.body.data).toHaveLength(1);
    expect(activity.body.pagination.total).toBe(1);
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.issues.totalIssues).toBe(4);
    expect(analytics.body.data.charts.progress.completionPercentage).toBe(25);
    expect(analytics.body.data.charts.workload[0]).toMatchObject({
      user: { id: developer.id },
      totalIssues: 2,
    });
    expect(managerDashboard.status).toBe(200);
    expect(managerDashboard.body.data.role).toBe('manager');
    expect(managerDashboard.body.data.charts.workload[0].totalIssues).toBe(2);
    expect(managerDashboard.body.data.upcomingDeadlines.map(({ _id }) => _id)).toContain(upcomingIssue.id);
    expect(hiddenAnalytics.status).toBe(404);
  });
});
