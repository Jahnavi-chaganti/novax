const crypto = require("node:crypto");
const path = require("node:path");
const bcrypt = require("bcryptjs");
const multer = require("multer");
const { db } = require("./db");
const config = require("./config");

const BCRYPT_ROUNDS = 10;

async function hashPassword(plain) {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

async function verifyPassword(plain, hash) {
  if (!plain || !hash) return false;
  return bcrypt.compare(plain, hash);
}

function generateToken() {
  return crypto.randomBytes(32).toString("hex");
}

function hashToken(rawToken) {
  return crypto
    .createHmac("sha256", config.sessionSecret)
    .update(String(rawToken))
    .digest("hex");
}

function isValidIp(ip) {
  if (typeof ip !== "string") return false;
  const trimmed = ip.trim();
  const ipv4 = /^(25[0-5]|2[0-4]\d|[01]?\d\d?)(\.(25[0-5]|2[0-4]\d|[01]?\d\d?)){3}$/;
  const ipv6 = /^([0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}$/;
  return ipv4.test(trimmed) || ipv6.test(trimmed) || trimmed === "::1";
}

function normalizeIp(ip) {
  if (!ip) return "127.0.0.1";
  let value = String(ip).trim();
  if (value.startsWith("::ffff:")) value = value.slice(7);
  if (value === "::1") return "127.0.0.1";
  return value;
}

/**
 * Resolves client IP.
 * Simulated IP header/override is accepted ONLY when TEST_MODE=true.
 */
function resolveClientIp(req, overrideIp) {
  if (config.testMode) {
    if (overrideIp && isValidIp(overrideIp)) {
      return normalizeIp(overrideIp);
    }
    const headerSim = req.headers["x-simulated-ip"];
    if (typeof headerSim === "string" && isValidIp(headerSim)) {
      return normalizeIp(headerSim);
    }
  }
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.length > 0) {
    const first = forwarded.split(",")[0].trim();
    if (isValidIp(first)) return normalizeIp(first);
  }
  return normalizeIp(req.socket?.remoteAddress || req.ip || "127.0.0.1");
}

function parseUserAgent(uaRaw) {
  const ua = String(uaRaw || "Unknown");
  const lower = ua.toLowerCase();

  let browser = "Unknown Browser";
  if (lower.includes("securitytest")) browser = "Security Test Console";
  else if (lower.includes("edg/")) browser = "Microsoft Edge";
  else if (lower.includes("chrome/")) browser = "Google Chrome";
  else if (lower.includes("firefox/")) browser = "Mozilla Firefox";
  else if (lower.includes("safari/")) browser = "Safari";
  else if (lower.includes("curl/")) browser = "cURL / CLI";

  let device = "Unknown Device";
  if (lower.includes("android")) device = "Android Mobile";
  else if (lower.includes("iphone")) device = "iPhone (iOS)";
  else if (lower.includes("ipad")) device = "iPad (iPadOS)";
  else if (lower.includes("windows")) device = "Windows PC";
  else if (lower.includes("mac os")) device = "Mac (macOS)";
  else if (lower.includes("linux")) device = "Linux Workstation";

  return { browser, device };
}

function createSession(userId, ipAddress, userAgent) {
  const rawToken = generateToken();
  const tokenHash = hashToken(rawToken);
  const { browser, device } = parseUserAgent(userAgent);
  const expiresAt = new Date(Date.now() + config.sessionTtlHours * 3600 * 1000).toISOString();

  const stmt = db.prepare(`
    INSERT INTO sessions (user_id, token_hash, ip_address, browser, device, expires_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(userId, tokenHash, ipAddress, browser, device, expiresAt);

  return { rawToken, sessionId: Number(info.lastInsertRowid), expiresAt };
}

function setSessionCookie(res, rawToken, expiresAt) {
  res.cookie(config.sessionCookieName, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.cookieSecure,
    expires: new Date(expiresAt),
    path: "/",
  });
}

function clearSessionCookie(res) {
  res.clearCookie(config.sessionCookieName, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.cookieSecure,
    path: "/",
  });
}

function getSessionFromReq(req) {
  const rawToken = req.cookies?.[config.sessionCookieName];
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT s.id AS session_id, s.user_id, s.ip_address AS session_ip, s.browser, s.device,
              s.expires_at, u.email, u.full_name, u.role, u.roll_or_emp_id, u.class_name,
              u.is_test_account, u.must_change_password
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash);

  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(row.session_id);
    return null;
  }

  db.prepare("UPDATE sessions SET last_seen_at = datetime('now') WHERE id = ?").run(row.session_id);
  return row;
}

function isIpBlockedForUser(ipAddress, userId) {
  if (userId) {
    const row = db
      .prepare(
        "SELECT id, reason FROM blocked_ips WHERE ip_address = ? AND (user_id = ? OR user_id IS NULL)"
      )
      .get(ipAddress, userId);
    return row || null;
  }
  const row = db
    .prepare("SELECT id, reason FROM blocked_ips WHERE ip_address = ? AND user_id IS NULL")
    .get(ipAddress);
  return row || null;
}

function makeRequireAuth(allowedRoles = null) {
  const { recordSecurityAlert } = require("./alerts");
  return (req, res, next) => {
    const session = getSessionFromReq(req);
    const ip = resolveClientIp(req);
    const { browser, device } = parseUserAgent(req.headers["user-agent"]);

    if (!session) {
      // Only log unauthenticated protected-page probes (never noisy /api/auth/me checks)
      if (req.originalUrl.startsWith("/api/student/")) {
        recordSecurityAlert({
          userId: null,
          targetEmail: req.headers["x-target-email"] || "student-portal-probe",
          ipAddress: ip,
          browser,
          device,
          action: `Blocked access to student page without login (${req.originalUrl})`,
          succeeded: false,
          isNewIp: true,
          details: "Attempted to open a protected student resource without logging in.",
        });
      }
      return res.status(401).json({ error: "Authentication required. Please log in." });
    }

    if (isIpBlockedForUser(ip, session.user_id)) {
      if (session.role === "student") {
        recordSecurityAlert({
          userId: session.user_id,
          targetEmail: session.email,
          ipAddress: ip,
          browser,
          device,
          action: `Blocked IP attempted student access (${req.originalUrl})`,
          succeeded: false,
          isNewIp: true,
          details: "IP address was blocked by faculty.",
        });
      }
      return res.status(403).json({ error: "Access from your IP address has been blocked. Contact faculty." });
    }

    if (allowedRoles && !allowedRoles.includes(session.role)) {
      if (session.role === "student") {
        recordSecurityAlert({
          userId: session.user_id,
          targetEmail: session.email,
          ipAddress: ip,
          browser,
          device,
          action: `Unauthorized faculty access blocked (${req.originalUrl})`,
          succeeded: false,
          isNewIp: false,
          details: `Student account attempted to access a faculty-only resource.`,
        });
      }
      return res.status(403).json({ error: "Forbidden: you do not have permission for this portal." });
    }

    req.auth = session;
    next();
  };
}

function createSafeUploader(destDir) {
  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, destDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || "").toLowerCase();
      const safeExt = config.allowedExtensions.has(ext) ? ext : "";
      const unique = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${safeExt}`;
      cb(null, unique);
    },
  });

  return multer({
    storage,
    limits: { fileSize: config.maxUploadBytes },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname || "").toLowerCase();
      if (!config.allowedExtensions.has(ext)) {
        return cb(
          new Error(
            `File type '${ext || "unknown"}' is not allowed. Allowed: PDF, Office docs, TXT, CSV, images, ZIP.`
          )
        );
      }
      cb(null, true);
    },
  });
}

function sanitizeFilename(name) {
  return path.basename(String(name || "file")).replace(/[^a-zA-Z0-9._-]/g, "_");
}

module.exports = {
  hashPassword,
  verifyPassword,
  isValidIp,
  normalizeIp,
  resolveClientIp,
  parseUserAgent,
  createSession,
  setSessionCookie,
  clearSessionCookie,
  getSessionFromReq,
  isIpBlockedForUser,
  makeRequireAuth,
  createSafeUploader,
  sanitizeFilename,
};
