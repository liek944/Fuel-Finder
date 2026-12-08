const fs = require("fs");
const path = require("path");
const express = require("express");
const request = require("supertest");

jest.mock("axios", () => ({
  get: jest.fn(),
}));
jest.mock("../../services/priceAggregator.service", () => ({
  fetchAndAggregateFuelPrices: jest.fn(),
}));
jest.mock("../../services/doeScraperService", () => ({
  runDoeScraper: jest.fn(),
  getLatestPdfUrl: jest.fn(),
  parsePdf: jest.fn(),
}));
jest.mock("../../utils/logger", () => ({
  info: jest.fn(),
  error: jest.fn(),
  warn: jest.fn(),
}));

const axios = require("axios");
const app = require("../../app");
const { createRateLimiter } = require("../../middleware/rateLimiter");
const adminRateLimit = require("../../middleware/adminRateLimiter");
const routeRoutes = require("../../routes/routeRoutes");
const userActivityTracker = require("../../services/userActivityTracker");
const { pool } = require("../../config/database");
const { fetchAndAggregateFuelPrices } = require("../../services/priceAggregator.service");
const { runDoeScraper } = require("../../services/doeScraperService");

describe("WP-05: Server Scaling, Pool Consolidation & Serverless Cron", () => {
  const originalCronSecret = process.env.CRON_SECRET;
  const originalAdminKey = process.env.ADMIN_API_KEY;

  beforeEach(() => {
    jest.clearAllMocks();
    routeRoutes.routeCache.clear();
    userActivityTracker.clearAllSessions();
  });

  afterEach(() => {
    if (originalCronSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalCronSecret;

    if (originalAdminKey === undefined) delete process.env.ADMIN_API_KEY;
    else process.env.ADMIN_API_KEY = originalAdminKey;
  });

  describe("Trust proxy & bounded LRU rate limiters", () => {
    it("sets trust proxy to 1 hop and ignores spoofed leftmost X-Forwarded-For", async () => {
      expect(app.get("trust proxy")).toBe(1);

      const probeApp = express();
      probeApp.set("trust proxy", app.get("trust proxy"));
      probeApp.get("/ip", (req, res) => res.json({ ip: req.ip }));

      const res = await request(probeApp)
        .get("/ip")
        .set("X-Forwarded-For", "203.0.113.99, 198.51.100.7");

      expect(res.statusCode).toBe(200);
      expect(res.body.ip).toBe("198.51.100.7");
    });

    it("bounds rate limiter buckets with LRU eviction and enforces limits", () => {
      const limiter = createRateLimiter({ windowMs: 1000, max: 2, maxEntries: 2 });
      const makeRes = () => ({
        headers: {},
        statusCode: 200,
        body: null,
        setHeader(k, v) {
          this.headers[k] = v;
        },
        status(code) {
          this.statusCode = code;
          return this;
        },
        json(payload) {
          this.body = payload;
          return this;
        },
      });

      const next = jest.fn();
      limiter({ ip: "10.0.0.1", headers: { "x-forwarded-for": "1.1.1.1" } }, makeRes(), next);
      limiter({ ip: "10.0.0.1", headers: { "x-forwarded-for": "2.2.2.2" } }, makeRes(), next);
      const blockedRes = makeRes();
      limiter({ ip: "10.0.0.1", headers: { "x-forwarded-for": "3.3.3.3" } }, blockedRes, next);

      expect(next).toHaveBeenCalledTimes(2);
      expect(blockedRes.statusCode).toBe(429);
      expect(blockedRes.headers["Retry-After"]).toBeDefined();

      // LRU bound: adding 2 more distinct IPs evicts oldest entry beyond maxEntries=2
      limiter({ ip: "10.0.0.2", headers: {} }, makeRes(), next);
      limiter({ ip: "10.0.0.3", headers: {} }, makeRes(), next);
      expect(limiter.buckets.size).toBe(2);
      expect(limiter.buckets.has("10.0.0.1")).toBe(false);
    });

    it("backs adminRateLimit with a bounded LRUCache", () => {
      expect(adminRateLimit.buckets).toBeDefined();
      expect(adminRateLimit.buckets.max).toBeGreaterThan(0);
      expect(adminRateLimit.buckets.ttl).toBe(60000);
    });
  });

  describe("Bounded routeCache & UserActivityTracker LRU", () => {
    it("caches /api/route responses in a bounded LRUCache", async () => {
      expect(routeRoutes.routeCache.max).toBe(500);
      expect(routeRoutes.routeCache.ttl).toBe(5 * 60 * 1000);

      axios.get.mockResolvedValueOnce({
        data: {
          routes: [
            {
              distance: 2500,
              duration: 300,
              geometry: {
                coordinates: [
                  [121.51, 12.58],
                  [121.52, 12.59],
                ],
              },
            },
          ],
        },
      });

      const first = await request(app)
        .get("/api/route")
        .query({ start: "12.58,121.51", end: "12.59,121.52" });
      const second = await request(app)
        .get("/api/route")
        .query({ start: "12.58,121.51", end: "12.59,121.52" });

      expect(first.statusCode).toBe(200);
      expect(second.statusCode).toBe(200);
      expect(second.body).toEqual(first.body);
      expect(axios.get).toHaveBeenCalledTimes(1);
    });

    it("bounds UserActivityTracker sessions with LRUCache and skips test cleanup timer", () => {
      expect(userActivityTracker.activeSessions.max).toBe(10000);
      expect(userActivityTracker.cleanupTimer).toBeNull();

      userActivityTracker.recordActivity({
        sessionId: "sess-1234567890",
        userAgent: "Android Mobile",
        page: "main",
      });
      expect(userActivityTracker.getActiveUserCount()).toBe(1);
    });
  });

  describe("Serverless authenticated cron endpoints", () => {
    it("fails closed with 503 when neither CRON_SECRET nor ADMIN_API_KEY is set", async () => {
      delete process.env.CRON_SECRET;
      delete process.env.ADMIN_API_KEY;
      const config = require("../../config/environment");
      const prevConfigKey = config.adminApiKey;
      config.adminApiKey = "";

      try {
        const res = await request(app).get("/api/cron/doe-scraper");
        expect(res.statusCode).toBe(503);
        expect(runDoeScraper).not.toHaveBeenCalled();
      } finally {
        config.adminApiKey = prevConfigKey;
      }
    });

    it("rejects unauthorized cron requests with 401", async () => {
      process.env.CRON_SECRET = "super-secret-cron-token";

      const res = await request(app)
        .get("/api/cron/weekly-prices")
        .set("Authorization", "Bearer wrong-token");

      expect(res.statusCode).toBe(401);
      expect(fetchAndAggregateFuelPrices).not.toHaveBeenCalled();
    });

    it("runs weekly-prices when authorized via Vercel CRON_SECRET Bearer header", async () => {
      process.env.CRON_SECRET = "super-secret-cron-token";
      fetchAndAggregateFuelPrices.mockResolvedValueOnce([
        { fuel_type: "Diesel", average_price: 58.5 },
      ]);

      const res = await request(app)
        .get("/api/cron/weekly-prices")
        .set("Authorization", "Bearer super-secret-cron-token");

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({
        success: true,
        job: "weekly-prices",
        updated: 1,
      });
      expect(fetchAndAggregateFuelPrices).toHaveBeenCalledTimes(1);
    });

    it("runs doe-scraper when authorized via ADMIN_API_KEY header", async () => {
      delete process.env.CRON_SECRET;
      process.env.ADMIN_API_KEY = "admin-cron-key";
      runDoeScraper.mockResolvedValueOnce(undefined);

      const res = await request(app)
        .post("/api/cron/doe-scraper")
        .set("x-api-key", "admin-cron-key");

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({
        success: true,
        job: "doe-scraper",
      });
      expect(runDoeScraper).toHaveBeenCalledTimes(1);
    });
  });

  describe("PostgreSQL pool consolidation", () => {
    it("removes legacy backend/database/db.js", () => {
      const legacyDbPath = path.join(__dirname, "../../database/db.js");
      expect(fs.existsSync(legacyDbPath)).toBe(false);
    });

    it("logs idle pool errors without calling process.exit", () => {
      const exitSpy = jest.spyOn(process, "exit").mockImplementation(() => {});
      const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

      try {
        pool.emit("error", new Error("transient idle socket drop"));
        expect(exitSpy).not.toHaveBeenCalled();
        expect(errorSpy).toHaveBeenCalledWith(
          "Unexpected error on idle PostgreSQL client:",
          expect.any(Error)
        );
      } finally {
        exitSpy.mockRestore();
        errorSpy.mockRestore();
      }
    });

    it("imports shared config/database pool in all consolidated runtime modules", () => {
      const modules = [
        "../../routes/regionalPrices.js",
        "../../services/imageService.js",
        "../../services/priceAggregator.service.js",
        "../../services/doeScraperService.js",
        "../../database/init.js",
      ];

      for (const rel of modules) {
        const src = fs.readFileSync(path.join(__dirname, rel), "utf8");
        expect(src).toMatch(/require\(["']\.\.\/config\/database["']\)/);
        expect(src).not.toMatch(/require\(["'][^"']*database\/db["']\)/);
        expect(src).not.toMatch(/new Pool\(/);
      }
    });
  });
});
