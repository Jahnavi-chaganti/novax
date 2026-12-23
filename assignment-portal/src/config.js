const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "..", ".env") });

module.exports = {
  port: Number(process.env.PORT || 4000),
  testMode: String(process.env.TEST_MODE || "false").toLowerCase() === "true",
  sessionSecret: process.env.SESSION_SECRET || "local-fallback-secret-change-in-production",
  sessionCookieName: "campus_sid",
  sessionTtlHours: Number(process.env.SESSION_TTL_HOURS || 24),
  cookieSecure: String(process.env.COOKIE_SECURE || "false").toLowerCase() === "true",
  dbPath: path.resolve(__dirname, "..", process.env.DB_PATH || "./data/campus.db"),
  uploadsDir: path.resolve(__dirname, "..", "uploads"),
  facultyUploadsDir: path.resolve(__dirname, "..", "uploads", "faculty"),
  submissionUploadsDir: path.resolve(__dirname, "..", "uploads", "submissions"),
  maxUploadBytes: 10 * 1024 * 1024, // 10 MB
  // Safe document, image, archive, and source-code formats (never .exe/.bat/.sh/.js/.html/.svg/.php)
  allowedExtensions: new Set([
    ".pdf",
    ".doc",
    ".docx",
    ".odt",
    ".rtf",
    ".txt",
    ".md",
    ".ppt",
    ".pptx",
    ".xls",
    ".xlsx",
    ".csv",
    ".json",
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".zip",
    ".py",
    ".c",
    ".cpp",
    ".java",
  ]),
};
