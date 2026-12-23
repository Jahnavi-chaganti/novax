const path = require("node:path");
const fs = require("node:fs");
const express = require("express");
const { db } = require("../db");
const config = require("../config");
const {
  makeRequireAuth,
  createSafeUploader,
  sanitizeFilename,
} = require("../security");

const router = express.Router();
const requireStudent = makeRequireAuth(["student"]);
const uploadSubmission = createSafeUploader(config.submissionUploadsDir);

// Every student route requires authenticated student role
router.use(requireStudent);

// Enforce forced password change
router.use((req, res, next) => {
  if (req.auth.must_change_password) {
    return res.status(423).json({
      error: "Password change required before continuing.",
      mustChangePassword: true,
    });
  }
  next();
});

// Helper: fetch ONLY assignments assigned to this specific student
function getStudentAssignments(studentId) {
  const rows = db
    .prepare(
      `SELECT a.id, a.title, a.description, a.due_date, a.assign_scope, a.target_class, a.created_at,
              u.full_name AS faculty_name,
              s.id AS submission_id, s.notes AS submission_notes, s.original_name AS submission_file,
              s.submitted_at, s.marks, s.feedback, s.graded_at
       FROM assignment_targets t
       JOIN assignments a ON a.id = t.assignment_id
       JOIN users u ON u.id = a.created_by
       LEFT JOIN submissions s ON s.assignment_id = a.id AND s.student_id = ?
       WHERE t.student_id = ?
       ORDER BY a.due_date ASC`
    )
    .all(studentId, studentId);

  const getDocs = db.prepare(
    "SELECT id, title, original_name, size_bytes FROM documents WHERE assignment_id = ?"
  );

  const now = Date.now();
  return rows.map((row) => {
    const dueMs = new Date(row.due_date).getTime();
    let status = "pending";
    if (row.submission_id) status = "submitted";
    else if (dueMs < now) status = "overdue";

    return {
      ...row,
      status,
      is_overdue: !row.submission_id && dueMs < now,
      documents: getDocs.all(row.id),
    };
  });
}

// Student dashboard summary + categorized assignments
router.get("/dashboard", (req, res) => {
  const studentId = req.auth.user_id;
  const assignments = getStudentAssignments(studentId);
  const pending = assignments.filter((a) => a.status === "pending");
  const submitted = assignments.filter((a) => a.status === "submitted");
  const overdue = assignments.filter((a) => a.status === "overdue");

  const unreadNotifications = db
    .prepare("SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0 AND type != 'security'")
    .get(studentId).cnt;

  res.json({
    summary: {
      total: assignments.length,
      pending: pending.length,
      submitted: submitted.length,
      overdue: overdue.length,
      unreadNotifications,
    },
    pending,
    submitted,
    overdue,
    assignments,
  });
});

// Shared documents visible to this student:
// - Standalone documents (assignment_id IS NULL): visible if target_class IS NULL (all) or matches student's class
// - Assignment attachments (assignment_id IS NOT NULL): visible ONLY to students targeted by that assignment
router.get("/documents", (req, res) => {
  const studentId = req.auth.user_id;
  const className = req.auth.class_name;

  const docs = db
    .prepare(
      `SELECT DISTINCT d.id, d.title, d.original_name, d.mime_type, d.size_bytes, d.target_class, d.created_at,
              a.title AS assignment_title, u.full_name AS faculty_name
       FROM documents d
       JOIN users u ON u.id = d.uploaded_by
       LEFT JOIN assignments a ON a.id = d.assignment_id
       LEFT JOIN assignment_targets t ON t.assignment_id = d.assignment_id AND t.student_id = ?
       WHERE (d.assignment_id IS NULL AND (d.target_class IS NULL OR d.target_class = ?))
          OR (d.assignment_id IS NOT NULL AND t.student_id IS NOT NULL)
       ORDER BY d.created_at DESC`
    )
    .all(studentId, className);

  res.json({ documents: docs });
});

// Download document (strictly scoped to what this student is authorized to see)
router.get("/documents/:id/download", (req, res) => {
  const docId = Number(req.params.id);
  const studentId = req.auth.user_id;
  const className = req.auth.class_name;

  const doc = db
    .prepare(
      `SELECT DISTINCT d.*
       FROM documents d
       LEFT JOIN assignment_targets t ON t.assignment_id = d.assignment_id AND t.student_id = ?
       WHERE d.id = ?
         AND (
           (d.assignment_id IS NULL AND (d.target_class IS NULL OR d.target_class = ?))
           OR (d.assignment_id IS NOT NULL AND t.student_id IS NOT NULL)
         )`
    )
    .get(studentId, docId, className);

  if (!doc) return res.status(404).json({ error: "Document not found or not shared with you." });

  const filePath = path.join(config.facultyUploadsDir, path.basename(doc.stored_name));
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: "File missing on server." });
  }
  res.download(filePath, sanitizeFilename(doc.original_name));
});

// Upload and submit assignment strictly before the deadline
router.post("/assignments/:id/submit", (req, res) => {
  const assignmentId = Number(req.params.id);
  const studentId = req.auth.user_id;

  // Verify this assignment belongs to this student BEFORE accepting file upload
  const target = db
    .prepare(
      `SELECT a.id, a.title, a.due_date
       FROM assignment_targets t
       JOIN assignments a ON a.id = t.assignment_id
       WHERE t.assignment_id = ? AND t.student_id = ?`
    )
    .get(assignmentId, studentId);

  if (!target) {
    return res.status(403).json({ error: "This assignment is not assigned to you." });
  }

  if (new Date(target.due_date).getTime() < Date.now()) {
    return res.status(400).json({ error: "Submission rejected: the deadline for this assignment has passed." });
  }

  uploadSubmission.single("file")(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: "Please attach a file to submit." });

    const notes = String(req.body?.notes || "").trim();

    db.prepare(
      `INSERT INTO submissions (assignment_id, student_id, notes, original_name, stored_name, mime_type, size_bytes, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(assignment_id, student_id) DO UPDATE SET
         notes = excluded.notes,
         original_name = excluded.original_name,
         stored_name = excluded.stored_name,
         mime_type = excluded.mime_type,
         size_bytes = excluded.size_bytes,
         submitted_at = datetime('now')`
    ).run(
      assignmentId,
      studentId,
      notes,
      sanitizeFilename(req.file.originalname),
      req.file.filename,
      req.file.mimetype || "application/octet-stream",
      req.file.size
    );

    res.status(201).json({ ok: true, message: "Assignment submitted successfully!" });
  });
});

// Download student's own submission only
router.get("/submissions/:id/download", (req, res) => {
  const sub = db
    .prepare("SELECT * FROM submissions WHERE id = ? AND student_id = ?")
    .get(Number(req.params.id), req.auth.user_id);
  if (!sub) return res.status(404).json({ error: "Submission not found." });

  const filePath = path.join(config.submissionUploadsDir, path.basename(sub.stored_name));
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: "File missing on server." });
  res.download(filePath, sanitizeFilename(sub.original_name));
});

// Student notifications (new assignments and marks/feedback ONLY — NO security alerts)
router.get("/notifications", (req, res) => {
  const notifications = db
    .prepare("SELECT * FROM notifications WHERE user_id = ? AND type != 'security' ORDER BY created_at DESC LIMIT 50")
    .all(req.auth.user_id);
  res.json({ notifications });
});

router.post("/notifications/read-all", (req, res) => {
  db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ? AND type != 'security'").run(req.auth.user_id);
  res.json({ ok: true });
});

module.exports = router;
