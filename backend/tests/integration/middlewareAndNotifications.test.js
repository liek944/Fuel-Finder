const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const { z } = require('zod');

jest.mock('../../config/database', () => ({
  pool: { query: jest.fn() },
  testConnection: jest.fn(),
}));

const { pool } = require('../../config/database');
const { validate } = require('../../middleware/validate');
const {
  generateToken,
  verifyToken,
  optionalAuth,
  requireRole,
  JWT_SECRET,
} = require('../../middleware/jwtAuth');
const notificationRoutes = require('../../routes/notificationRoutes');

describe('Middleware & Owner Notification Regression Tests (WP-06)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('validate middleware', () => {
    const app = express();
    app.use(express.json());
    app.post(
      '/items/:id',
      validate({
        params: z.object({ id: z.coerce.number().int().positive() }),
        query: z.object({ dryRun: z.enum(['true', 'false']).optional() }),
        body: z.object({
          email: z.string().email(),
          password: z.string().min(8),
        }),
      }),
      (req, res) => res.json({ validated: req.validated })
    );

    it('attaches coerced params, query, and body to req.validated', async () => {
      const res = await request(app)
        .post('/items/42?dryRun=true')
        .send({ email: 'driver@example.com', password: 'password123' });

      expect(res.status).toBe(200);
      expect(res.body.validated).toEqual({
        params: { id: 42 },
        query: { dryRun: 'true' },
        body: { email: 'driver@example.com', password: 'password123' },
      });
    });

    it('rejects invalid payloads with 400 and field details', async () => {
      const res = await request(app)
        .post('/items/42')
        .send({ email: 'not-an-email', password: 'short' });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation Error');
      expect(res.body.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'email' }),
          expect.objectContaining({ field: 'password' }),
        ])
      );
    });
  });

  describe('jwtAuth middleware', () => {
    const app = express();
    app.get('/protected', verifyToken, (req, res) => res.json({ user: req.user }));
    app.get('/optional', optionalAuth, (req, res) => res.json({ user: req.user }));
    app.get('/admin-only', verifyToken, requireRole('admin'), (req, res) =>
      res.json({ ok: true })
    );

    it('accepts valid Bearer token and populates req.user', async () => {
      const token = generateToken({
        id: 7,
        email: 'user@example.com',
        role: 'user',
        display_name: 'Driver',
      });
      const res = await request(app)
        .get('/protected')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({
        id: 7,
        email: 'user@example.com',
        role: 'user',
      });
    });

    it('rejects missing, invalid, and expired tokens with 401', async () => {
      const missing = await request(app).get('/protected');
      expect(missing.status).toBe(401);

      const invalid = await request(app)
        .get('/protected')
        .set('Authorization', 'Bearer not-a-jwt');
      expect(invalid.status).toBe(401);
      expect(invalid.body.code).toBe('INVALID_TOKEN');

      const expiredToken = jwt.sign({ id: 7, role: 'user' }, JWT_SECRET, {
        expiresIn: -10,
      });
      const expired = await request(app)
        .get('/protected')
        .set('Authorization', `Bearer ${expiredToken}`);
      expect(expired.status).toBe(401);
      expect(expired.body.code).toBe('TOKEN_EXPIRED');
    });

    it('enforces role checks and allows unauthenticated optionalAuth requests', async () => {
      const opt = await request(app).get('/optional');
      expect(opt.status).toBe(200);
      expect(opt.body.user).toBeNull();

      const driverToken = generateToken({ id: 1, email: 'd@e.com', role: 'user' });
      const forbidden = await request(app)
        .get('/admin-only')
        .set('Authorization', `Bearer ${driverToken}`);
      expect(forbidden.status).toBe(403);

      const adminToken = generateToken({ id: 2, email: 'a@e.com', role: 'admin' });
      const allowed = await request(app)
        .get('/admin-only')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(allowed.status).toBe(200);
    });
  });

  describe('owner notification routes', () => {
    const app = express();
    app.use(express.json());
    app.use('/api/owner/notifications', notificationRoutes);

    const mockOwner = {
      id: 99,
      name: 'Mindoro Fuels',
      domain: 'mindorofuels',
      email: 'owner@mindorofuels.ph',
      is_active: true,
    };

    const mockOwnerQueries = (extraHandler) => {
      pool.query.mockImplementation(async (sql, params) => {
        if (sql.includes('FROM owners') && sql.includes('WHERE domain = $1')) {
          return { rows: params[0] === 'mindorofuels' ? [mockOwner] : [] };
        }
        if (sql.includes('SELECT api_key, is_active FROM owners')) {
          return { rows: [{ api_key: 'valid-owner-key', is_active: true }] };
        }
        if (sql.includes('INSERT INTO owner_activity_logs')) {
          return { rows: [] };
        }
        return extraHandler ? extraHandler(sql, params) : { rows: [] };
      });
    };

    it('rejects requests without owner domain (403) or API key (401)', async () => {
      const noOwner = await request(app).get('/api/owner/notifications');
      expect(noOwner.status).toBe(403);

      mockOwnerQueries();
      const noKey = await request(app)
        .get('/api/owner/notifications')
        .set('x-owner-domain', 'mindorofuels');
      expect(noKey.status).toBe(401);

      const wrongKey = await request(app)
        .get('/api/owner/notifications')
        .set('x-owner-domain', 'mindorofuels')
        .set('x-api-key', 'wrong-key');
      expect(wrongKey.status).toBe(403);
    });

    it('fetches notifications and unread count scoped to owners.id', async () => {
      mockOwnerQueries((sql, params) => {
        if (sql.includes('SELECT * FROM owner_notifications')) {
          expect(params).toEqual([99]);
          return { rows: [{ id: 1, owner_id: 99, title: 'DOE Update', is_read: false }] };
        }
        if (sql.includes('SELECT COUNT(*) as count FROM owner_notifications')) {
          expect(params).toEqual([99]);
          return { rows: [{ count: '3' }] };
        }
        return { rows: [] };
      });

      const listRes = await request(app)
        .get('/api/owner/notifications')
        .set('x-owner-domain', 'mindorofuels')
        .set('x-api-key', 'valid-owner-key');
      expect(listRes.status).toBe(200);
      expect(listRes.body.notifications).toHaveLength(1);
      expect(listRes.body.notifications[0].owner_id).toBe(99);

      const countRes = await request(app)
        .get('/api/owner/notifications/unread-count')
        .set('x-owner-domain', 'mindorofuels')
        .set('x-api-key', 'valid-owner-key');
      expect(countRes.status).toBe(200);
      expect(countRes.body.count).toBe(3);
    });

    it('scopes mark-as-read to owner_id and returns 404 when not owned', async () => {
      mockOwnerQueries((sql, params) => {
        if (sql.includes('UPDATE owner_notifications')) {
          expect(params).toEqual(['555', 99]);
          return { rows: [] };
        }
        return { rows: [] };
      });

      const res = await request(app)
        .put('/api/owner/notifications/555/read')
        .set('x-owner-domain', 'mindorofuels')
        .set('x-api-key', 'valid-owner-key');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });
  });
});
