const express = require("express");
const rateLimit = require("express-rate-limit");
const { db } = require("../db");
const config = require("../config");
const {
  hashPassword,
  verifyPassword,
  resolveClientIp,
  parseUserAgent,
  createSession,
  setSessionCookie,
  clearSessionCookie,
  getSessionFromReq,
  isIpBlockedForUser,
  makeRequireAuth,
} = require("../security");
const {
  evaluateSuccessfulLogin,
  recordSecurityAlert,
  isIpTrusted,
  hasAnyTrustedIp,
} = require("../alerts");

const router = express.Router();

// Strict rate limit for repeated login attempts (per IP)
const loginLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 min
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${resolveClientIp(req)}:${String(req.body?.email || "").toLowerCase()}`,
  message: { error: "Too many login attempts. Please wait a few minutes and try again." },
});

async function handleLogin(req, res, expectedRole) {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const ip = resolveClientIp(req);
  const { browser, device } = parseUserAgent(req.headers["user-agent"]);

  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required." });
  }

  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);

  if (user && isIpBlockedForUser(ip, user.id)) {
    recordSecurityAlert({
      userId: user.id,
      targetEmail: user.email,
      ipAddress: ip,
      browser,
      device,
      action: "Login blocked from previously flagged IP",
      succeeded: false,
      isNewIp: true,
      details: "This IP was blocked after an owner clicked 'This wasn't me'.",
    });
    return res.status(403).json({
      error: "Access from your IP address has been blocked for this account.",
    });
  }

  if (!user || !(await verifyPassword(password, user.password_hash))) {
    if (user && user.role === "student") {
      const newIpFlag = hasAnyTrustedIp(user.id) && !isIpTrusted(user.id, ip);
      recordSecurityAlert({
        userId: user.id,
        targetEmail: user.email,
        ipAddress: ip,
        browser,
        device,
        action: newIpFlag
          ? "Failed student login attempt from a new IP address"
          : "Failed student login attempt (wrong password)",
        succeeded: false,
        isNewIp: newIpFlag,
        details: "Incorrect password submitted on the student login form.",
      });
    } else if (!user) {
      recordSecurityAlert({
        userId: null,
        targetEmail: email,
        ipAddress: ip,
        browser,
        device,
        action: `Failed login attempt (unknown account on ${expectedRole} portal)`,
        succeeded: false,
        isNewIp: true,
        details: "Login attempted with an unregistered email address.",
      });
    }
    return res.status(401).json({ error: "Invalid email or password." });
  }

  if (expectedRole && user.role !== expectedRole) {
    if (user.role === "student") {
      recordSecurityAlert({
        userId: user.id,
        targetEmail: user.email,
        ipAddress: ip,
        browser,
        device,
        action: `Wrong portal login blocked (${expectedRole} portal)`,
        succeeded: false,
        isNewIp: hasAnyTrustedIp(user.id) && !isIpTrusted(user.id, ip),
        details: `Student tried signing in via the '${expectedRole}' login page.`,
      });
    }
    return res.status(403).json({
      error: `This is the ${expectedRole} login portal. Please use the ${user.role} login page.`,
    });
  }

  // Track trusted IP for student logins (alerts go ONLY to faculty)
  const ipCheck =
    user.role === "student"
      ? evaluateSuccessfulLogin({
          userId: user.id,
          email: user.email,
          ipAddress: ip,
          browser,
          device,
        })
      : { isNewIp: false, firstTrusted: false, alert: null };

  const { rawToken, expiresAt } = createSession(user.id, ip, req.headers["user-agent"]);
  setSessionCookie(res, rawToken, expiresAt);

  return res.json({
    user: {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      roll_or_emp_id: user.roll_or_emp_id,
      class_name: user.class_name,
      must_change_password: Boolean(user.must_change_password),
    },
    security: {
      ipAddress: ip,
      firstTrusted: ipCheck.firstTrusted,
      newIpAlertCreated: ipCheck.isNewIp,
    },
  });
}

// Separate login routes for Student and Faculty portals
router.post("/login/student", loginLimiter, (req, res) => handleLogin(req, res, "student"));
router.post("/login/faculty", loginLimiter, (req, res) => handleLogin(req, res, "faculty"));

router.post("/logout", (req, res) => {
  const session = getSessionFromReq(req);
  if (session) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(session.session_id);
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get("/me", (req, res) => {
  const session = getSessionFromReq(req);
  if (!session) {
    return res.status(401).json({ error: "Not authenticated" });
  }
  const trustedIps = db
    .prepare("SELECT ip_address, label, created_at FROM trusted_ips WHERE user_id = ? ORDER BY created_at DESC")
    .all(session.user_id);

  res.json({
    user: {
      id: session.user_id,
      email: session.email,
      full_name: session.full_name,
      role: session.role,
      roll_or_emp_id: session.roll_or_emp_id,
      class_name: session.class_name,
      must_change_password: Boolean(session.must_change_password),
      current_ip: resolveClientIp(req),
      test_mode: config.testMode,
    },
    trustedIps,
  });
});

router.post("/change-password", makeRequireAuth(), async (req, res) => {
  const currentPassword = String(req.body?.currentPassword || "");
  const newPassword = String(req.body?.newPassword || "");

  if (newPassword.length < 8) {
    return res.status(400).json({ error: "New password must be at least 8 characters long." });
  }

  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(req.auth.user_id);
  if (!user) return res.status(404).json({ error: "User not found." });

  if (!user.must_change_password) {
    if (!(await verifyPassword(currentPassword, user.password_hash))) {
      return res.status(401).json({ error: "Current password is incorrect." });
    }
  } else if (currentPassword && !(await verifyPassword(currentPassword, user.password_hash))) {
    return res.status(401).json({ error: "Current password is incorrect." });
  }

  const newHash = await hashPassword(newPassword);
  db.prepare("UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?").run(
    newHash,
    user.id
  );

  // End all other sessions after password reset
  db.prepare("DELETE FROM sessions WHERE user_id = ? AND id != ?").run(
    user.id,
    req.auth.session_id
  );

  res.json({ ok: true, message: "Password updated successfully. Other sessions were signed out." });
});

router.get("/config", (_req, res) => {
  res.json({ testMode: config.testMode });
});

module.exports = router;
