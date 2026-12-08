/**
 * Authentication Middleware
 * Handles API key authentication for admin endpoints
 */

const crypto = require("crypto");
const config = require("../config/environment");

/**
 * Verify API key for admin endpoints (fail closed if key is not configured)
 */
function verifyApiKey(req, res, next) {
  const configuredKey = process.env.ADMIN_API_KEY;
  if (!configuredKey) {
    console.error("❌ ADMIN_API_KEY is not configured; rejecting admin request");
    return res.status(500).json({
      error: "Server Configuration Error",
      message: "Admin API key is not configured",
    });
  }

  const headerKey = req.header("x-api-key");
  const isValid =
    typeof headerKey === "string" &&
    Buffer.byteLength(headerKey) === Buffer.byteLength(configuredKey) &&
    crypto.timingSafeEqual(Buffer.from(headerKey), Buffer.from(configuredKey));

  if (!isValid) {
    console.warn(`⚠️  Invalid API key attempt from IP: ${req.ip || "unknown"}`);
    return res.status(401).json({
      error: "Unauthorized",
      message: "Valid API key required for admin operations",
    });
  }

  next();
}

module.exports = {
  verifyApiKey,
};
