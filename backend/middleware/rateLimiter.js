/**
 * Rate Limiting Middleware
 * Implements per-IP rate limiting with a bounded LRU fixed-window cache
 */

const { LRUCache } = require("lru-cache");
const config = require("../config/environment");

const DEFAULT_MAX_BUCKETS = 10000;

function getClientKey(req) {
  return req.ip || req.socket?.remoteAddress || "unknown";
}

/**
 * Create a custom rate limiter with specific options
 * @param {Object} options - Rate limiter configuration
 * @param {number} options.windowMs - Time window in milliseconds
 * @param {number} options.max - Maximum number of requests in the window
 * @param {string|Function} options.message - Custom error message or (retryAfterSec) => string
 * @param {number} options.maxEntries - Maximum tracked IPs before LRU eviction
 * @returns {Function} Express middleware function
 */
function createRateLimiter(options = {}) {
  const {
    windowMs = config.rateLimit.windowMs,
    max = config.rateLimit.max,
    message = "Too many requests, please try again later",
    maxEntries = DEFAULT_MAX_BUCKETS,
  } = options;

  // shortcut: per-process LRU cache resets across Vercel serverless instances; upgrade to Redis if distributed rate limiting is needed
  const buckets = new LRUCache({
    max: maxEntries,
    ttl: windowMs,
  });

  function customRateLimit(req, res, next) {
    try {
      const key = getClientKey(req);
      const now = Date.now();
      let bucket = buckets.get(key);

      if (!bucket || now > bucket.reset) {
        bucket = { count: 1, reset: now + windowMs };
      } else {
        bucket.count += 1;
      }

      const ttlRemaining = Math.max(1, bucket.reset - now);
      buckets.set(key, bucket, { ttl: ttlRemaining });

      const remaining = Math.max(0, max - bucket.count);
      const retryAfterSec = Math.ceil(Math.max(0, bucket.reset - now) / 1000);

      res.setHeader("X-RateLimit-Limit", String(max));
      res.setHeader("X-RateLimit-Remaining", String(remaining));
      res.setHeader("X-RateLimit-Reset", String(Math.floor(bucket.reset / 1000)));

      if (bucket.count > max) {
        res.setHeader("Retry-After", String(retryAfterSec));
        return res.status(429).json({
          error: "Rate limit exceeded",
          message: typeof message === "function" ? message(retryAfterSec) : message,
        });
      }
      next();
    } catch (e) {
      next();
    }
  }

  customRateLimit.buckets = buckets;
  return customRateLimit;
}

const rateLimit = createRateLimiter({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  message: (retryAfterSec) => `Too many requests. Try again in ${retryAfterSec}s`,
});

module.exports = rateLimit;
module.exports.createRateLimiter = createRateLimiter;
