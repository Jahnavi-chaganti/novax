const { EventEmitter } = require("node:events");
const { db } = require("./db");

const alertBus = new EventEmitter();
alertBus.setMaxListeners(100);

function emitToUser(userId, eventType, payload) {
  alertBus.emit("event", {
    audience: "user",
    userId,
    eventType,
    payload,
    timestamp: new Date().toISOString(),
  });
}

function emitToAllFaculty(eventType, payload) {
  alertBus.emit("event", {
    audience: "faculty",
    userId: null,
    eventType,
    payload,
    timestamp: new Date().toISOString(),
  });
}

function subscribeEvents(listener) {
  alertBus.on("event", listener);
  return () => alertBus.off("event", listener);
}

function hasAnyTrustedIp(userId) {
  const row = db
    .prepare("SELECT COUNT(*) AS cnt FROM trusted_ips WHERE user_id = ?")
    .get(userId);
  return row.cnt > 0;
}

function isIpTrusted(userId, ipAddress) {
  const row = db
    .prepare("SELECT id FROM trusted_ips WHERE user_id = ? AND ip_address = ?")
    .get(userId, ipAddress);
  return Boolean(row);
}

function trustIp(userId, ipAddress, label = "Trusted by faculty") {
  db.prepare(
    "INSERT OR IGNORE INTO trusted_ips (user_id, ip_address, label) VALUES (?, ?, ?)"
  ).run(userId, ipAddress, label);
}

function createNotification(userId, type, title, message, linkTab = null) {
  // Never create security notifications for students
  const targetUser = db.prepare("SELECT role FROM users WHERE id = ?").get(userId);
  if (type === "security" && targetUser?.role === "student") {
    return null;
  }

  const info = db
    .prepare(
      `INSERT INTO notifications (user_id, type, title, message, link_tab)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(userId, type, title, message, linkTab);

  const notif = {
    id: Number(info.lastInsertRowid),
    user_id: userId,
    type,
    title,
    message,
    link_tab: linkTab,
    is_read: 0,
    created_at: new Date().toISOString(),
  };
  emitToUser(userId, "notification", notif);
  return notif;
}

function getEnrichedAlertById(alertId) {
  return db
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
       WHERE a.id = ?`
    )
    .get(alertId);
}

/**
 * Records a security alert and pushes it EXCLUSIVELY to the Faculty Portal.
 * Students are NEVER notified or shown security alerts.
 */
