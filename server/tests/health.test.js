import request from 'supertest';
import { describe, expect, it } from 'vitest';
import defaultApp, { app } from '../src/app.js';
import { connectToDatabase } from '../src/db/connect.js';

describe('GET /api/v1/health', () => {
  it('returns a successful health response without starting the server', async () => {
    expect(typeof defaultApp).toBe('function');
    expect(defaultApp).toBe(app);

    const response = await request(defaultApp).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      data: { status: 'ok' },
    });
  });

  it('exports Express app cleanly for Vercel serverless runtime and reuses MongoDB connection', async () => {
    const previousVercel = process.env.VERCEL;
    process.env.VERCEL = '1';
    try {
      const serverModule = await import('../server.js');
      expect(serverModule.default).toBe(app);

      const [conn1, conn2] = await Promise.all([connectToDatabase(), connectToDatabase()]);
      expect(conn1).toBe(conn2);
      expect(conn1.readyState).toBe(1);
    } finally {
      if (previousVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = previousVercel;
    }
  });
});
