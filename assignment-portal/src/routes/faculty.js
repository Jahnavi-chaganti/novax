const path = require("node:path");
const fs = require("node:fs");
const express = require("express");
const { db } = require("../db");
const config = require("../config");
const {
  hashPassword,
  makeRequireAuth,
  createSafeUploader,
  sanitizeFilename,
} = require("../security");
const { createNotification } = require("../alerts");

const router = express.Router();
const requireFaculty = makeRequireAuth(["faculty"]);
const uploadDoc = createSafeUploader(config.facultyUploadsDir);

// Guard all faculty endpoints to faculty role only
router.use(requireFaculty);

// Middleware: enforce forced password change
router.use((req, res, next) => {
  if (req.auth.must_change_password) {
    return res.status(423).json({
      error: "Password change required before continuing.",
      mustChangePassword: true,
    });
  }
  next();
});

// Dashboard overview stats
router.get("/overview", (req, res) => {
  const studentsCount = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'student'").get().cnt;
  const assignmentsCount = db.prepare("SELECT COUNT(*) AS cnt FROM assignments").get().cnt;
  const submissionsCount = db.prepare("SELECT COUNT(*) AS cnt FROM submissions").get().cnt;
  const pendingGradeCount = db.prepare("SELECT COUNT(*) AS cnt FROM submissions WHERE marks IS NULL").get().cnt;
  const docsCount = db.prepare("SELECT COUNT(*) AS cnt FROM documents").get().cnt;
  const openAlertsCount = db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM security_alerts a
       LEFT JOIN users u ON u.id = a.user_id
       WHERE (u.role = 'student' OR a.user_id IS NULL) AND a.status = 'open'`
    )
    .get().cnt;

  const classes = db
    .prepare("SELECT DISTINCT class_name FROM users WHERE role = 'student' AND class_name IS NOT NULL ORDER BY class_name")
    .all()
    .map((r) => r.class_name);

  res.json({
    stats: {
      studentsCount,
      assignmentsCount,
      submissionsCount,
      pendingGradeCount,
      docsCount,
      openAlertsCount,
    },
    classes,
  });
});

// List students
router.get("/students", (_req, res) => {
  const students = db
    .prepare(
      `SELECT id, email, full_name, roll_or_emp_id, class_name, is_test_account, must_change_password, created_at
       FROM users
       WHERE role = 'student'
       ORDER BY class_name, full_name`
    )
    .all();
  res.json({ students });
});

// Add student
router.post("/students", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const fullName = String(req.body?.full_name || "").trim();
  const rollId = String(req.body?.roll_or_emp_id || "").trim();
  const className = String(req.body?.class_name || "CS-301").trim();
  const password = String(req.body?.password || "");

  if (!email || !fullName || !password) {
    return res.status(400).json({ error: "Name, email, and initial password are required." });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: "Initial password must be at least 8 characters." });
  }

  try {
    const hash = await hashPassword(password);
    const info = db
      .prepare(
        `INSERT INTO users (email, password_hash, full_name, role, roll_or_emp_id, class_name, is_test_account)
         VALUES (?, ?, ?, 'student', ?, ?, 0)`
      )
      .run(email, hash, fullName, rollId || null, className);

    const student = db
      .prepare("SELECT id, email, full_name, roll_or_emp_id, class_name, created_at FROM users WHERE id = ?")
      .get(Number(info.lastInsertRowid));
    res.status(201).json({ student });
  } catch (err) {
    if (String(err.message).includes("UNIQUE")) {
      return res.status(409).json({ error: "A student with that email or roll ID already exists." });
    }
    res.status(500).json({ error: "Failed to add student." });
  }
});

// Delete student
router.delete("/students/:id", (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT id, role FROM users WHERE id = ?").get(id);
  if (!existing || existing.role !== "student") {
    return res.status(404).json({ error: "Student not found." });
  }
  db.prepare("DELETE FROM users WHERE id = ?").run(id);
  res.json({ ok: true });
});

// Update student
router.put("/students/:id", (req, res) => {
  const id = Number(req.params.id);
  const fullName = String(req.body?.full_name || "").trim();
  const className = String(req.body?.class_name || "").trim();
  const rollId = String(req.body?.roll_or_emp_id || "").trim();

  const existing = db
    .prepare("SELECT id, role, full_name, class_name, roll_or_emp_id FROM users WHERE id = ?")
    .get(id);
  if (!existing || existing.role !== "student") {
    return res.status(404).json({ error: "Student not found." });
  }

  try {
    db.prepare(
      `UPDATE users SET full_name = ?, class_name = ?, roll_or_emp_id = ? WHERE id = ?`
    ).run(
      fullName || existing.full_name,
      className || existing.class_name || null,
      rollId || null,
      id
    );

    const updated = db
      .prepare("SELECT id, email, full_name, roll_or_emp_id, class_name FROM users WHERE id = ?")
      .get(id);
    res.json({ student: updated });
  } catch (err) {
    if (String(err.message).includes("UNIQUE")) {
      return res.status(409).json({ error: "That roll number is already assigned to another student." });
    }
    res.status(500).json({ error: "Failed to update student." });
  }
});

// List assignments with submission counts and target info
router.get("/assignments", (_req, res) => {
  const assignments = db
    .prepare(
      `SELECT a.*,
              (SELECT COUNT(*) FROM assignment_targets t WHERE t.assignment_id = a.id) AS target_count,
              (SELECT COUNT(*) FROM submissions s WHERE s.assignment_id = a.id) AS submission_count
       FROM assignments a
       ORDER BY a.created_at DESC`
    )
    .all();

  const getDocs = db.prepare(
    "SELECT id, title, original_name, size_bytes, created_at FROM documents WHERE assignment_id = ?"
  );
  const getTargets = db.prepare(
    `SELECT u.id, u.full_name, u.class_name
     FROM assignment_targets t
     JOIN users u ON u.id = t.student_id
     WHERE t.assignment_id = ?`
  );

  res.json({
    assignments: assignments.map((a) => ({
      ...a,
      documents: getDocs.all(a.id),
      targets: getTargets.all(a.id),
    })),
  });
});

function cleanupUploadedFiles(files) {
  for (const f of files || []) {
    try {
      if (f.path && fs.existsSync(f.path)) fs.unlinkSync(f.path);
    } catch {
      // ignore cleanup error
    }
  }
}

// Create assignment with optional attached files & assign scope (single / multiple / class)
router.post("/assignments", (req, res) => {
  uploadDoc.array("files", 5)(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message });
    }

    const files = req.files || [];
    const title = String(req.body?.title || "").trim();
    const description = String(req.body?.description || "").trim();
    const dueDateRaw = String(req.body?.due_date || "").trim();
    const assignScope = String(req.body?.assign_scope || "class");
    const targetClass = String(req.body?.target_class || "").trim();
    let studentIdsRaw = req.body?.student_ids || [];

    if (typeof studentIdsRaw === "string") {
      try {
        studentIdsRaw = JSON.parse(studentIdsRaw);
      } catch {
        studentIdsRaw = studentIdsRaw.split(",").map((x) => x.trim()).filter(Boolean);
      }
    }

    if (!title || !description || !dueDateRaw) {
      cleanupUploadedFiles(files);
      return res.status(400).json({ error: "Title, description, and due date are required." });
    }
    if (!["single", "multiple", "class"].includes(assignScope)) {
      cleanupUploadedFiles(files);
      return res.status(400).json({ error: "Invalid assignment scope." });
    }

    const dueDate = new Date(dueDateRaw);
    if (Number.isNaN(dueDate.getTime())) {
      cleanupUploadedFiles(files);
      return res.status(400).json({ error: "Please provide a valid due date." });
    }

    // Resolve recipient students
    let recipientIds = [];
    if (assignScope === "class") {
      if (!targetClass) {
        cleanupUploadedFiles(files);
        return res.status(400).json({ error: "Please select a class when assigning to a whole class." });
      }
      const rows = db
        .prepare("SELECT id FROM users WHERE role = 'student' AND class_name = ?")
        .all(targetClass);
      recipientIds = rows.map((r) => r.id);
      if (recipientIds.length === 0) {
        cleanupUploadedFiles(files);
        return res.status(400).json({ error: `No students found in class '${targetClass}'.` });
      }
    } else {
      const ids = (Array.isArray(studentIdsRaw) ? studentIdsRaw : [studentIdsRaw])
        .map((n) => Number(n))
        .filter((n) => Number.isInteger(n) && n > 0);
      if (ids.length === 0) {
        cleanupUploadedFiles(files);
        return res.status(400).json({ error: "Please select at least one student." });
      }
      // Verify selected IDs actually belong to student accounts
      const placeholders = ids.map(() => "?").join(",");
      const validRows = db
        .prepare(`SELECT id FROM users WHERE role = 'student' AND id IN (${placeholders})`)
        .all(...ids);
      recipientIds = assignScope === "single" ? validRows.slice(0, 1).map((r) => r.id) : validRows.map((r) => r.id);
      if (recipientIds.length === 0) {
        cleanupUploadedFiles(files);
        return res.status(400).json({ error: "Selected student(s) were not found." });
      }
    }

    const info = db
      .prepare(
        `INSERT INTO assignments (title, description, due_date, created_by, assign_scope, target_class)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        title,
        description,
        dueDate.toISOString(),
        req.auth.user_id,
        assignScope,
        assignScope === "class" ? targetClass : null
      );

    const assignmentId = Number(info.lastInsertRowid);
    const addTarget = db.prepare(
      "INSERT OR IGNORE INTO assignment_targets (assignment_id, student_id) VALUES (?, ?)"
    );

    for (const sid of recipientIds) {
      addTarget.run(assignmentId, sid);
      createNotification(
        sid,
        "assignment",
        `New Assignment: ${title}`,
        `Due ${dueDate.toLocaleString()}. Open your Assignments tab to view details and submit.`,
        "assignments"
      );
    }

    // Store attached files as documents
    const addDoc = db.prepare(
      `INSERT INTO documents (assignment_id, title, original_name, stored_name, mime_type, size_bytes, uploaded_by, target_class)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const f of files) {
      addDoc.run(
        assignmentId,
        `${title} — ${sanitizeFilename(f.originalname)}`,
        sanitizeFilename(f.originalname),
        f.filename,
        f.mimetype || "application/octet-stream",
        f.size,
        req.auth.user_id,
        assignScope === "class" ? targetClass : null
      );
    }

    res.status(201).json({
      id: assignmentId,
      recipients: recipientIds.length,
      filesAttached: files.length,
    });
  });
});

// Delete assignment
router.delete("/assignments/:id", (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT id FROM assignments WHERE id = ?").get(id);
  if (!existing) return res.status(404).json({ error: "Assignment not found." });
  db.prepare("DELETE FROM assignments WHERE id = ?").run(id);
  res.json({ ok: true });
});

// Upload standalone shared document
router.post("/documents", (req, res) => {
  uploadDoc.single("file")(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: "Please select a file to upload." });

    const title = String(req.body?.title || req.file.originalname).trim();
    const targetClass = String(req.body?.target_class || "").trim() || null;
    const assignmentId = req.body?.assignment_id ? Number(req.body.assignment_id) : null;

    const info = db
      .prepare(
        `INSERT INTO documents (assignment_id, title, original_name, stored_name, mime_type, size_bytes, uploaded_by, target_class)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        assignmentId,
        title,
        sanitizeFilename(req.file.originalname),
        req.file.filename,
        req.file.mimetype || "application/octet-stream",
        req.file.size,
        req.auth.user_id,
        targetClass
      );

    // Notify target students of new shared document
    const recipients = targetClass
      ? db.prepare("SELECT id FROM users WHERE role = 'student' AND class_name = ?").all(targetClass)
      : db.prepare("SELECT id FROM users WHERE role = 'student'").all();
    for (const r of recipients) {
      createNotification(
        r.id,
        "assignment",
        `New Document Shared: ${title}`,
        `${req.auth.full_name} uploaded a resource document.`,
        "documents"
      );
    }

    const doc = db.prepare("SELECT * FROM documents WHERE id = ?").get(Number(info.lastInsertRowid));
    res.status(201).json({ document: doc });
  });
});

