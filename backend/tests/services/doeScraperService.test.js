const fs = require('fs');
const path = require('path');
const request = require('supertest');
const axios = require('axios');
const pdfParse = require('pdf-parse');

jest.mock('axios');
jest.mock('pdf-parse', () => jest.fn());
jest.mock('../../services/emailService', () => ({
  sendEmail: jest.fn().mockResolvedValue({ messageId: 'mock-id' }),
}));
jest.mock('../../config/database', () => ({
  pool: {
    query: jest.fn(),
  },
  testConnection: jest.fn().mockResolvedValue(true),
}));
jest.mock('../../utils/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

const { pool } = require('../../config/database');
const { sendEmail } = require('../../services/emailService');
const doeScraperService = require('../../services/doeScraperService');
const app = require('../../app');

describe('DOE Scraper & Owner Notifications (WP-03)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('parsePdf', () => {
    it('returns null when PDF text has no parseable fuel prices instead of hardcoded fallbacks', async () => {
      axios.get.mockResolvedValueOnce({ data: Buffer.from('%PDF-mock') });
      pdfParse.mockResolvedValueOnce({
        text: 'Department of Energy Regional Advisory - No numeric table extracted',
      });

      const result = await doeScraperService.parsePdf('https://example.com/doe.pdf');

      expect(result).toBeNull();
    });

    it('parses available fuel prices and leaves missing optional fuels as null', async () => {
      axios.get.mockResolvedValueOnce({ data: Buffer.from('%PDF-mock') });
      pdfParse.mockResolvedValueOnce({
        text: 'MIMAROPA Pump Prices\nGasoline: 61.45\nDiesel: 56.80\nRollback 1.20',
      });

      const result = await doeScraperService.parsePdf('https://example.com/doe.pdf');

      expect(result).toEqual(
        expect.objectContaining({
          gasoline_price: 61.45,
          diesel_price: 56.8,
          kerosene_price: null,
          pdf_url: 'https://example.com/doe.pdf',
        })
      );
    });
  });

  describe('runDoeScraper', () => {
    it('skips DB insert and owner notifications when parsePdf returns null', async () => {
      axios.get
        .mockResolvedValueOnce({ data: '<a href="/mimaropa.pdf">MIMAROPA</a>' })
        .mockResolvedValueOnce({ data: Buffer.from('%PDF-mock') });
      pdfParse.mockResolvedValueOnce({ text: 'Unrecognized layout' });

      await doeScraperService.runDoeScraper();

      expect(pool.query).not.toHaveBeenCalled();
      expect(sendEmail).not.toHaveBeenCalled();
    });
  });

  describe('notifyOwners', () => {
    it('queries active owners, inserts owner_notifications with owners.id, and isolates email failures', async () => {
      const owner1Id = '11111111-1111-4111-8111-111111111111';
      const owner2Id = '22222222-2222-4222-8222-222222222222';
      const owner3Id = '33333333-3333-4333-8333-333333333333';

      pool.query
        .mockResolvedValueOnce({
          rows: [
            { id: owner1Id, name: 'Station A', contact_person: 'Alice', email: 'alice@example.com' },
            { id: owner2Id, name: 'Station B', contact_person: null, email: null },
            { id: owner3Id, name: 'Station C', contact_person: 'Charlie', email: 'charlie@example.com' },
          ],
        })
        .mockResolvedValue({});

      sendEmail
        .mockRejectedValueOnce(new Error('SMTP timeout'))
        .mockResolvedValueOnce({ messageId: 'ok' });

      await doeScraperService.notifyOwners(42, {
        gasoline_price: 61.45,
        diesel_price: 56.8,
        kerosene_price: null,
        gasoline_adjustment: 0,
        diesel_adjustment: 0,
        kerosene_adjustment: 0,
        pdf_url: 'https://example.com/doe.pdf',
      });

      expect(pool.query).toHaveBeenCalledWith(
        expect.stringMatching(/FROM owners WHERE is_active = TRUE/i)
      );

      const insertCalls = pool.query.mock.calls.filter(([sql]) =>
        sql.includes('INSERT INTO owner_notifications')
      );
      expect(insertCalls).toHaveLength(3);
      expect(insertCalls.map(([, params]) => params[0])).toEqual([owner1Id, owner2Id, owner3Id]);
      expect(insertCalls[0][1][3]).not.toContain('null');
      expect(insertCalls[0][1][4]).toBe('https://example.com/doe.pdf');

      // owner2 has null email so only owner1 and owner3 trigger sendEmail; owner1 failure does not block owner3
      expect(sendEmail).toHaveBeenCalledTimes(2);
      expect(sendEmail).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ to: 'alice@example.com' })
      );
      expect(sendEmail).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ to: 'charlie@example.com' })
      );
    });
  });

  describe('owner_notifications schema and routes alignment', () => {
    it('migrations 014 and 015 reference owners(id) rather than users(id)', () => {
      const m14 = fs.readFileSync(
        path.join(__dirname, '../../database/migrations/014_add_doe_prices_and_notifications.sql'),
        'utf8'
      );
      const m15 = fs.readFileSync(
        path.join(__dirname, '../../database/migrations/015_fix_owner_notifications_fk.sql'),
        'utf8'
      );

      expect(m14).toMatch(/REFERENCES\s+owners\(id\)/i);
      expect(m14).not.toMatch(/REFERENCES\s+users\(id\)/i);
      expect(m15).toMatch(/REFERENCES\s+owners\(id\)/i);
      expect(m15).not.toMatch(/REFERENCES\s+users\(id\)/i);
    });

    it('GET /api/notifications, /unread-count, and PUT /:id/read query owner_notifications with req.ownerData.id', async () => {
      const ownerId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
      const notifId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
      const apiKey = 'owner-secret-key';

      const ownerRow = {
        id: ownerId,
        name: 'Test Owner',
        domain: 'notif-test-owner',
        email: 'owner@example.com',
        contact_person: 'Owner',
        phone: '123',
        is_active: true,
        created_at: new Date(),
        theme_config: null,
      };

      pool.query.mockImplementation(async (sql) => {
        if (sql.includes('FROM owners') && sql.includes('WHERE domain = $1')) {
          return { rows: [ownerRow] };
        }
        if (sql.includes('SELECT api_key, is_active FROM owners')) {
          return { rows: [{ api_key: apiKey, is_active: true }] };
        }
        if (sql.includes('INSERT INTO owner_activity_logs')) {
          return { rows: [] };
        }
        if (sql.includes('SELECT * FROM owner_notifications')) {
          return { rows: [{ id: notifId, owner_id: ownerId, title: 'DOE Weekly Price Update', is_read: false }] };
        }
        if (sql.includes('SELECT COUNT(*) as count FROM owner_notifications')) {
          return { rows: [{ count: '1' }] };
        }
        if (sql.includes('UPDATE owner_notifications')) {
          return { rows: [{ id: notifId, owner_id: ownerId, is_read: true }] };
        }
        return { rows: [] };
      });

      const listRes = await request(app)
        .get('/api/notifications')
        .set('x-owner-domain', 'notif-test-owner')
        .set('x-api-key', apiKey);
      expect(listRes.statusCode).toBe(200);
      expect(listRes.body.notifications).toHaveLength(1);
      expect(listRes.body.notifications[0].owner_id).toBe(ownerId);

      const countRes = await request(app)
        .get('/api/notifications/unread-count')
        .set('x-owner-domain', 'notif-test-owner')
        .set('x-api-key', apiKey);
      expect(countRes.statusCode).toBe(200);
      expect(countRes.body.count).toBe(1);

      const readRes = await request(app)
        .put(`/api/notifications/${notifId}/read`)
        .set('x-owner-domain', 'notif-test-owner')
        .set('x-api-key', apiKey);
      expect(readRes.statusCode).toBe(200);
      expect(readRes.body.notification.is_read).toBe(true);
    });
  });
});
