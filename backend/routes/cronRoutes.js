/**
 * Scheduled Cron Routes (Vercel Serverless & External Schedulers)
 * Replaces in-process node-cron when deployed on serverless platforms.
 */

const crypto = require("crypto");
const express = require("express");
const router = express.Router();
const config = require("../config/environment");
const { fetchAndAggregateFuelPrices } = require("../services/priceAggregator.service");
const { runDoeScraper } = require("../services/doeScraperService");

function timingSafeMatch(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided));
  const b = Buffer.from(String(expected));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Fail-closed authentication for cron triggers.
 * Accepts Vercel's `Authorization: Bearer <CRON_SECRET>` or admin `x-api-key`.
 */
function verifyCronAuth(req, res, next) {
  const cronSecret = process.env.CRON_SECRET || "";
  const adminKey = process.env.ADMIN_API_KEY || config.adminApiKey || "";

  if (!cronSecret && !adminKey) {
    return res.status(503).json({
      error: "Service Unavailable",
      message: "Cron authentication is not configured",
    });
  }

  const authHeader = req.header("authorization") || "";
  const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const apiKey = req.header("x-api-key") || "";

  if (
    (cronSecret && timingSafeMatch(bearerToken, cronSecret)) ||
    (adminKey && timingSafeMatch(apiKey, adminKey))
  ) {
    return next();
  }

  return res.status(401).json({
    error: "Unauthorized",
    message: "Valid cron secret or admin API key required",
  });
}

router.use(verifyCronAuth);

async function handleWeeklyPrices(req, res) {
  try {
    const result = await fetchAndAggregateFuelPrices();
    res.json({
      success: true,
      job: "weekly-prices",
      updated: Array.isArray(result) ? result.length : 0,
    });
  } catch (error) {
    console.error("[Cron Endpoint] Error running price aggregation:", error);
    res.status(500).json({ success: false, error: "Price aggregation failed" });
  }
}

async function handleDoeScraper(req, res) {
  try {
    await runDoeScraper();
    res.json({
      success: true,
      job: "doe-scraper",
    });
  } catch (error) {
    console.error("[Cron Endpoint] Error running DOE scraper:", error);
    res.status(500).json({ success: false, error: "DOE scraper failed" });
  }
}

// Vercel Cron invokes GET; POST is supported for manual/external schedulers
router.get("/weekly-prices", handleWeeklyPrices);
router.post("/weekly-prices", handleWeeklyPrices);
router.get("/doe-scraper", handleDoeScraper);
router.post("/doe-scraper", handleDoeScraper);

module.exports = router;
