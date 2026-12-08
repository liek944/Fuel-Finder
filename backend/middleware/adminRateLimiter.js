/**
 * Admin Rate Limiting Middleware
 * More lenient rate limiting for authenticated admin endpoints
 * to support dashboard auto-refresh functionality
 */

const { createRateLimiter } = require("./rateLimiter");

// Admin-specific rate limit: 60 requests per minute (higher than general limit)
const adminRateLimit = createRateLimiter({
  windowMs: 60000,
  max: 60,
  message: (retryAfterSec) => `Too many requests. Try again in ${retryAfterSec}s`,
});

module.exports = adminRateLimit;