// List shared documents
router.get("/documents", (_req, res) => {
  const docs = db
    .prepare(
      `SELECT d.*, a.title AS assignment_title
       FROM documents d
       LEFT JOIN assignments a ON a.id = d.assignment_id
       ORDER BY d.created_at DESC`
    )
    .all();
  res.json({ documents: docs });
});

// Download faculty document
router.get("/documents/:id/download", (req, res) => {
  const doc = db.prepare("SELECT * FROM documents WHERE id = ?").get(Number(req.params.id));
  if (!doc) return res.status(404).json({ error: "Document not found." });
  const filePath = path.join(config.facultyUploadsDir, path.basename(doc.stored_name));
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: "File not found on server." });
  }
  res.download(filePath, sanitizeFilename(doc.original_name));
});

// View submissions (optionally filtered by assignment_id)
router.get("/submissions", (req, res) => {
  const assignmentId = req.query.assignment_id ? Number(req.query.assignment_id) : null;
  let rows;
  if (assignmentId) {
    rows = db
      .prepare(
        `SELECT s.*, u.full_name AS student_name, u.email AS student_email, u.roll_or_emp_id, u.class_name,
                a.title AS assignment_title, a.due_date
         FROM submissions s
         JOIN users u ON u.id = s.student_id
         JOIN assignments a ON a.id = s.assignment_id
         WHERE s.assignment_id = ?
         ORDER BY s.submitted_at DESC`
      )
      .all(assignmentId);
  } else {
    rows = db
      .prepare(
        `SELECT s.*, u.full_name AS student_name, u.email AS student_email, u.roll_or_emp_id, u.class_name,
                a.title AS assignment_title, a.due_date
         FROM submissions s
         JOIN users u ON u.id = s.student_id
         JOIN assignments a ON a.id = s.assignment_id
         ORDER BY s.submitted_at DESC`
      )
      .all();
  }
  res.json({ submissions: rows });
});

