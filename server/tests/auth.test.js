import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { User } from '../src/models/User.js';

const origin = 'http://localhost:5173';
const credentials = {
  name: 'Test User',
  email: 'test@example.com',
  password: 'correct-horse-battery-staple',
};

let mongoServer;

async function registerUser(overrides = {}) {
  return request(app)
    .post('/api/v1/auth/register')
    .set('Origin', origin)
    .send({ ...credentials, ...overrides });
}

describe('authentication API', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  afterEach(async () => {
    await User.deleteMany({});
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it('registers a normalized user, stores a bcrypt hash, and returns no secret fields', async () => {
    const response = await registerUser({ email: ' TEST@EXAMPLE.COM ' });

    expect(response.status).toBe(201);
    expect(response.body.data.user).toMatchObject({
      name: credentials.name,
      email: credentials.email,
    });
    expect(response.body.data.user).not.toHaveProperty('password');
    expect(response.body.data.user).not.toHaveProperty('passwordHash');
    expect(response.body.data.user).not.toHaveProperty('role');
    expect(response.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
    expect(response.headers['set-cookie'][0]).toMatch(/SameSite=Strict/i);

    const storedUser = await User.findOne({ email: credentials.email }).select('+passwordHash');
    expect(storedUser.passwordHash).not.toBe(credentials.password);
    expect(await bcrypt.compare(credentials.password, storedUser.passwordHash)).toBe(true);
  });

  it('rejects duplicate email addresses with a conflict response', async () => {
    await registerUser();

    const response = await registerUser({ email: 'TEST@example.com' });

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ success: false });
  });

  it('rejects unexpected registration fields instead of accepting privileged roles', async () => {
    const response = await registerUser({ role: 'admin' });

    expect(response.status).toBe(400);
    expect(await User.countDocuments()).toBe(0);
  });

  it('requires an allowlisted Origin for state-changing requests', async () => {
    const response = await request(app).post('/api/v1/auth/register').send(credentials);
    const disallowedOriginResponse = await request(app)
      .post('/api/v1/auth/register')
      .set('Origin', 'https://attacker.example')
      .send(credentials);

    expect(response.status).toBe(403);
    expect(disallowedOriginResponse.status).toBe(403);
    expect(await User.countDocuments()).toBe(0);
  });

  it('authenticates, returns the current user, updates profile fields, and clears the session on logout', async () => {
    await registerUser();
    const loginResponse = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ email: credentials.email, password: credentials.password });
    const sessionCookie = loginResponse.headers['set-cookie'][0].split(';')[0];

    expect(loginResponse.status).toBe(200);
    expect(loginResponse.body.data.user).not.toHaveProperty('passwordHash');

    const currentUser = await request(app).get('/api/v1/auth/me').set('Cookie', sessionCookie);
    expect(currentUser.status).toBe(200);
    expect(currentUser.body.data.user.email).toBe(credentials.email);

    const profileResponse = await request(app)
      .patch('/api/v1/auth/profile')
      .set('Origin', origin)
      .set('Cookie', sessionCookie)
      .send({ name: 'Updated User' });
    expect(profileResponse.status).toBe(200);
    expect(profileResponse.body.data.user.name).toBe('Updated User');
    expect(profileResponse.body.data.user).not.toHaveProperty('passwordHash');

    const emailResponse = await request(app)
      .patch('/api/v1/auth/profile')
      .set('Origin', origin)
      .set('Cookie', sessionCookie)
      .send({ email: 'UPDATED@example.com' });
    expect(emailResponse.status).toBe(200);
    expect(emailResponse.body.data.user.email).toBe('updated@example.com');

    const forbiddenProfileResponse = await request(app)
      .patch('/api/v1/auth/profile')
      .set('Origin', origin)
      .set('Cookie', sessionCookie)
      .send({ role: 'admin' });
    expect(forbiddenProfileResponse.status).toBe(400);

    const logoutResponse = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', origin)
      .set('Cookie', sessionCookie);
    expect(logoutResponse.status).toBe(200);
    expect(logoutResponse.headers['set-cookie'][0]).toMatch(/Expires=Thu, 01 Jan 1970/i);
    const revokedSessionResponse = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', sessionCookie);
    expect(revokedSessionResponse.status).toBe(401);

    const secondLoginResponse = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ email: 'updated@example.com', password: credentials.password });
    const secondSessionCookie = secondLoginResponse.headers['set-cookie'][0].split(';')[0];
    await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', origin)
      .set('Cookie', sessionCookie);
    const secondSessionResponse = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', secondSessionCookie);
    expect(secondSessionResponse.status).toBe(200);
  });

  it('returns the same error for an unknown account and an incorrect password', async () => {
    await registerUser();
    const wrongPasswordResponse = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ email: credentials.email, password: 'wrong-password' });
    const unknownUserResponse = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ email: 'unknown@example.com', password: credentials.password });

    expect(wrongPasswordResponse.status).toBe(401);
    expect(unknownUserResponse.status).toBe(401);
    expect(wrongPasswordResponse.body.message).toBe(unknownUserResponse.body.message);
  });

  it('rejects an invalid session cookie', async () => {
    const response = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', 'devtrack_session=invalid-token');

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ success: false, message: 'Authentication required' });
  });

  it('supports Bearer token authentication across workspace endpoints and revokes it on logout', async () => {
    const registerRes = await request(app)
      .post('/api/v1/auth/register')
      .set('Origin', origin)
      .send({
        name: 'New Workspace User',
        email: 'bearer.user@example.com',
        password: 'StrongPassword!123',
      });

    expect(registerRes.status).toBe(201);
    const token = registerRes.body.data.token;
    expect(typeof token).toBe('string');
    expect(token.length).toBeGreaterThan(20);

    // Works without cookies (e.g. cross-origin Vercel -> Render) for a new user with 0 projects
    const [meRes, projectsRes, dashboardRes] = await Promise.all([
      request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`),
      request(app).get('/api/v1/projects').set('Authorization', `Bearer ${token}`),
      request(app).get('/api/v1/dashboard/stats').set('Authorization', `Bearer ${token}`),
    ]);

    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('bearer.user@example.com');
    expect(projectsRes.status).toBe(200);
    expect(projectsRes.body.data).toEqual([]);
    expect(dashboardRes.status).toBe(200);

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', origin)
      .set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(afterLogout.status).toBe(401);
  });
});
