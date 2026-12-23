# College Assignment Management Web App

A full-stack college assignment management application with **Node.js + Express**, **SQLite** (`node:sqlite`), and **HTML/CSS/JS** frontend:

1. **Student Portal** (`/login-student.html` → `/student.html`)
   - Pending, submitted, and overdue assignments dashboard
   - Download faculty handouts and private assignment attachments (strictly scoped)
   - Upload and submit assignments before the deadline
   - View marks, feedback, and assignment/grade notifications
   - **No security alerts or test links shown to students**
2. **Faculty Portal (Admin)** (`/login-faculty.html` → `/faculty.html`)
   - Separate secure login
   - Add, edit, and remove students
   - Create assignments for one student, several students, or a whole class with file attachments
   - Upload shared documents, download submissions, post marks & feedback
   - **Real-time Security Alerts** (via Server-Sent Events, no refresh needed) showing student name, IP address, date/time, browser, device, attempted action, and success/failure
   - Actions: **Mark IP Trusted**, **Block IP**, **End Intruder Session**, and **Reset Student Password**
3. **Student Security Test Page** (`/security-test.html`, **TEST_MODE=true only**)
   - Accessible only via the small shield icon in the bottom footer of the home page
   - Clearly labelled as a demo/test page
   - Targets **student test accounts only** (never faculty accounts)
   - Tests: Wrong Password, Correct Password from New IP, and Open Student Page Without Login

---

## Requirements

- Node.js **22.5+** (built-in `node:sqlite`)
- npm

---

## Run Instructions

```bash
cd "assignment-portal"
npm install
npm start
```

Open **http://localhost:4000**.

> **Important:** Set `TEST_MODE=false` and change `SESSION_SECRET` in `.env` before any real deployment.

---

## Sample Accounts (Local Demo Only)

| Role | Name | Email | Password | Class |
| --- | --- | --- | --- | --- |
| **Faculty (Admin)** | Dr. Priya Nair | `faculty@college.edu` | `Faculty@123` | CS-301 |
| **Student** | Aarav Sharma | `aarav@college.edu` | `Student@123` | CS-301 |
| **Student** | Maya Patel | `maya@college.edu` | `Student@123` | CS-301 |
| **Student** | Liam Chen | `liam@college.edu` | `Student@123` | CS-302 |

---

## Security Notes

- Passwords hashed with `bcryptjs` (never stored in plaintext).
- Opaque server-side session tokens hashed with HMAC-SHA256 (`HttpOnly`, `SameSite=Lax` cookies).
- Role checks (`student` / `faculty`) enforced on every API route.
- Repeated login attempts rate-limited (`express-rate-limit`).
- File uploads validated by safe extension whitelist and 10 MB size cap (`multer`); `.exe`, `.bat`, `.sh`, `.js`, `.html`, `.svg`, `.php` are blocked.
- Strict Helmet Content Security Policy (`script-src 'self'`).
- Server logs every API response with status `>= 400` for easy debugging.