// Download student submission file
router.get("/submissions/:id/download", (req, res) => {
  const sub = db.prepare("SELECT * FROM submissions WHERE id = ?").get(Number(req.params.id));
  if (!sub) return res.status(404).json({ error: "Submission not found." });
  const filePath = path.join(config.submissionUploadsDir, path.basename(sub.stored_name));
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: "Submission file missing on server." });
  }
  res.download(filePath, sanitizeFilename(sub.original_name));
});

// Give marks and feedback
router.post("/submissions/:id/grade", (req, res) => {
  const subId = Number(req.params.id);
  const marks = req.body?.marks === "" || req.body?.marks === undefined ? null : Number(req.body.marks);
  const feedback = String(req.body?.feedback || "").trim();

  if (marks === null || Number.isNaN(marks) || marks < 0 || marks > 100) {
    return res.status(400).json({ error: "Marks must be a number between 0 and 100." });
  }

  const sub = db
    .prepare(
      `SELECT s.*, a.title AS assignment_title
       FROM submissions s
       JOIN assignments a ON a.id = s.assignment_id
       WHERE s.id = ?`
    )
    .get(subId);
  if (!sub) return res.status(404).json({ error: "Submission not found." });

  db.prepare(
    `UPDATE submissions SET marks = ?, feedback = ?, graded_by = ?, graded_at = datetime('now')
     WHERE id = ?`
  ).run(marks, feedback, req.auth.user_id, subId);

  createNotification(
    sub.student_id,
    "grade",
    `Marks Posted: ${sub.assignment_title}`,
    `You received ${marks} mark(s). ${feedback ? `Feedback: ${feedback}` : ""}`,
    "assignments"
  );

  res.json({ ok: true });
});

module.exports = router;
