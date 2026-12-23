const fs = require("node:fs");
const path = require("node:path");
const { db } = require("./db");
const config = require("./config");
const { hashPassword } = require("./security");

async function seed() {
  console.log("Seeding Campus Assignment Portal SQLite database...");

  const facultyHash = await hashPassword("Faculty@123");
  const studentHash = await hashPassword("Student@123");

  // Sample Faculty (Admin)
  const upsertUser = db.prepare(`
    INSERT INTO users (email, password_hash, full_name, role, roll_or_emp_id, class_name, is_test_account)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(email) DO NOTHING
  `);

  upsertUser.run("faculty@college.edu", facultyHash, "Dr. Priya Nair", "faculty", "FAC-101", "CS-301", 1);
  upsertUser.run("aarav@college.edu", studentHash, "Aarav Sharma", "student", "CS2026-001", "CS-301", 1);
  upsertUser.run("maya@college.edu", studentHash, "Maya Patel", "student", "CS2026-002", "CS-301", 1);
  upsertUser.run("liam@college.edu", studentHash, "Liam Chen", "student", "CS2026-003", "CS-302", 1);

  const faculty = db.prepare("SELECT * FROM users WHERE email = ?").get("faculty@college.edu");
  const aarav = db.prepare("SELECT * FROM users WHERE email = ?").get("aarav@college.edu");
  const maya = db.prepare("SELECT * FROM users WHERE email = ?").get("maya@college.edu");
  const liam = db.prepare("SELECT * FROM users WHERE email = ?").get("liam@college.edu");

  // Pre-trust localhost for test accounts ONLY when no trusted IP exists yet?
  // NO — better: leave Aarav/Faculty with localhost trusted OR let their FIRST real login trust their IP!
  // Let's seed Maya with a trusted IP so you can immediately see new-IP detection on first test too,
  // while leaving Aarav and Faculty ready for "first successful login is trusted".
  const existingAssignments = db.prepare("SELECT COUNT(*) AS cnt FROM assignments").get().cnt;
  if (existingAssignments === 0) {
    // Create sample handout file on disk so student download works immediately
    const sampleFileName = "sample-syllabus-cs301.txt";
    const sampleFilePath = path.join(config.facultyUploadsDir, sampleFileName);
    if (!fs.existsSync(sampleFilePath)) {
      fs.writeFileSync(
        sampleFilePath,
        [
          "CS-301: Network Security & Web Systems",
          "Instructor: Dr. Priya Nair (faculty@college.edu)",
          "",
          "Week 1: Authentication, Session Security & Trusted Devices",
          "Week 2: Role-Based Access Control (RBAC)",
          "Week 3: Secure File Upload Handling & Input Validation",
          "",
          "Submission Guidelines:",
          "- Upload PDF, DOCX, TXT, CSV, images, or ZIP files (max 10 MB).",
          "- Submit strictly before the assignment deadline.",
        ].join("\n"),
        "utf8"
      );
    }

    const sampleSize = fs.statSync(sampleFilePath).size;

    const a1Due = new Date(Date.now() + 5 * 24 * 3600 * 1000).toISOString(); // pending (5 days ahead)
    const a2Due = new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString(); // submitted sample
    const a3Due = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(); // overdue sample

    const insertAssignment = db.prepare(`
      INSERT INTO assignments (title, description, due_date, created_by, assign_scope, target_class)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const a1 = Number(
      insertAssignment.run(
        "Lab 1: Threat Modeling Report",
        "Analyze login, session, and file upload threats for a college web application. Submit a 2-page PDF or DOCX report.",
        a1Due,
        faculty.id,
        "class",
        "CS-301"
      ).lastInsertRowid
    );

    const a2 = Number(
      insertAssignment.run(
        "Homework 2: Password Hashing Notes",
        "Compare bcrypt, scrypt, and Argon2 for storing user passwords safely. Attach your summary document.",
        a2Due,
        faculty.id,
        "multiple",
        null
      ).lastInsertRowid
    );

    const a3 = Number(
      insertAssignment.run(
        "Quiz Prep: HTTP Security Headers",
        "Summarize the purpose of CSP, HttpOnly cookies, SameSite, and X-Content-Type-Options.",
        a3Due,
        faculty.id,
        "single",
        null
      ).lastInsertRowid
    );

    // Map assignment targets
    const addTarget = db.prepare(
      "INSERT OR IGNORE INTO assignment_targets (assignment_id, student_id) VALUES (?, ?)"
    );
    // a1 -> whole class CS-301 (Aarav, Maya)
    addTarget.run(a1, aarav.id);
    addTarget.run(a1, maya.id);
    // a2 -> multiple (Aarav, Maya, Liam)
    addTarget.run(a2, aarav.id);
    addTarget.run(a2, maya.id);
    addTarget.run(a2, liam.id);
    // a3 -> single (Aarav) — demonstrates an overdue assignment
    addTarget.run(a3, aarav.id);

    // Shared faculty document (syllabus + attached handout for a1)
    db.prepare(`
      INSERT INTO documents (assignment_id, title, original_name, stored_name, mime_type, size_bytes, uploaded_by, target_class)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      a1,
      "CS-301 Syllabus & Submission Guidelines",
      "CS301-Syllabus.txt",
      sampleFileName,
      "text/plain",
      sampleSize,
      faculty.id,
      "CS-301"
    );

    // Sample graded submission for Aarav on a2
    const subFileName = "sample-sub-aarav-hw2.txt";
    const subFilePath = path.join(config.submissionUploadsDir, subFileName);
    if (!fs.existsSync(subFilePath)) {
      fs.writeFileSync(
        subFilePath,
        "Password Hashing Summary by Aarav Sharma:\nbcrypt adds a salt and configurable work factor to resist brute-force guessing.",
        "utf8"
      );
    }
    db.prepare(`
      INSERT INTO submissions
        (assignment_id, student_id, notes, original_name, stored_name, mime_type, size_bytes, marks, feedback, graded_by, graded_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `).run(
      a2,
      aarav.id,
      "Completed and attached my comparison notes.",
      "HW2-Hashing-Notes.txt",
      subFileName,
      "text/plain",
      fs.statSync(subFilePath).size,
      18,
      "Well-structured comparison. Next time include memory-hardness details for Argon2.",
      faculty.id
    );

    // Initial welcome notifications
    const addNotif = db.prepare(`
      INSERT INTO notifications (user_id, type, title, message, link_tab)
      VALUES (?, ?, ?, ?, ?)
    `);
    addNotif.run(
      aarav.id,
      "assignment",
      "New Assignment: Lab 1: Threat Modeling Report",
      "Dr. Priya Nair assigned Lab 1 to CS-301. Please upload your submission before the deadline.",
      "assignments"
    );
    addNotif.run(
      aarav.id,
      "grade",
      "Marks Posted: Homework 2: Password Hashing Notes",
      "You scored 18/20. Check the feedback in your assignments tab.",
      "assignments"
    );
    addNotif.run(
      maya.id,
      "assignment",
      "New Assignment: Lab 1: Threat Modeling Report",
      "Dr. Priya Nair assigned Lab 1 to CS-301.",
      "assignments"
    );
  }

  console.log("Seed complete!");
  console.log("Faculty (test): faculty@college.edu / Faculty@123");
  console.log("Student (test): aarav@college.edu   / Student@123  (CS-301)");
  console.log("Student (test): maya@college.edu    / Student@123  (CS-301)");
  console.log("Student (test): liam@college.edu    / Student@123  (CS-302)");
}

if (require.main === module) {
  seed().catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
}

module.exports = { seed };
