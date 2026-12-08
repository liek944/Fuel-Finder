/**
 * Express Application Configuration
 * Sets up middleware, routes, and error handling
 */
require('./utils/polyfills');


const express = require("express");
const cors = require("cors");
const path = require("path");
const config = require("./config/environment");

// Middleware imports
const { errorHandler, notFound } = require("./middleware/errorHandler");
const { optionalOwnerDetection } = require("./middleware/ownerDetection");

// Route imports
const apiRoutes = require("./routes");

// Create Express application
const app = express();

// Trust exactly 1 reverse proxy hop (EC2 load balancer / Vercel edge) so clients cannot spoof X-Forwarded-For
app.set("trust proxy", 1);

// Middleware setup - CORS with explicit allowed origins
const normalizeOrigin = (origin) => origin.trim().replace(/\/+$/, "");
const allowedOrigins = config.allowedOrigins
  ? config.allowedOrigins.split(",").map(normalizeOrigin).filter(Boolean)
  : ["http://localhost:3000", "http://localhost:3001"];

console.log("🌐 CORS allowed origins:", allowedOrigins);

app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (mobile apps, Postman, curl, etc.)
    if (!origin) return callback(null, true);

    if (allowedOrigins.includes(normalizeOrigin(origin))) {
      callback(null, true);
    } else {
      console.warn(`⚠️  CORS blocked origin: ${origin}`);
      const corsError = new Error("Not allowed by CORS");
      corsError.statusCode = 403;
      callback(corsError);
    }
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "x-api-key", "x-owner-domain", "X-Session-Id"],
  exposedHeaders: ["Content-Range", "X-Content-Range"],
  maxAge: 86400, // 24 hours
}));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Serve local uploaded images outside Vercel serverless deployments
if (!process.env.VERCEL) {
  app.use("/api/images", express.static(path.join(__dirname, "uploads", "images"), { index: false }));
}

// Log requests in development
app.use((req, res, next) => {
  const logger = require("./utils/logger");
  logger.info(`${req.method} ${req.path}`);
  next();
});

// Apply optional owner detection to all requests
// This attaches owner context if request comes from owner subdomain
app.use(optionalOwnerDetection);

// API routes
app.use("/api", apiRoutes);

// 404 handler
app.use(notFound);

// Error handler (must be last)
app.use(errorHandler);

module.exports = app;
