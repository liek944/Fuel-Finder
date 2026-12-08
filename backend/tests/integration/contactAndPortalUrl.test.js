const request = require('supertest');

jest.mock('../../services/emailService', () => ({
  sendEmail: jest.fn(),
  sendWelcomeEmail: jest.fn(),
}));
jest.mock('../../services/ownerManagementService', () => ({
  createOwner: jest.fn(),
  assignStationsToOwner: jest.fn(),
}));
jest.mock('../../utils/logger', () => ({
  info: jest.fn(),
  error: jest.fn(),
  warn: jest.fn(),
}));

const app = require('../../app');
const emailService = require('../../services/emailService');
const ownerManagementService = require('../../services/ownerManagementService');
const ownerManagementController = require('../../controllers/ownerManagementController');

describe('Contact API & configurable owner portal URLs (WP-04)', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.clearAllMocks();
  });

  it('POST /api/contact rejects invalid payload with 400', async () => {
    const res = await request(app)
      .post('/api/contact')
      .send({ name: '', email: 'not-an-email', message: 'hi' });

    expect(res.statusCode).toBe(400);
    expect(emailService.sendEmail).not.toHaveBeenCalled();
  });

  it('POST /api/contact returns 503 when CONTACT_EMAIL and SMTP_USER are unset', async () => {
    delete process.env.CONTACT_EMAIL;
    delete process.env.SMTP_USER;

    const res = await request(app)
      .post('/api/contact')
      .send({
        name: 'Driver',
        email: 'driver@example.com',
        message: 'Diesel price at Calapan is 58.50',
      });

    expect(res.statusCode).toBe(503);
    expect(res.body.success).toBe(false);
    expect(emailService.sendEmail).not.toHaveBeenCalled();
  });

  it('POST /api/contact returns 503 when email delivery fails', async () => {
    process.env.CONTACT_EMAIL = 'support@example.com';
    emailService.sendEmail.mockResolvedValue({ success: false, error: 'SMTP timeout' });

    const res = await request(app)
      .post('/api/contact')
      .send({
        name: 'Driver',
        email: 'driver@example.com',
        message: 'Diesel price at Calapan is 58.50',
      });

    expect(res.statusCode).toBe(503);
    expect(res.body).toEqual({ success: false, message: 'SMTP timeout' });
  });

  it('POST /api/contact escapes HTML and sends email on valid submission', async () => {
    process.env.CONTACT_EMAIL = 'support@example.com';
    emailService.sendEmail.mockResolvedValue({ success: true, messageId: 'msg-1' });

    const res = await request(app)
      .post('/api/contact')
      .send({
        name: 'Juan <script>',
        email: 'juan@example.com',
        message: 'Price & info <updated>\nLine 2',
        subscribeNewsletter: true,
      });

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ success: true, message: 'Message sent successfully.' });
    expect(emailService.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'support@example.com',
        subject: '[Fuel Finder Contact] Juan <script>',
        html: expect.stringContaining('Juan &lt;script&gt;'),
      })
    );
    expect(emailService.sendEmail.mock.calls[0][0].html).toContain(
      'Price &amp; info &lt;updated&gt;<br />Line 2'
    );
  });

  it('buildOwnerPortalUrl uses env template, base domain, or Netlify fallback without .fuelfinder.com', () => {
    delete process.env.OWNER_PORTAL_URL_TEMPLATE;
    delete process.env.OWNER_PORTAL_BASE_DOMAIN;
    expect(ownerManagementController.buildOwnerPortalUrl('acme')).toBe(
      'https://acme-portal.netlify.app'
    );

    process.env.OWNER_PORTAL_BASE_DOMAIN = 'fuel.example.org';
    expect(ownerManagementController.buildOwnerPortalUrl('acme')).toBe(
      'https://acme.fuel.example.org'
    );

    process.env.OWNER_PORTAL_URL_TEMPLATE = 'https://portal.example.org/{domain}/login';
    expect(ownerManagementController.buildOwnerPortalUrl('acme')).toBe(
      'https://portal.example.org/acme/login'
    );
  });

  it('createOwner returns configured portal_url instead of hardcoded .fuelfinder.com', async () => {
    process.env.OWNER_PORTAL_URL_TEMPLATE = 'https://{domain}.owners.example.org';
    ownerManagementService.createOwner.mockResolvedValue({
      id: 'owner-1',
      name: 'Acme Fuel',
      domain: 'acme',
    });

    const req = {
      body: { name: 'Acme Fuel', domain: 'acme' },
    };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    await ownerManagementController.createOwner(req, res);

    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        portal_url: 'https://acme.owners.example.org',
      })
    );
  });
});
