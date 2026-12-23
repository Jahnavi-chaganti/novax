import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding AegisAccess IDS/IPS database...");

  const adminHash = await bcrypt.hash("Admin@12345", 12);
  const studentHash = await bcrypt.hash("Student@12345", 12);
  const recoveryHash = await bcrypt.hash("AEGIS-RECOVER-2026", 10);

  // 1. Seed Lab Resources
  const labDefs = [
    {
      code: "LAB-CYBER-01",
      name: "Cybersecurity & Forensics Range",
      category: "Cybersecurity Lab",
      description: "Isolated sandbox virtual machines for network packet analysis, Wireshark labs, and defensive hardening exercises.",
      hostname: "cyber-range.campus.local",
      protocol: "HTTPS/SSH-Tunnel",
      port: 443,
      accessLevel: "STUDENT",
      status: "ONLINE",
      maxSessions: 40,
      activeSessions: 7,
    },
    {
      code: "LAB-AI-GPU-02",
      name: "AI & Deep Learning GPU Cluster",
      category: "AI/ML GPU Lab",
      description: "Shared NVIDIA compute nodes with JupyterHub access for machine learning and anomaly-detection coursework.",
      hostname: "ai-gpu-lab01.campus.local",
      protocol: "HTTPS/Jupyter-Proxy",
      port: 443,
      accessLevel: "STUDENT",
      status: "ONLINE",
      maxSessions: 25,
      activeSessions: 12,
    },
    {
      code: "LAB-NET-03",
      name: "Enterprise Networking Core (GNS3)",
      category: "Networking Lab",
      description: "Virtual router/firewall topologies featuring pfSense, Suricata mirrors, and VLAN segmentation labs.",
      hostname: "net-lab-core.campus.local",
      protocol: "HTTPS/Guacamole",
      port: 443,
      accessLevel: "STUDENT",
      status: "ONLINE",
      maxSessions: 20,
      activeSessions: 4,
    },
    {
      code: "LAB-SOC-04",
      name: "Institutional SOC SIEM Vault",
      category: "Restricted Security Lab",
      description: "Restricted-access log correlation cluster containing anonymized institutional telemetry. Requires explicit authorization.",
      hostname: "soc-siem-vault.campus.local",
      protocol: "mTLS/HTTPS",
      port: 8443,
      accessLevel: "RESTRICTED",
      status: "RESTRICTED",
      maxSessions: 8,
      activeSessions: 2,
    },
    {
      code: "LAB-K8S-05",
      name: "Core Infrastructure Control Plane",
      category: "Admin Lab",
      description: "Administrative cluster management interface protected by strict RBAC and hardware-backed MFA policies.",
      hostname: "infra-ctl.campus.local",
      protocol: "mTLS/Bastion",
      port: 8443,
      accessLevel: "ADMIN",
      status: "RESTRICTED",
      maxSessions: 4,
      activeSessions: 1,
    },
  ];

  const labs: Record<string, { id: string; code: string }> = {};
  for (const def of labDefs) {
    const lab = await prisma.labResource.upsert({
      where: { code: def.code },
      update: def,
      create: def,
    });
    labs[def.code] = { id: lab.id, code: lab.code };
  }

  // 2. Seed Admin Account
  const admin = await prisma.user.upsert({
    where: { email: "admin@institution.test" },
    update: {},
    create: {
      email: "admin@institution.test",
      passwordHash: adminHash,
      role: "ADMIN",
      status: "ACTIVE",
      isSyntheticTest: false,
      knownIpsJson: JSON.stringify(["127.0.0.1", "10.0.1.5", "192.168.10.5"]),
      lastLoginAt: new Date(Date.now() - 1000 * 60 * 18),
      lastLoginIp: "10.0.1.5",
      adminProfile: {
        create: {
          employeeId: "EMP-SOC-001",
          fullName: "Elena Vance",
          title: "Lead SOC Architect",
          department: "Information Security Operations",
        },
      },
    },
  });

  // 3. Seed Primary Demo Student + Synthetic Test Students
  const studentSeeds = [
    {
      email: "student@institution.test",
      studentId: "STU-2026-1001",
      fullName: "Aarav Sharma",
      department: "Cybersecurity Engineering",
      academicYear: "Year 3",
      phone: "+1-555-0101",
      isSyntheticTest: true,
      remoteAccessEnabled: true,
      allowedLabs: [labs["LAB-CYBER-01"].id, labs["LAB-AI-GPU-02"].id],
      knownIps: ["127.0.0.1", "10.14.22.108", "192.168.10.44"],
      securityScore: 96,
      lastLoginIp: "10.14.22.108",
    },
    {
      email: "maya.patel@institution.test",
      studentId: "STU-2026-1002",
      fullName: "Maya Patel",
      department: "Computer Science",
      academicYear: "Year 4",
      phone: "+1-555-0102",
      isSyntheticTest: true,
      remoteAccessEnabled: true,
      allowedLabs: [labs["LAB-AI-GPU-02"].id, labs["LAB-NET-03"].id],
      knownIps: ["127.0.0.1", "10.14.22.112"],
      securityScore: 92,
      lastLoginIp: "10.14.22.112",
    },
    {
      email: "liam.chen@institution.test",
      studentId: "STU-2026-1003",
      fullName: "Liam Chen",
      department: "Network Engineering",
      academicYear: "Year 2",
      phone: "+1-555-0103",
      isSyntheticTest: true,
      remoteAccessEnabled: false,
      allowedLabs: [labs["LAB-CYBER-01"].id],
      knownIps: ["10.14.25.88"],
      securityScore: 84,
      lastLoginIp: "10.14.25.88",
    },
    {
      email: "sofia.rodriguez@institution.test",
      studentId: "STU-2026-1004",
      fullName: "Sofia Rodriguez",
      department: "Data Science",
      academicYear: "Year 3",
      phone: "+1-555-0104",
      isSyntheticTest: true,
      remoteAccessEnabled: true,
      allowedLabs: [labs["LAB-AI-GPU-02"].id],
      knownIps: ["10.14.19.31"],
      securityScore: 78,
      lastLoginIp: "10.14.19.31",
    },
  ];

  const createdStudents: Array<{ id: string; email: string }> = [];
  for (const s of studentSeeds) {
    const user = await prisma.user.upsert({
      where: { email: s.email },
      update: {},
      create: {
        email: s.email,
        passwordHash: studentHash,
        role: "STUDENT",
        status: "ACTIVE",
        isSyntheticTest: s.isSyntheticTest,
        knownIpsJson: JSON.stringify(s.knownIps),
        recoveryCodeHash: recoveryHash,
        lastLoginAt: new Date(Date.now() - Math.floor(Math.random() * 1000 * 60 * 60 * 6)),
        lastLoginIp: s.lastLoginIp,
        studentProfile: {
          create: {
            studentId: s.studentId,
            fullName: s.fullName,
            department: s.department,
            academicYear: s.academicYear,
            phone: s.phone,
            remoteAccessEnabled: s.remoteAccessEnabled,
            allowedLabIdsJson: JSON.stringify(s.allowedLabs),
            securityScore: s.securityScore,
          },
        },
      },
    });
    createdStudents.push({ id: user.id, email: user.email });
  }

  // Only seed historical events if table is empty (idempotent)
  const existingEvents = await prisma.securityEvent.count();
  if (existingEvents === 0) {
    const now = Date.now();
    const stu1 = createdStudents[0];
    const stu2 = createdStudents[1];
    const stu3 = createdStudents[2];
    const stu4 = createdStudents[3];

    // Seed active remote access requests
    await prisma.remoteAccessRequest.createMany({
      data: [
        {
          studentId: stu3.id,
          labResourceId: labs["LAB-NET-03"].id,
          purpose: "BGP & pfSense firewall segmentation lab assignment for NET-304.",
          requestedIp: "10.14.25.88",
          durationHours: 4,
          status: "PENDING",
        },
        {
          studentId: stu1.id,
          labResourceId: labs["LAB-SOC-04"].id,
          purpose: "Capstone research analyzing anonymized IDS log correlations.",
          requestedIp: "10.14.22.108",
          durationHours: 3,
          status: "PENDING",
        },
        {
          studentId: stu2.id,
          labResourceId: labs["LAB-AI-GPU-02"].id,
          purpose: "Training anomaly-detection autoencoder model on synthetic flow dataset.",
          requestedIp: "10.14.22.112",
          durationHours: 6,
          status: "APPROVED",
          reviewedById: admin.id,
          reviewNote: "Approved for coursework window.",
          reviewedAt: new Date(now - 1000 * 60 * 90),
          expiresAt: new Date(now + 1000 * 60 * 60 * 5),
        },
      ],
    });

    // Seed login attempts across past 24 hours for realistic analytics charts
    const loginAttemptRows = [
      { userId: stu1.id, email: stu1.email, ipAddress: "10.14.22.108", success: true, source: "PORTAL", isSuspicious: false, riskScore: 0, agoMin: 15 },
      { userId: stu2.id, email: stu2.email, ipAddress: "10.14.22.112", success: true, source: "PORTAL", isSuspicious: false, riskScore: 0, agoMin: 40 },
      { userId: stu3.id, email: stu3.email, ipAddress: "203.0.113.77", success: false, failureReason: "INVALID_PASSWORD", source: "SIMULATOR", isSuspicious: true, riskScore: 25, agoMin: 55 },
      { userId: stu3.id, email: stu3.email, ipAddress: "203.0.113.77", success: false, failureReason: "INVALID_PASSWORD", source: "SIMULATOR", isSuspicious: true, riskScore: 45, agoMin: 54 },
      { userId: stu3.id, email: stu3.email, ipAddress: "203.0.113.77", success: false, failureReason: "INVALID_PASSWORD", source: "SIMULATOR", isSuspicious: true, riskScore: 70, agoMin: 53 },
      { userId: stu4.id, email: stu4.email, ipAddress: "185.220.101.42", success: true, failureReason: null, source: "SIMULATOR", isSuspicious: true, riskScore: 65, agoMin: 120 },
      { userId: stu1.id, email: stu1.email, ipAddress: "198.51.100.23", success: false, failureReason: "INVALID_PASSWORD", source: "SIMULATOR", isSuspicious: true, riskScore: 25, agoMin: 210 },
      { userId: stu2.id, email: stu2.email, ipAddress: "10.14.22.112", success: true, source: "PORTAL", isSuspicious: false, riskScore: 0, agoMin: 300 },
      { userId: stu4.id, email: stu4.email, ipAddress: "10.14.19.31", success: true, source: "PORTAL", isSuspicious: false, riskScore: 0, agoMin: 420 },
      { userId: stu1.id, email: stu1.email, ipAddress: "192.168.10.44", success: true, source: "PORTAL", isSuspicious: false, riskScore: 0, agoMin: 600 },
    ];

    for (const a of loginAttemptRows) {
      await prisma.loginAttempt.create({
        data: {
          userId: a.userId,
          email: a.email,
          ipAddress: a.ipAddress,
          userAgent: a.source === "SIMULATOR" ? "Mozilla/5.0 (Security-Test-Harness)" : "Mozilla/5.0 Chrome/131 Windows NT 10.0",
          success: a.success,
          failureReason: a.failureReason || null,
          source: a.source,
          isSuspicious: a.isSuspicious,
          riskScore: a.riskScore,
          tlsMetadataJson: JSON.stringify({ tlsVersion: "TLS 1.3", cipher: "TLS_AES_256_GCM_SHA384" }),
          createdAt: new Date(now - a.agoMin * 60_000),
        },
      });
    }

    // Seed Blocked IPs
    await prisma.blockedIP.upsert({
      where: { ipAddress: "203.0.113.77" },
      update: {},
      create: {
        ipAddress: "203.0.113.77",
        reason: "Auto-blocked by IPS: Brute-force threshold exceeded against student test account",
        severity: "CRITICAL",
        reputation: "MALICIOUS",
        country: "High-Risk External (RFC 5737)",
        city: "TEST-NET-3",
        isp: "Simulated Botnet Proxy",
        failedAttempts: 6,
        isActive: true,
        isSimulated: true,
        blockedBy: "IPS_AUTO",
        expiresAt: new Date(now + 1000 * 60 * 60 * 2),
      },
    });

    await prisma.blockedIP.upsert({
      where: { ipAddress: "45.155.205.91" },
      update: {},
      create: {
        ipAddress: "45.155.205.91",
        reason: "Auto-blocked by IPS: SQL injection pattern probe on login endpoint",
        severity: "HIGH",
        reputation: "MALICIOUS",
        country: "Bulletproof Hosting (Sim)",
        city: "External Proxy",
        isp: "Simulated Cloud Scanner",
        failedAttempts: 2,
        isActive: true,
        isSimulated: true,
        blockedBy: "IPS_AUTO",
        expiresAt: new Date(now + 1000 * 60 * 60 * 4),
      },
    });

    // Seed Security Events, Alerts & Incidents
    const ev1 = await prisma.securityEvent.create({
      data: {
        userId: stu3.id,
        targetEmail: stu3.email,
        eventType: "BRUTE_FORCE",
        sourceIp: "203.0.113.77",
        userAgent: "python-requests/2.31.0 (Sim)",
        endpoint: "/api/auth/login",
        riskScore: 85,
        severity: "CRITICAL",
        triggeredRulesJson: JSON.stringify([
          { id: "RULE-02", name: "Repeated Failed Logins", points: 20, detail: "6 failed attempts in 2m" },
          { id: "RULE-03", name: "Brute-Force Attack Pattern", points: 35, detail: "Threshold exceeded" },
          { id: "RULE-05", name: "Unusual / Suspicious Source IP", points: 20, detail: "MALICIOUS test IP range" },
          { id: "RULE-COMP", name: "Correlated Multi-Indicator Bonus", points: 10, detail: "3 concurrent indicators" },
        ]),
        detectionReason: "Repeated Failed Logins (+20) • Brute-Force Attack Pattern (+35) • Unusual Source IP (+20)",
        automatedAction: "IP_BLOCKED (30m), RATE_LIMITED, ADMIN_NOTIFIED",
        status: "BLOCKED",
        isSimulated: true,
        telemetrySource: "SIMULATION_ADAPTER",
        createdAt: new Date(now - 52 * 60_000),
      },
    });

    const alert1 = await prisma.securityAlert.create({
      data: {
        eventId: ev1.id,
        alertCode: "ALT-SEED01",
        title: "Brute-Force Authentication Attack [CRITICAL]",
        description: "6 repeated invalid password attempts detected from simulated source IP 203.0.113.77 targeting liam.chen@institution.test.",
        severity: "CRITICAL",
        riskScore: 85,
        sourceIp: "203.0.113.77",
        targetUserId: stu3.id,
        targetAccount: stu3.email,
        recommendedAction: "Verify temporary IP block and ensure target account completes verification recovery.",
        status: "OPEN",
        isRead: false,
        isSimulated: true,
        createdAt: new Date(now - 52 * 60_000),
      },
    });

    await prisma.incidentReport.create({
      data: {
        incidentCode: "INC-SEED01",
        alertId: alert1.id,
        title: "Brute-Force Probe — 203.0.113.77",
        summary: "Seeded demonstration incident showing automated IPS containment after repeated failed logins.",
        severity: "CRITICAL",
        status: "INVESTIGATING",
        sourceIp: "203.0.113.77",
        targetAccount: stu3.email,
        riskScore: 85,
        assignedToId: admin.id,
        isSimulated: true,
        investigationNotes: JSON.stringify([
          {
            author: "Aegis IPS Engine",
            note: "IP 203.0.113.77 auto-blocked for 30 minutes and rate limiter engaged.",
            timestamp: new Date(now - 52 * 60_000).toISOString(),
          },
          {
            author: "Elena Vance",
            note: "Confirmed simulated test-net source; monitoring for distributed retry attempts.",
            timestamp: new Date(now - 35 * 60_000).toISOString(),
          },
        ]),
        createdAt: new Date(now - 52 * 60_000),
      },
    });

    const ev2 = await prisma.securityEvent.create({
      data: {
        userId: stu4.id,
        targetEmail: stu4.email,
        eventType: "CREDENTIAL_MISUSE",
        sourceIp: "185.220.101.42",
        userAgent: "Mozilla/5.0 Linux (Sim Tor Exit)",
        endpoint: "/api/auth/login",
        riskScore: 65,
        severity: "HIGH",
        triggeredRulesJson: JSON.stringify([
          { id: "RULE-04", name: "Suspicious Credential Misuse", points: 30, detail: "Valid credential from unrecognized IP" },
          { id: "RULE-05", name: "Unusual / Suspicious Source IP", points: 25, detail: "TOR_EXIT simulated relay" },
          { id: "RULE-COMP", name: "Correlated Multi-Indicator Bonus", points: 10, detail: "2 concurrent indicators" },
        ]),
        detectionReason: "Suspicious Credential Misuse (+30) • Tor Exit Source IP (+25) • Correlated Bonus (+10)",
        automatedAction: "STEP_UP_VERIFICATION_REQUIRED, SESSIONS_REVOKED (1), ADMIN_NOTIFIED",
        status: "MITIGATED",
        isSimulated: true,
        telemetrySource: "SIMULATION_ADAPTER",
        createdAt: new Date(now - 118 * 60_000),
      },
    });

    await prisma.securityAlert.create({
      data: {
        eventId: ev2.id,
        alertCode: "ALT-SEED02",
        title: "Suspicious Credential Misuse Detected [HIGH]",
        description: "Valid credentials for sofia.rodriguez@institution.test were presented from unrecognized simulated Tor exit IP 185.220.101.42.",
        severity: "HIGH",
        riskScore: 65,
        sourceIp: "185.220.101.42",
        targetUserId: stu4.id,
        targetAccount: stu4.email,
        recommendedAction: "Confirm student identity and revoke suspicious session tokens.",
        status: "OPEN",
        isRead: false,
        isSimulated: true,
        createdAt: new Date(now - 118 * 60_000),
      },
    });

    const ev3 = await prisma.securityEvent.create({
      data: {
        userId: null,
        targetEmail: "admin@institution.test",
        eventType: "SQLI_PATTERN",
        sourceIp: "45.155.205.91",
        userAgent: "curl/8.4.0 (Sim)",
        endpoint: "/api/auth/login",
        riskScore: 80,
        severity: "CRITICAL",
        triggeredRulesJson: JSON.stringify([
          { id: "RULE-10", name: "SQL Injection Pattern Detected", points: 55, detail: "Tautology / OR 1=1" },
          { id: "RULE-05", name: "Unusual / Suspicious Source IP", points: 25, detail: "MALICIOUS cloud scanner" },
        ]),
        detectionReason: "SQL Injection Pattern Detected (+55) • Unusual Source IP (+25)",
        automatedAction: "IP_BLOCKED (30m), REQUEST_REJECTED, ADMIN_NOTIFIED",
        status: "BLOCKED",
        isSimulated: true,
        telemetrySource: "SIMULATION_ADAPTER",
        createdAt: new Date(now - 190 * 60_000),
      },
    });

    await prisma.securityAlert.create({
      data: {
        eventId: ev3.id,
        alertCode: "ALT-SEED03",
        title: "SQL Injection Pattern Blocked [CRITICAL]",
        description: "Non-executing SQLi tautology pattern intercepted before database execution from 45.155.205.91.",
        severity: "CRITICAL",
        riskScore: 80,
        sourceIp: "45.155.205.91",
        targetAccount: "admin@institution.test",
        recommendedAction: "Keep source IP blocked and inspect WAF/Zod validation rules.",
        status: "ACKNOWLEDGED",
        isRead: true,
        isSimulated: true,
        acknowledgedById: admin.id,
        acknowledgedAt: new Date(now - 165 * 60_000),
        createdAt: new Date(now - 190 * 60_000),
      },
    });

    const ev4 = await prisma.securityEvent.create({
      data: {
        userId: stu1.id,
        targetEmail: stu1.email,
        eventType: "UNAUTHORIZED_ACCESS",
        sourceIp: "198.51.100.23",
        userAgent: "Mozilla/5.0 Chrome/131",
        endpoint: "/api/student/labs/LAB-SOC-04/access",
        riskScore: 50,
        severity: "HIGH",
        triggeredRulesJson: JSON.stringify([
          { id: "RULE-07", name: "Unauthorized Remote Lab Access", points: 30, detail: "Restricted vault access denied" },
          { id: "RULE-05", name: "Unusual / Suspicious Source IP", points: 20, detail: "External TEST-NET-2 host" },
        ]),
        detectionReason: "Unauthorized Remote Lab Access (+30) • Unusual Source IP (+20)",
        automatedAction: "REQUEST_REJECTED, ADMIN_NOTIFIED",
        status: "REJECTED",
        isSimulated: true,
        telemetrySource: "SIMULATION_ADAPTER",
        createdAt: new Date(now - 260 * 60_000),
      },
    });

    await prisma.securityAlert.create({
      data: {
        eventId: ev4.id,
        alertCode: "ALT-SEED04",
        title: "Unauthorized Remote Lab Access Attempt [HIGH]",
        description: "Student attempted to access restricted LAB-SOC-04 without approved RBAC grant.",
        severity: "HIGH",
        riskScore: 50,
        sourceIp: "198.51.100.23",
        targetUserId: stu1.id,
        targetAccount: stu1.email,
        recommendedAction: "Review pending remote access requests and verify role assignment.",
        status: "RESOLVED",
        isRead: true,
        isSimulated: true,
        acknowledgedById: admin.id,
        acknowledgedAt: new Date(now - 240 * 60_000),
        resolvedAt: new Date(now - 220 * 60_000),
        createdAt: new Date(now - 260 * 60_000),
      },
    });

    await prisma.securityEvent.createMany({
      data: [
        {
          userId: stu1.id,
          targetEmail: stu1.email,
          eventType: "LOGIN_SUCCESS",
          sourceIp: "10.14.22.108",
          endpoint: "/api/auth/login",
          riskScore: 0,
          severity: "LOW",
          triggeredRulesJson: "[]",
          detectionReason: "Normal authenticated session from campus subnet",
          automatedAction: "LOGGED",
          status: "ALLOWED",
          isSimulated: false,
          telemetrySource: "APPLICATION_IDS",
          createdAt: new Date(now - 15 * 60_000),
        },
        {
          userId: stu2.id,
          targetEmail: stu2.email,
          eventType: "LOGIN_SUCCESS",
          sourceIp: "10.14.22.112",
          endpoint: "/api/auth/login",
          riskScore: 0,
          severity: "LOW",
          triggeredRulesJson: "[]",
          detectionReason: "Normal authenticated session from recognized IP",
          automatedAction: "LOGGED",
          status: "ALLOWED",
          isSimulated: false,
          telemetrySource: "APPLICATION_IDS",
          createdAt: new Date(now - 40 * 60_000),
        },
        {
          userId: stu1.id,
          targetEmail: stu1.email,
          eventType: "SUSPICIOUS_IP",
          sourceIp: "192.0.2.15",
          endpoint: "/api/auth/login",
          riskScore: 25,
          severity: "MEDIUM",
          triggeredRulesJson: JSON.stringify([{ id: "RULE-05", name: "Unusual / Suspicious Source IP", points: 20, detail: "External VPN gateway" }]),
          detectionReason: "Unusual / Suspicious Source IP (+20) • Single Failed Login (+5)",
          automatedAction: "ADMIN_NOTIFIED",
          status: "DETECTED",
          isSimulated: true,
          telemetrySource: "SIMULATION_ADAPTER",
          createdAt: new Date(now - 340 * 60_000),
        },
      ],
    });

    await prisma.attackSimulation.create({
      data: {
        simulationType: "BRUTE_FORCE",
        name: "Seeded Brute-Force Demo Run",
        targetUserId: stu3.id,
        targetAccount: stu3.email,
        simulatedIp: "203.0.113.77",
        attemptCount: 6,
        requestResult: "6/6 Rejected — IP Auto-Blocked",
        detectionStatus: "BLOCKED",
        riskScore: 85,
        severity: "CRITICAL",
        triggeredRulesJson: JSON.stringify(["RULE-02", "RULE-03", "RULE-05", "RULE-COMP"]),
        adminNotified: true,
        preventionAction: "IP_BLOCKED (30m), RATE_LIMITED, ADMIN_NOTIFIED",
        payloadPreview: "Predefined invalid password dictionary (synthetic)",
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        actorEmail: admin.email,
        action: "SYSTEM_SEED_INITIALIZED",
        entityType: "System",
        ipAddress: "127.0.0.1",
        detailsJson: JSON.stringify({ message: "Initial demonstration accounts, lab resources, and security telemetry seeded." }),
      },
    });
  }

  console.log("Seed complete.");
  console.log("Demo Admin:   admin@institution.test   / Admin@12345");
  console.log("Demo Student: student@institution.test / Student@12345");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
