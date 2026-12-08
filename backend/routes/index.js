/**
 * Route Aggregator
 * Central location for registering all API routes
 */

const express = require("express");
const router = express.Router();

// Import route modules
const stationRoutes = require("./stationRoutes");
const poiRoutes = require("./poiRoutes");
const healthRoutes = require("./healthRoutes");
const ownerRoutes = require("./ownerRoutes");
const adminRoutes = require("./adminRoutes");
const userRoutes = require("./userRoutes");
const routeRoutes = require("./routeRoutes");
const reviewRoutes = require("./reviewRoutes");
const authRoutes = require("./authRoutes");
const savedStationsRoutes = require("./savedStationsRoutes");
const regionalPricesRoutes = require("./regionalPrices");
const notificationRoutes = require("./notificationRoutes");
const doeRoutes = require("./doeRoutes");
const contactRoutes = require("./contactRoutes");
const cronRoutes = require("./cronRoutes");

// Register routes
router.use("/stations", stationRoutes);
router.use("/pois", poiRoutes);
router.use("/owner", ownerRoutes);
router.use("/admin", adminRoutes);
router.use("/user", userRoutes);
router.use("/route", routeRoutes);
router.use("/reviews", reviewRoutes);
router.use("/auth", authRoutes);
router.use("/saved-stations", savedStationsRoutes);
router.use("/regional-prices", regionalPricesRoutes);
router.use("/notifications", notificationRoutes);
router.use("/doe", doeRoutes);
router.use("/contact", contactRoutes);
router.use("/cron", cronRoutes);

// Health and stats routes
router.use("/", healthRoutes);

module.exports = router;