function recordSecurityAlert({
  userId = null,
  targetEmail = null,
  ipAddress,
  browser = "Unknown Browser",
  device = "Unknown Device",
  action,
  succeeded = false,
  isNewIp = false,
  details = "",
}) {
  const info = db
    .prepare(
      `INSERT INTO security_alerts
         (user_id, target_email, ip_address, browser, device, action, succeeded, is_new_ip, details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      userId,
      targetEmail,
      ipAddress,
      browser,
      device,
      action,
      succeeded ? 1 : 0,
      isNewIp ? 1 : 0,
      details
    );

  const alert = getEnrichedAlertById(Number(info.lastInsertRowid));

  // Notify ALL faculty accounts only (never students)
  const facultyUsers = db.prepare("SELECT id FROM users WHERE role = 'faculty'").all();
  const who = alert?.student_name || targetEmail || "Unauthenticated visitor";
  for (const fac of facultyUsers) {
    createNotification(
      fac.id,
      "security",
      `Security Alert: ${who}`,
      `${action} from IP ${ipAddress} (${browser} on ${device}). Outcome: ${succeeded ? "Succeeded" : "Failed / Blocked"}.`,
      "alerts"
    );
  }

  emitToAllFaculty("security_alert", alert);
  return alert;
}

/**
 * First successful login automatically trusts the user's IP.
 * Any subsequent successful login from an unknown IP creates an alert for FACULTY ONLY.
 */
function evaluateSuccessfulLogin({ userId, email, ipAddress, browser, device }) {
  if (!hasAnyTrustedIp(userId)) {
    trustIp(userId, ipAddress, "First successful login (auto-trusted)");
    return { isNewIp: false, firstTrusted: true, alert: null };
  }
  if (isIpTrusted(userId, ipAddress)) {
    return { isNewIp: false, firstTrusted: false, alert: null };
  }
  const alert = recordSecurityAlert({
    userId,
    targetEmail: email,
    ipAddress,
    browser,
    device,
    action: "Successful login from a new IP address",
    succeeded: true,
    isNewIp: true,
    details: "Unrecognized IP signed in. Faculty can trust this IP, block it, end the session, or reset the student's password.",
  });
  return { isNewIp: true, firstTrusted: false, alert };
}

/**
 * Faculty Action 1: Mark the alert's IP address as trusted for the student.
 */
function facultyTrustAlertIp(alertId) {
  const alert = db.prepare("SELECT * FROM security_alerts WHERE id = ?").get(alertId);
  if (!alert || !alert.user_id) return null;

  trustIp(alert.user_id, alert.ip_address, "Marked trusted by faculty");
  db.prepare("DELETE FROM blocked_ips WHERE user_id = ? AND ip_address = ?").run(
    alert.user_id,
    alert.ip_address
  );
  db.prepare(
    "UPDATE security_alerts SET status = 'trusted', is_read = 1 WHERE id = ?"
  ).run(alertId);

  const enriched = getEnrichedAlertById(alertId);
  emitToAllFaculty("security_alert_updated", enriched);
  return enriched;
}

/**
 * Faculty Action 2: Block the alert's IP address for the student (and terminate sessions from it).
 */
function facultyBlockAlertIp(alertId) {
  const alert = db.prepare("SELECT * FROM security_alerts WHERE id = ?").get(alertId);
  if (!alert || !alert.user_id) return null;

  db.prepare("DELETE FROM trusted_ips WHERE user_id = ? AND ip_address = ?").run(
    alert.user_id,
    alert.ip_address
  );
  db.prepare(
    `INSERT INTO blocked_ips (user_id, ip_address, reason)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id, ip_address) DO UPDATE SET reason = excluded.reason, blocked_at = datetime('now')`
  ).run(alert.user_id, alert.ip_address, "Blocked by faculty from Security Alerts");

  const ended = db
    .prepare("DELETE FROM sessions WHERE user_id = ? AND ip_address = ?")
    .run(alert.user_id, alert.ip_address);

  db.prepare(
    "UPDATE security_alerts SET status = 'secured', is_read = 1 WHERE id = ?"
  ).run(alertId);

  const enriched = getEnrichedAlertById(alertId);
  emitToAllFaculty("security_alert_updated", enriched);
  return { alert: enriched, endedSessions: Number(ended.changes) };
}

/**
 * Faculty Action 3: End the intruder's active session(s) for that student.
 * Ends sessions matching the alert's IP first; if none match and endAll=true, ends all sessions for the student.
 */
function facultyEndAlertSession(alertId, endAll = false) {
  const alert = db.prepare("SELECT * FROM security_alerts WHERE id = ?").get(alertId);
  if (!alert || !alert.user_id) return null;

  let ended = db
    .prepare("DELETE FROM sessions WHERE user_id = ? AND ip_address = ?")
    .run(alert.user_id, alert.ip_address);

  if (Number(ended.changes) === 0 && endAll) {
    ended = db.prepare("DELETE FROM sessions WHERE user_id = ?").run(alert.user_id);
  }

  db.prepare("UPDATE security_alerts SET is_read = 1 WHERE id = ?").run(alertId);
  const enriched = getEnrichedAlertById(alertId);
  emitToAllFaculty("security_alert_updated", enriched);
  return { alert: enriched, endedSessions: Number(ended.changes) };
}

/**
 * Faculty Action 4: Reset the student's password, end ALL their sessions, and force change on next login.
 */
function facultyResetStudentPassword(alertId, newPasswordHash) {
  const alert = db.prepare("SELECT * FROM security_alerts WHERE id = ?").get(alertId);
  if (!alert || !alert.user_id) return null;

  db.prepare("UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?").run(
    newPasswordHash,
    alert.user_id
  );
  const ended = db.prepare("DELETE FROM sessions WHERE user_id = ?").run(alert.user_id);
  db.prepare(
    "UPDATE security_alerts SET status = 'secured', is_read = 1 WHERE id = ?"
  ).run(alertId);

  const enriched = getEnrichedAlertById(alertId);
  emitToAllFaculty("security_alert_updated", enriched);
  return { alert: enriched, endedSessions: Number(ended.changes) };
}

module.exports = {
  alertBus,
  subscribeEvents,
  hasAnyTrustedIp,
  isIpTrusted,
  trustIp,
  createNotification,
  getEnrichedAlertById,
  recordSecurityAlert,
  evaluateSuccessfulLogin,
  facultyTrustAlertIp,
  facultyBlockAlertIp,
  facultyEndAlertSession,
  facultyResetStudentPassword,
};
