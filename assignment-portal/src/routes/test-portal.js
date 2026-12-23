const express = require("express");
const { db } = require("../db");
const config = require("../config");
const {
  verifyPassword,
  isValidIp,
  normalizeIp,
  parseUserAgent,
  isIpBlockedForUser,
} = require("../security");
const {
  recordSecurityAlert,
  evaluateSuccessfulLogin,
  hasAnyTrustedIp,
  isIpTrusted,
} = require("../alerts");

const router = express.Router();

// Hard guard: Security Test Portal works ONLY when TEST_MODE=true
router.use((_req, res, next) => {
  if (!config.testMode) {
    return res.status(403).json({
      error: "Security Test Portal is disabled because TEST_MODE is not enabled.",
    });
  }
  next();
});

// Return ONLY designated STUDENT test accounts (NEVER faculty accounts)
router.get("/accounts", (_req, res) => {
  const accounts = db
    .prepare(
      `SELECT id, email, full_name, role, class_name
       FROM users
       WHERE is_test_account = 1 AND role = 'student'
       ORDER BY full_name ASC`
    )
    .all();

  res.json({ testMode: true, accounts });
});

// Simulated intruder action runner — STUDENT ACCOUNTS ONLY
router.post("/simulate", async (req, res) => {
  const scenario = String(req.body?.scenario || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const simulatedIpRaw = String(req.body?.simulatedIp || "").trim() || "203.0.113.45";

  if (!isValidIp(simulatedIpRaw)) {
    return res.status(400).json({
      error: `Invalid IP address '${simulatedIpRaw}'. Enter a valid IPv4 (e.g. 203.0.113.45) or IPv6 address.`,
    });
  }
  const ip = normalizeIp(simulatedIpRaw);
  const { browser, device } = parseUserAgent(
    req.body?.userAgent || "SecurityTest/1.0 Chrome/131.0 (Windows NT 10.0)"
  );

  // Scenario 3: Opening a protected STUDENT page without logging in
  if (scenario === "protected_unauthenticated") {
    const targetUser = email
      ? db
          .prepare(
            "SELECT id, email, full_name FROM users WHERE email = ? AND is_test_account = 1 AND role = 'student'"
          )
          .get(email)
      : null;

    if (email && !targetUser) {
      return res.status(403).json({
        error: "Security Test Portal targets student test accounts only.",
      });
    }

    const targetPage = "/student.html (/api/student/dashboard)";
    const alert = recordSecurityAlert({
      userId: targetUser ? targetUser.id : null,
      targetEmail: targetUser ? targetUser.email : "student-portal-probe",
      ipAddress: ip,
      browser,
      device,
      action: `Blocked access to student page without login (${targetPage})`,
      succeeded: false,
      isNewIp: true,
      details: "Simulated unauthenticated visitor attempted to open a protected student page.",
    });

    return res.json({
      scenario,
      simulatedIp: ip,
      targetAccount: targetUser ? `${targetUser.full_name} (${targetUser.email})` : "Student Page Probe",
      outcome: "BLOCKED (401 Unauthorized)",
      succeeded: false,
      alertCreated: true,
      alertId: alert.id,
      message: "Access blocked (401). Alert sent straight to the Faculty Portal (hidden from Student Portal).",
    });
  }

  // Account scenarios MUST only target designated STUDENT test accounts
  const user = db
    .prepare(
      "SELECT * FROM users WHERE email = ? AND is_test_account = 1 AND role = 'student'"
    )
    .get(email);

  if (!user) {
    return res.status(403).json({
      error: "Security Test Portal allows designated student test accounts only (faculty accounts cannot be tested).",
    });
  }

  if (isIpBlockedForUser(ip, user.id)) {
    const alert = recordSecurityAlert({
      userId: user.id,
      targetEmail: user.email,
      ipAddress: ip,
      browser,
      device,
      action: "Blocked student login attempt from previously blocked IP",
      succeeded: false,
      isNewIp: true,
      details: "This IP was previously blocked by faculty.",
    });
    return res.json({
      scenario,
      simulatedIp: ip,
      targetAccount: `${user.full_name} (${user.email})`,
      outcome: "BLOCKED (403 IP Blocked)",
      succeeded: false,
      alertCreated: true,
      alertId: alert.id,
      message: `IP ${ip} is blocked for ${user.full_name}. Alert sent to the Faculty Portal.`,
    });
  }

  // Scenario 1: Wrong password
  if (scenario === "wrong_password") {
    const newIpFlag = hasAnyTrustedIp(user.id) && !isIpTrusted(user.id, ip);
    const alert = recordSecurityAlert({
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
      details: "Simulated intruder tried a wrong password on this student account.",
    });

    return res.json({
      scenario,
      simulatedIp: ip,
      targetAccount: `${user.full_name} (${user.email})`,
      outcome: "REJECTED (401 Invalid Password)",
      succeeded: false,
      alertCreated: true,
      alertId: alert.id,
      message: `Wrong password attempt logged for ${user.full_name} from ${ip}. Check the Faculty Portal Security Alerts!`,
    });
  }

  // Scenario 2: Correct password from a new IP
  if (scenario === "correct_password_new_ip") {
    const demoPass = "Student@123";
    const ok = await verifyPassword(demoPass, user.password_hash);
    if (!ok) {
      return res.json({
        scenario,
        simulatedIp: ip,
        targetAccount: `${user.full_name} (${user.email})`,
        outcome: "FAILED (Student password was reset)",
        succeeded: false,
        alertCreated: false,
        message: "The demo password no longer matches because faculty reset this student's password.",
      });
    }

    const result = evaluateSuccessfulLogin({
      userId: user.id,
      email: user.email,
      ipAddress: ip,
      browser,
      device,
    });

    let alertObj = result.alert;
    if (result.firstTrusted) {
      alertObj = recordSecurityAlert({
        userId: user.id,
        targetEmail: user.email,
        ipAddress: ip,
        browser,
        device,
        action: "Student's first login recorded (IP auto-trusted — try a different IP next)",
        succeeded: true,
        isNewIp: false,
        details: "No prior trusted IP existed for this student, so this IP became trusted. Run again with a different simulated IP to trigger a new-IP alert.",
      });
    }

    return res.json({
      scenario,
      simulatedIp: ip,
      targetAccount: `${user.full_name} (${user.email})`,
      outcome: result.isNewIp
        ? "ALLOWED + ALERT SENT TO FACULTY"
        : result.firstTrusted
          ? "ALLOWED (FIRST TRUSTED IP)"
          : "ALLOWED (IP ALREADY TRUSTED)",
      succeeded: true,
      alertCreated: Boolean(alertObj),
      alertId: alertObj ? alertObj.id : null,
      message: result.isNewIp
        ? `Alert sent straight to the Faculty Portal for ${user.full_name}! Nothing is shown in the Student Portal.`
        : result.firstTrusted
          ? `${ip} is now ${user.full_name}'s first trusted IP. Try a different simulated IP to trigger a new-IP alert.`
          : `${ip} is already trusted for ${user.full_name}. Try another simulated IP address.`,
    });
  }

  return res.status(400).json({ error: `Unknown simulation scenario '${scenario}'.` });
});

module.exports = router;
