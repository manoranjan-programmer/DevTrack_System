import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { Project } from '../src/models/Project.js';
import { User } from '../src/models/User.js';
import { config } from '../src/config/env.js';

const origin = 'http://localhost:5173';
let mongoServer;

async function register(email, name = 'Test User') {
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
    user: { id: user.id, name: user.name, email: user.email },
    cookie: `${config.jwtCookieName}=${token}`,
  };
}

async function createProject(cookie, overrides = {}) {
  return request(app)
    .post('/api/v1/projects')
    .set('Origin', origin)
    .set('Cookie', cookie)
    .send({ name: 'DevTrack', key: 'DEV', ...overrides });
}

describe('project and membership API', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  afterEach(async () => {
    await Promise.all([User.deleteMany({}), Project.deleteMany({})]);
    await mongoose.connection.db.collection('issues').deleteMany({});
    await mongoose.connection.db.collection('comments').deleteMany({});
    await mongoose.connection.db.collection('activities').deleteMany({});
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it('creates a project owned by its creator and safely reports zero-issue progress', async () => {
    const manager = await register('manager@example.com', 'Manager');

    const response = await createProject(manager.cookie);

    expect(response.status).toBe(201);
    expect(response.body.data.project).toMatchObject({
      name: 'DevTrack',
      key: 'DEV',
      memberCount: 1,
      totalIssues: 0,
      completionPercentage: 0,
    });
    expect(response.body.data.project.owner.email).toBe('manager@example.com');
  });

  it('rejects invalid project keys and deadlines before the start date', async () => {
    const manager = await register('manager@example.com');

    const invalidKey = await createProject(manager.cookie, { key: '1DEV' });
    const invalidDates = await createProject(manager.cookie, {
      key: 'WEB',
      startDate: '2025-03-02T00:00:00.000Z',
      deadline: '2025-03-01T00:00:00.000Z',
    });

    expect(invalidKey.status).toBe(400);
    expect(invalidDates.status).toBe(400);
    expect(await Project.countDocuments()).toBe(0);
  });

  it('enforces unique project keys and manager-only project edits', async () => {
    const manager = await register('manager@example.com');
    const otherUser = await register('other@example.com');
    const created = await createProject(manager.cookie);
    const projectId = created.body.data.project._id;

    const duplicate = await createProject(manager.cookie, { name: 'Other project' });
    const unauthorizedEdit = await request(app)
      .patch(`/api/v1/projects/${projectId}`)
      .set('Cookie', otherUser.cookie)
      .set('Origin', origin)
      .send({ name: 'Hijacked' });

    expect(duplicate.status).toBe(409);
    expect(unauthorizedEdit.status).toBe(404);
  });

  it('adds registered members, rejects duplicates, and prevents owner removal', async () => {
    const manager = await register('manager@example.com', 'Manager');
    const developer = await register('developer@example.com', 'Developer');
    const project = await createProject(manager.cookie);
    const projectId = project.body.data.project._id;

    const added = await request(app)
      .post(`/api/v1/projects/${projectId}/members`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ email: developer.user.email });
    const duplicate = await request(app)
      .post(`/api/v1/projects/${projectId}/members`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ email: developer.user.email });
    const ownerRemoval = await request(app)
      .delete(`/api/v1/projects/${projectId}/members/${manager.user.id}`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin);

    expect(added.status).toBe(201);
    expect(added.body.data.member.role).toBe('developer');
    expect(duplicate.status).toBe(409);
    expect(ownerRemoval.status).toBe(400);
  });

  it('limits project data and membership changes to accessible managers or members', async () => {
    const manager = await register('manager@example.com');
    const developer = await register('developer@example.com');
    const stranger = await register('stranger@example.com');
    const project = await createProject(manager.cookie);
    const projectId = project.body.data.project._id;
    await request(app)
      .post(`/api/v1/projects/${projectId}/members`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ email: developer.user.email });

    const memberRead = await request(app)
      .get(`/api/v1/projects/${projectId}`)
      .set('Cookie', developer.cookie);
    const strangerRead = await request(app)
      .get(`/api/v1/projects/${projectId}`)
      .set('Cookie', stranger.cookie);
    const developerAdd = await request(app)
      .post(`/api/v1/projects/${projectId}/members`)
      .set('Cookie', developer.cookie)
      .set('Origin', origin)
      .send({ email: stranger.user.email });

    expect(memberRead.status).toBe(200);
    expect(strangerRead.status).toBe(404);
    expect(developerAdd.status).toBe(404);
  });

  it('clears assignments when a developer is removed from a project', async () => {
    const manager = await register('manager@example.com');
    const developer = await register('developer@example.com');
    const project = await createProject(manager.cookie);
    const projectId = new mongoose.Types.ObjectId(project.body.data.project._id);
    const developerId = new mongoose.Types.ObjectId(developer.user.id);
    await request(app)
      .post(`/api/v1/projects/${projectId}/members`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin)
      .send({ email: developer.user.email });
    const issueId = new mongoose.Types.ObjectId();
    await mongoose.connection.db.collection('issues').insertOne({
      _id: issueId,
      project: projectId,
      issueNumber: 1,
      issueId: 'DEV-001',
      assignedTo: developerId,
      status: 'Open',
    });

    const removed = await request(app)
      .delete(`/api/v1/projects/${projectId}/members/${developerId}`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin);
    const issue = await mongoose.connection.db.collection('issues').findOne({ _id: issueId });

    expect(removed.status).toBe(200);
    expect(issue.assignedTo).toBeNull();
    expect(issue.assignedDeveloper).toBeNull();
    expect(await mongoose.connection.db.collection('activities').countDocuments({ issue: issueId })).toBe(1);
  });

  it('returns real project issue counts and paginates accessible projects', async () => {
    const manager = await register('manager@example.com');
    const project = await createProject(manager.cookie);
    const projectId = new mongoose.Types.ObjectId(project.body.data.project._id);
    await mongoose.connection.db.collection('issues').insertMany([
      { project: projectId, issueNumber: 1, issueId: 'DEV-001', status: 'Open' },
      { project: projectId, issueNumber: 2, issueId: 'DEV-002', status: 'Resolved' },
      { project: projectId, issueNumber: 3, issueId: 'DEV-003', status: 'Resolved' },
    ]);

    const response = await request(app)
      .get('/api/v1/projects?page=1&limit=1&search=DEV')
      .set('Cookie', manager.cookie);

    expect(response.status).toBe(200);
    expect(response.body.data[0]).toMatchObject({
      totalIssues: 3,
      openIssues: 1,
      resolvedIssues: 2,
      completionPercentage: 67,
    });
    expect(response.body.pagination).toMatchObject({ page: 1, limit: 1, total: 1, pages: 1 });
  });

  it('deletes owned projects and cascades dependent issue, comment, and activity records', async () => {
    const manager = await register('manager@example.com');
    const project = await createProject(manager.cookie);
    const projectId = new mongoose.Types.ObjectId(project.body.data.project._id);
    const issueId = new mongoose.Types.ObjectId();
    await mongoose.connection.db.collection('issues').insertOne({
      _id: issueId,
      project: projectId,
      issueNumber: 1,
      issueId: 'DEV-001',
      status: 'Open',
    });
    await mongoose.connection.db.collection('comments').insertOne({ issue: issueId });
    await mongoose.connection.db.collection('activities').insertOne({ project: projectId });

    const response = await request(app)
      .delete(`/api/v1/projects/${projectId}`)
      .set('Cookie', manager.cookie)
      .set('Origin', origin);

    expect(response.status).toBe(200);
    expect(await Project.countDocuments({ _id: projectId })).toBe(0);
    expect(await mongoose.connection.db.collection('issues').countDocuments({ project: projectId })).toBe(0);
    expect(await mongoose.connection.db.collection('comments').countDocuments({ issue: issueId })).toBe(0);
    expect(await mongoose.connection.db.collection('activities').countDocuments({ project: projectId })).toBe(0);
  });
});
