const express = require("express");
const { db } = require("../db");
const { hashPassword, makeRequireAuth } = require("../security");
const {
  subscribeEvents,
  facultyTrustAlertIp,
  facultyBlockAlertIp,
  facultyEndAlertSession,
  facultyResetStudentPassword,
} = require("../alerts");

const router = express.Router();

// Real-time SSE stream:
// - Faculty receives student security alerts & live status updates
// - Students receive ONLY assignment/grade notifications (NEVER security alerts)
router.get("/stream", makeRequireAuth(), (req, res) => {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");

  const send = (type, payload) => {
    res.write(`data: ${JSON.stringify({ type, payload, timestamp: new Date().toISOString() })}\n\n`);
  };

  send("connected", { userId: req.auth.user_id, role: req.auth.role });

  const unsubscribe = subscribeEvents((evt) => {
    if (req.auth.role === "faculty") {
      if (evt.audience === "faculty" || evt.userId === req.auth.user_id) {
        send(evt.eventType, evt.payload);
      }
    } else if (
      evt.audience === "user" &&
      evt.userId === req.auth.user_id &&
      evt.eventType === "notification" &&
      evt.payload?.type !== "security"
    ) {
      send(evt.eventType, evt.payload);
    }
  });

  const keepalive = setInterval(() => {
    res.write(`: ping\n\n`);
  }, 20000);

  req.on("close", () => {
    clearInterval(keepalive);
    unsubscribe();
  });
});

// ALL security alert listing & response endpoints are STRICTLY FACULTY ONLY
const requireFaculty = makeRequireAuth(["faculty"]);

