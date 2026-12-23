# AegisAccess — Secure Remote Access Using IDS/IPS

A full-stack cybersecurity hackathon platform implementing a zero-trust remote-access framework for institutional computer laboratories, powered by real-time Intrusion Detection and Prevention (IDS/IPS), dynamic risk scoring, RBAC, and an isolated attack simulation console.

---

## Architecture Overview

AegisAccess connects **three integrated portals** through a single centralized backend security engine:

1. **Student Portal (`/student`)**
   - Secure registration & login (`bcryptjs`, cost factor 12; HTTP-only `SameSite=Lax` opaque server-side sessions hashed with HMAC-SHA256)
   - Student dashboard (ID, status, security score, last login, active sessions, authorized labs, recent activity)
   - Remote laboratory resources & RBAC-checked access requests (`/student/labs`)
   - Active session management & revocation + full login history (`/student/sessions`)
   - Profile management & password change (`/student/profile`)
   - Lockout verification recovery code flow (`/login`)

2. **Admin Security Operations Center Dashboard (`/admin`)**
   - **Security Overview** (`/admin`): 8 real-time database-backed KPIs + live event feed
   - **Live Attack Monitor** (`/admin/live`): Server-Sent Events (SSE) push stream with search & severity filters
   - **Security Alert Center** (`/admin/alerts`): LOW / MEDIUM / HIGH / CRITICAL alerts, unread counter, Web Audio alert tones (distinct for HIGH vs CRITICAL), acknowledge, resolve, escalate to incident
   - **IP Address Monitoring** (`/admin/ips`): Offline privacy-preserving IP classification, failed-login tracking, manual & automatic temporary IP blocking/unblocking
   - **Student Account Management** (`/admin/students`): Search, inspect login histories, suspend/reactivate accounts, terminate active sessions
   - **Attack Analytics** (`/admin/analytics`): Interactive Recharts visualizations (timeline, severity distribution, attack categories, top source IPs, targeted accounts)
   - **Incident Management** (`/admin/incidents`): Investigation timeline notes, status transitions, CSV/JSON report export
   - **Remote Access Requests** (`/admin/access-requests`): Approve or deny student requests for restricted labs
   - **Encrypted Traffic & IDS Rules** (`/admin/encrypted`): TLS metadata visibility policy, optional Suricata/Zeek adapter status, 10-rule IDS catalog, HTTPS hardening checklist

3. **Isolated Attack Simulation Console (`/simulator`)**
   - Strictly targets local synthetic test accounts and this application's backend IDS/IPS pipeline (never external hosts, never exposes real passwords, never executes injected SQL).
   - 7 modules: Credential Misuse, Brute-Force Attack, Multiple Failed Logins, Suspicious IP Probe, Unauthorized Lab Access, Safe SQL Injection Pattern Detection, and Session Security Testing (invalid/expired/revoked tokens).
   - Every simulation writes real `LoginAttempt`, `SecurityEvent`, `SecurityAlert`, `BlockedIP`, and `AttackSimulation` records and broadcasts over SSE to the Admin SOC dashboard.

---

## Database Configuration (PostgreSQL Primary + SQLite Local Fallback)

All **13 required relational tables** are modeled with Prisma ORM, foreign keys, indexes, and constraints:
`users`, `student_profiles`, `admin_profiles`, `sessions`, `login_attempts`, `security_events`, `security_alerts`, `blocked_ips`, `lab_resources`, `remote_access_requests`, `attack_simulations`, `incident_reports`, `audit_logs`.

- **Local Development Fallback (active by default when PostgreSQL/Docker is not installed):** uses `SQLite` (`prisma/dev.db`) so the application runs immediately with zero external daemon.
- **Production PostgreSQL (`prisma/schema.postgresql.prisma` + `docker-compose.yml`):** switch with one command:
  ```bash
  npm run db:use:postgres
  # Update DATABASE_URL in .env to your PostgreSQL connection string
  npx prisma generate && npx prisma db push && npm run db:seed
  ```
- The active database engine and network IDS adapter status (`SIMULATION` vs `SURICATA`) are honestly surfaced in `/api/health` and the Admin SOC header.

---

## Quick Start (Local Development)

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env` (already prepared for local dev):
```bash
cp .env.example .env
```

### 3. Initialize database & seed demonstration accounts
```bash
npm run db:setup
```

### 4. Run the application
```bash
npm run dev
```
Open http://localhost:3000 in your browser.

### 5. Run automated tests
```bash
npm test
```

### 6. Build for production
```bash
npm run build
npm start
```

---

## Docker Compose (PostgreSQL 16 + App + Optional Suricata)

```bash
docker compose up -d --build
# To enable the optional Suricata network IDS sidecar:
docker compose --profile ids up -d --build
```
Then initialize schema and seed inside the app container or against `localhost:5432`.

---

## Demo Test Accounts (LOCAL DEVELOPMENT ONLY)

| Role | Email | Password | Notes |
| --- | --- | --- | --- |
| **Admin SOC** | `admin@institution.test` | `Admin@12345` | Full SOC access |
| **Student (Synthetic)** | `student@institution.test` | `Student@12345` | Recovery code: `AEGIS-RECOVER-2026` |
| **Student (Synthetic)** | `maya.patel@institution.test` | `Student@12345` | Synthetic test target |
| **Student (Synthetic)** | `liam.chen@institution.test` | `Student@12345` | Synthetic test target |
| **Student (Synthetic)** | `sofia.rodriguez@institution.test` | `Student@12345` | Synthetic test target |

> **Security Warning:** Change all default credentials and `SESSION_SECRET` before deploying outside a local hackathon environment.

---

## 10-Rule IDS Engine & Risk Scoring

Risk scores range from `0–100` (capped at 100):
- `0–19`: **LOW**
- `20–39`: **MEDIUM**
- `40–69`: **HIGH**
- `70–100`: **CRITICAL**

Correlated multi-indicator bonus (+10) applies when 2+ rules fire simultaneously. Prevention actions (temporary IP blocking, temporary account lockout, rate limiting, session revocation, step-up verification flag, request rejection) are enforced directly on the backend.

---

## Encrypted Traffic Approach

AegisAccess explicitly does **not** claim to decrypt or inspect TLS payloads without authorized termination. Instead it combines:
1. Post-TLS application-level telemetry (auth outcomes, RBAC checks, request rate, safe SQLi pattern inspection).
2. Network metadata monitoring (TLS version, SNI, JA3-style fingerprints, packet burst rate).
3. Optional Suricata EVE JSON / Zeek log ingestion (`NETWORK_IDS_MODE=SURICATA`), with a clearly labeled **Local Simulation Adapter** fallback when external daemons are absent.

---

## Known Limitations & Future Improvements

- Password hashing uses pure-JS `bcryptjs` (cost 12) for cross-platform Windows compatibility; Linux/Docker deployments can upgrade to `Argon2id`.
- In-memory sliding-window rate limiter resets on process restart; multi-replica production clusters should swap in Redis.
- Real-time SSE uses an in-process `EventEmitter`; horizontal scaling should use Redis Pub/Sub or PostgreSQL `LISTEN/NOTIFY`.
- Full WebAuthn/TOTP MFA enrollment and automated email/Slack webhook paging are natural next milestones.
