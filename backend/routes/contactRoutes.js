const express = require('express');
const { z } = require('zod');
const { validate } = require('../middleware/validate');
const { createRateLimiter } = require('../middleware/rateLimiter');
const { sendEmail } = require('../services/emailService');
require('../config/environment');

const router = express.Router();

const contactRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Too many contact submissions, please try again later.',
});

const contactSchema = {
  body: z.object({
    name: z.string().trim().min(1, 'Name is required').max(120),
    email: z.string().trim().email('Valid email is required').max(254),
    message: z.string().trim().min(5, 'Message must be at least 5 characters').max(5000),
    subscribeNewsletter: z.boolean().optional().default(false),
  }),
};

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

router.post('/', contactRateLimit, validate(contactSchema), async (req, res) => {
  const { name, email, message, subscribeNewsletter } = req.validated.body;
  const recipient = (process.env.CONTACT_EMAIL || process.env.SMTP_USER || '').trim();

  if (!recipient) {
    return res.status(503).json({
      success: false,
      message: 'Contact email is not configured. Please email us directly.',
    });
  }

  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safeMessage = escapeHtml(message).replace(/\n/g, '<br />');

  const result = await sendEmail({
    to: recipient,
    subject: `[Fuel Finder Contact] ${name}`,
    html: `
      <h2>New Contact Message</h2>
      <p><strong>Name:</strong> ${safeName}</p>
      <p><strong>Email:</strong> ${safeEmail}</p>
      <p><strong>Newsletter opt-in:</strong> ${subscribeNewsletter ? 'Yes' : 'No'}</p>
      <hr />
      <p>${safeMessage}</p>
    `,
  });

  if (!result || !result.success) {
    return res.status(503).json({
      success: false,
      message: (result && (result.error || result.reason)) || 'Failed to deliver message.',
    });
  }

  return res.status(200).json({
    success: true,
    message: 'Message sent successfully.',
  });
});

module.exports = router;
module.exports.escapeHtml = escapeHtml;