router.get("/", requireFaculty, (_req, res) => {
  const alerts = db
    .prepare(
      `SELECT a.*,
              u.full_name AS student_name,
              u.class_name AS student_class,
              u.role AS target_role,
              u.roll_or_emp_id AS student_roll,
              CASE WHEN b.id IS NOT NULL THEN 1 ELSE 0 END AS is_ip_blocked,
              CASE WHEN t.id IS NOT NULL THEN 1 ELSE 0 END AS is_ip_trusted,
              (SELECT COUNT(*) FROM sessions s WHERE s.user_id = a.user_id AND s.ip_address = a.ip_address) AS active_sessions_from_ip,
              (SELECT COUNT(*) FROM sessions s WHERE s.user_id = a.user_id) AS total_active_sessions
       FROM security_alerts a
       LEFT JOIN users u ON u.id = a.user_id
       LEFT JOIN blocked_ips b ON b.user_id = a.user_id AND b.ip_address = a.ip_address
       LEFT JOIN trusted_ips t ON t.user_id = a.user_id AND t.ip_address = a.ip_address
       WHERE u.role = 'student' OR a.user_id IS NULL
       ORDER BY a.created_at DESC
       LIMIT 150`
    )
    .all();

  const trustedIps = db
    .prepare(
      `SELECT t.id, t.user_id, t.ip_address, t.label, t.created_at, u.full_name AS student_name, u.email AS student_email
       FROM trusted_ips t
       JOIN users u ON u.id = t.user_id
       WHERE u.role = 'student'
       ORDER BY t.created_at DESC`
    )
    .all();

  const blockedIps = db
    .prepare(
      `SELECT b.id, b.user_id, b.ip_address, b.reason, b.blocked_at, u.full_name AS student_name, u.email AS student_email
       FROM blocked_ips b
       LEFT JOIN users u ON u.id = b.user_id
       ORDER BY b.blocked_at DESC`
    )
    .all();

  const activeSessions = db
    .prepare(
      `SELECT s.id, s.user_id, s.ip_address, s.browser, s.device, s.created_at, s.last_seen_at,
              u.full_name AS student_name, u.email AS student_email, u.class_name
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE u.role = 'student'
       ORDER BY s.last_seen_at DESC`
    )
    .all();

  const openCount = db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM security_alerts a
       LEFT JOIN users u ON u.id = a.user_id
       WHERE (u.role = 'student' OR a.user_id IS NULL) AND a.status = 'open'`
    )
    .get().cnt;

  res.json({
    alerts,
    trustedIps,
    blockedIps,
    activeSessions,
    openCount,
  });
});

// 1. Mark IP as trusted for the student
router.post("/:id/trust-ip", requireFaculty, (req, res) => {
  const alertId = Number(req.params.id);
  const updated = facultyTrustAlertIp(alertId);
  if (!updated) {
    return res.status(404).json({ error: "Student alert not found or cannot trust IP without a target student." });
  }
  res.json({
    ok: true,
    message: `Marked ${updated.ip_address} as trusted for ${updated.student_name || updated.target_email}.`,
    alert: updated,
  });
});

// 2. Block IP address for the student (and terminate sessions from that IP)
router.post("/:id/block-ip", requireFaculty, (req, res) => {
  const alertId = Number(req.params.id);
  const result = facultyBlockAlertIp(alertId);
  if (!result) {
    return res.status(404).json({ error: "Student alert not found or cannot block IP without a target student." });
  }
  res.json({
    ok: true,
    message: `Blocked ${result.alert.ip_address} for ${result.alert.student_name || result.alert.target_email} and ended ${result.endedSessions} session(s) from that IP.`,
    ...result,
  });
});

// Unblock a student IP
router.delete("/blocked/:blockId", requireFaculty, (req, res) => {
  const id = Number(req.params.blockId);
  const info = db.prepare("DELETE FROM blocked_ips WHERE id = ?").run(id);
  if (!info.changes) return res.status(404).json({ error: "Blocked IP entry not found." });
  res.json({ ok: true, message: "IP address unblocked." });
});

// 3. End intruder's session(s)
router.post("/:id/end-session", requireFaculty, (req, res) => {
  const alertId = Number(req.params.id);
  const endAll = Boolean(req.body?.endAll);
  const result = facultyEndAlertSession(alertId, endAll);
  if (!result) {
    return res.status(404).json({ error: "Student alert not found." });
  }
  res.json({
    ok: true,
    message:
      result.endedSessions > 0
        ? `Ended ${result.endedSessions} active session(s) for ${result.alert.student_name || result.alert.target_email}.`
        : "No active sessions found for that IP.",
    ...result,
  });
});

// End a specific student session directly
router.delete("/sessions/:sessionId", requireFaculty, (req, res) => {
  const sessionId = Number(req.params.sessionId);
  const row = db
    .prepare(
      `SELECT s.id FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND u.role = 'student'`
    )
    .get(sessionId);
  if (!row) return res.status(404).json({ error: "Student session not found." });
  db.prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
  res.json({ ok: true, message: "Student session ended." });
});

// 4. Reset the student's password & sign out all their sessions
router.post("/:id/reset-password", requireFaculty, async (req, res) => {
  const alertId = Number(req.params.id);
  const newPassword = String(req.body?.newPassword || "").trim();
  if (newPassword.length < 8) {
    return res.status(400).json({ error: "New temporary password must be at least 8 characters long." });
  }

  const hash = await hashPassword(newPassword);
  const result = facultyResetStudentPassword(alertId, hash);
  if (!result) {
    return res.status(404).json({ error: "Student alert not found." });
  }

  res.json({
    ok: true,
    message: `Password reset for ${result.alert.student_name || result.alert.target_email}, ${result.endedSessions} session(s) ended. Student must change it on next login.`,
    ...result,
  });
});

// Mark alert reviewed/dismissed (useful for unauthenticated probes without a student target)
router.post("/:id/dismiss", requireFaculty, (req, res) => {
  const alertId = Number(req.params.id);
  const info = db
    .prepare("UPDATE security_alerts SET status = 'secured', is_read = 1 WHERE id = ?")
    .run(alertId);
  if (!info.changes) return res.status(404).json({ error: "Alert not found." });
  res.json({ ok: true, message: "Alert marked as handled." });
});

module.exports = router;
