const path = require("node:path");
const express = require("express");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const config = require("./src/config");
const { db } = require("./src/db");
const { seed } = require("./src/seed");

const authRoutes = require("./src/routes/auth");
const facultyRoutes = require("./src/routes/faculty");
const studentRoutes = require("./src/routes/student");
const alertRoutes = require("./src/routes/alerts");
const testPortalRoutes = require("./src/routes/test-portal");

const app = express();

// Security headers (allow inline scripts/styles only where needed for static pages? Keep strict script-src 'self'!)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:"],
        connectSrc: ["'self'"],
      },
    },
  })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Log API errors (4xx/5xx) clearly in server logs for debugging
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    if (res.statusCode >= 400 && req.originalUrl.startsWith("/api/")) {
      console.warn(
        `[${new Date().toISOString()}] HTTP ${res.statusCode} ${req.method} ${req.originalUrl} (${Date.now() - start}ms)`
      );
    }
  });
  next();
});

// Health check
app.get("/api/health", (_req, res) => {
  db.prepare("SELECT 1").get();
  res.json({
    ok: true,
    service: "Campus Assignment Portal",
    database: "SQLite (node:sqlite)",
    testMode: config.testMode,
  });
});

// Mount API routes
app.use("/api/auth", authRoutes);
app.use("/api/faculty", facultyRoutes);
app.use("/api/student", studentRoutes);
app.use("/api/alerts", alertRoutes);
app.use("/api/test", testPortalRoutes);

// Serve static HTML/CSS/JS frontend
app.use(express.static(path.join(__dirname, "public")));

// Fallback error handler
app.use((err, _req, res, _next) => {
  console.error("Server error:", err);
  res.status(500).json({ error: err.message || "Internal server error" });
});

async function start() {
  // Auto-seed sample faculty & student accounts on first boot
  await seed();

  app.listen(config.port, () => {
    console.log("=====================================================");
    console.log(` Campus Assignment Portal running on http://localhost:${config.port}`);
    console.log(` TEST_MODE: ${config.testMode ? "ENABLED (Security Test Portal active)" : "DISABLED"}`);
    console.log("=====================================================");
  });
}

start().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
