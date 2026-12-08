const request = require("supertest");

jest.mock("../../config/database", () => ({
  pool: { query: jest.fn() },
  testConnection: jest.fn(),
}));
jest.mock("../../services/doeScraperService", () => ({
  runDoeScraper: jest.fn().mockResolvedValue(undefined),
  getLatestPdfUrl: jest.fn(),
  parsePdf: jest.fn(),
}));
jest.mock("../../services/emailService", () => ({
  sendEmail: jest.fn().mockResolvedValue(undefined),
  sendWelcomeEmail: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("../../utils/logger", () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

const app = require("../../app");
const config = require("../../config/environment");
const { pool } = require("../../config/database");

describe("WP-01 Security, Auth & CORS Hardening", () => {
  const originalAdminKey = process.env.ADMIN_API_KEY;
  const originalNodeEnv = process.env.NODE_ENV;
  const originalJwtSecret = process.env.JWT_SECRET;
  const originalRateLimitMax = config.rateLimit.max;

  beforeAll(() => {
    config.rateLimit.max = 100;
  });

  afterEach(() => {
    jest.clearAllMocks();
    if (originalAdminKey === undefined) delete process.env.ADMIN_API_KEY;
    else process.env.ADMIN_API_KEY = originalAdminKey;
  });

  afterAll(() => {
    config.rateLimit.max = originalRateLimitMax;
    process.env.NODE_ENV = originalNodeEnv;
    if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalJwtSecret;
  });

  describe("Debug endpoint removal", () => {
    it("GET /api/admin/debug does not exist even with a valid x-api-key (404) and rejects unauthenticated requests (401)", async () => {
      process.env.ADMIN_API_KEY = "test-admin-secret";

      const unauthRes = await request(app).get("/api/admin/debug");
      expect(unauthRes.statusCode).toBe(401);

      const authRes = await request(app)
        .get("/api/admin/debug")
        .set("x-api-key", "test-admin-secret");
      expect(authRes.statusCode).toBe(404);
    });
  });

  describe("Fail-closed admin & mutation API key enforcement", () => {
    it("rejects with 500 when ADMIN_API_KEY is unset", async () => {
      delete process.env.ADMIN_API_KEY;

      const adminRes = await request(app).get("/api/admin/users/stats");
      const doeRes = await request(app).post("/api/doe/trigger-scraper");
      const stationRes = await request(app).post("/api/stations").send({});
      const poiRes = await request(app).post("/api/pois").send({});

      expect(adminRes.statusCode).toBe(500);
      expect(doeRes.statusCode).toBe(500);
      expect(stationRes.statusCode).toBe(500);
      expect(poiRes.statusCode).toBe(500);
    });

    it("rejects missing or invalid x-api-key with 401", async () => {
      process.env.ADMIN_API_KEY = "test-admin-secret";

      const checks = [
        request(app).get("/api/admin/users/stats"),
        request(app).get("/api/admin/owners").set("x-api-key", "wrong-key"),
        request(app).post("/api/doe/trigger-scraper").set("x-api-key", "wrong-key"),
        request(app).post("/api/stations").send({}),
        request(app).put("/api/stations/1/fuel-prices/Diesel").set("x-api-key", "wrong-key").send({ price: 60 }),
        request(app).delete("/api/stations/1"),
        request(app).post("/api/pois").set("x-api-key", "wrong-key").send({}),
        request(app).delete("/api/pois/1"),
      ];

      const responses = await Promise.all(checks);
      responses.forEach((res) => {
        expect(res.statusCode).toBe(401);
      });
    });

    it("allows admin and scraper endpoints with valid x-api-key", async () => {
      process.env.ADMIN_API_KEY = "test-admin-secret";

      const adminRes = await request(app)
        .get("/api/admin/users/stats")
        .set("x-api-key", "test-admin-secret");
      const doeRes = await request(app)
        .post("/api/doe/trigger-scraper")
        .set("x-api-key", "test-admin-secret");

      expect(adminRes.statusCode).toBe(200);
      expect(adminRes.body).toHaveProperty("success", true);
      expect(doeRes.statusCode).toBe(200);
      expect(doeRes.body).toHaveProperty("success", true);
    });
  });

  describe("JWT secret startup guard", () => {
    it("throws when JWT_SECRET is missing outside test environment", () => {
      jest.isolateModules(() => {
        jest.doMock("../../config/environment", () => ({}));
        process.env.NODE_ENV = "production";
        delete process.env.JWT_SECRET;

        expect(() => require("../../middleware/jwtAuth")).toThrow(
          "JWT_SECRET environment variable is required"
        );
      });
    });
  });

  describe("CORS origin enforcement", () => {
    it("rejects unlisted origins with 403 and no Access-Control-Allow-Origin header", async () => {
      const res = await request(app)
        .get("/api/health")
        .set("Origin", "https://evil.example.com");

      expect(res.statusCode).toBe(403);
      expect(res.headers["access-control-allow-origin"]).toBeUndefined();
    });

    it("allows listed origins", async () => {
      const res = await request(app)
        .get("/api/health")
        .set("Origin", "http://localhost:3000");

      expect(res.statusCode).not.toBe(403);
      expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:3000");
    });
  });

  describe("Auth validation & validated body reads", () => {
    it("returns 400 Validation Error for empty register payload", async () => {
      const res = await request(app).post("/api/auth/register").send({});
      expect(res.statusCode).toBe(400);
      expect(res.body).toHaveProperty("error", "Validation Error");
    });

    it("returns 400 Validation Error for invalid email or short password", async () => {
      const res = await request(app).post("/api/auth/register").send({
        email: "not-an-email",
        password: "short",
      });
      expect(res.statusCode).toBe(400);
      expect(res.body).toHaveProperty("error", "Validation Error");
    });

    it("returns 400 Validation Error for empty login payload", async () => {
      const res = await request(app).post("/api/auth/login").send({});
      expect(res.statusCode).toBe(400);
      expect(res.body).toHaveProperty("error", "Validation Error");
    });

    it("registers valid user using req.validated.body and returns 201 with token", async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({
          rows: [
            {
              id: 42,
              email: "driver@example.com",
              display_name: "Driver One",
              role: "user",
              created_at: new Date(),
            },
          ],
        });

      const res = await request(app).post("/api/auth/register").send({
        email: "Driver@Example.com",
        password: "password123",
        displayName: "Driver One",
      });

      expect(res.statusCode).toBe(201);
      expect(res.body).toHaveProperty("success", true);
      expect(res.body).toHaveProperty("token");
      expect(res.body.user).toMatchObject({
        id: 42,
        email: "driver@example.com",
        displayName: "Driver One",
      });
    });
  });
});
