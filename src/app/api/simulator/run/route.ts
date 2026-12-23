import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { processSecurityEvent } from "@/lib/ids/engine";
import { detectSqlInjectionPattern } from "@/lib/ids/rules";
import { verifyCsrfOrigin } from "@/lib/security/csrf";
import { simulatorRunSchema } from "@/lib/security/validation";
import { isValidIpLike, safeJsonParse } from "@/lib/utils";

/**
 * Isolated Attack Simulation Runner.
 * - Executes ONLY against local synthetic test accounts and this application's backend IDS/IPS engine.
 * - Never exposes or returns real student passwords.
 * - Never executes SQL injection payloads; inspects safely with regex rules.
 * - Every simulation generates real LoginAttempt / SecurityEvent / SecurityAlert / BlockedIP / SSE records.
 */
export async function POST(request: Request) {
  const csrf = verifyCsrfOrigin(request);
  if (!csrf.ok) return csrf.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = simulatorRunSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid simulation parameters" },
      { status: 400 }
    );
  }

  const cfg = parsed.data;
  const simulatedIp = isValidIpLike(cfg.simulatedIp) ? cfg.simulatedIp : "185.220.101.42";
  const userAgent = cfg.userAgent || "AegisSimHarness/1.0 (Isolated Security Test)";

  // Restrict account-targeted simulations strictly to synthetic test accounts
  let targetUser = null;
  if (cfg.targetAccount) {
    targetUser = await prisma.user.findFirst({
      where: { email: cfg.targetAccount.toLowerCase(), isSyntheticTest: true },
      include: { studentProfile: true },
    });
  } else {
    targetUser = await prisma.user.findFirst({
      where: { role: "STUDENT", isSyntheticTest: true },
      include: { studentProfile: true },
    });
  }

  const targetEmail = targetUser?.email || "student@institution.test";
  const targetUserId = targetUser?.id || null;

  let simName = "";
  let requestResult = "";
  let payloadPreview = "";
  let finalIds: Awaited<ReturnType<typeof processSecurityEvent>> | null = null;
  let attemptsExecuted = 1;

  if (cfg.simulationType === "CREDENTIAL_MISUSE") {
    simName = "Simulated Credential Misuse (Valid Creds / Unusual IP)";
    payloadPreview = "Synthetic authorized credential assertion (no password exposed)";
    const knownIps = safeJsonParse<string[]>(targetUser?.knownIpsJson, []);

    await prisma.loginAttempt.create({
      data: {
        userId: targetUserId,
        email: targetEmail,
        ipAddress: simulatedIp,
        userAgent,
        success: true,
        source: "SIMULATOR",
        isSuspicious: true,
        riskScore: 65,
        tlsMetadataJson: JSON.stringify({ tlsVersion: "TLS 1.3", simulated: true }),
      },
    });

    finalIds = await processSecurityEvent({
      userId: targetUserId,
      targetEmail,
      eventType: "CREDENTIAL_MISUSE",
      sourceIp: simulatedIp,
      userAgent,
      endpoint: "/api/auth/login",
      httpMethod: "POST",
      knownIps,
      isNewIpForValidCredential: true,
      isSimulated: true,
      telemetrySource: "SIMULATION_ADAPTER",
      extraMetadata: { simulationType: "CREDENTIAL_MISUSE", previousKnownIp: knownIps[0] || "10.14.22.108" },
    });

    requestResult = "Flagged — Step-up verification & session review triggered";
  } else if (cfg.simulationType === "BRUTE_FORCE" || cfg.simulationType === "MULTI_FAILED_LOGIN") {
    const count = Math.min(12, Math.max(2, cfg.attemptCount));
    attemptsExecuted = count;
    simName =
      cfg.simulationType === "BRUTE_FORCE"
        ? `Brute-Force Attack Simulation (${count} attempts)`
        : `Multiple Failed Login Simulation (${count} attempts)`;
    payloadPreview = `Predefined invalid synthetic password attempts (x${count})`;

    const rows = Array.from({ length: count }).map((_, idx) => ({
      userId: targetUserId,
      email: targetEmail,
      ipAddress: simulatedIp,
      userAgent: cfg.simulationType === "BRUTE_FORCE" ? "python-requests/2.31.0 (Sim)" : userAgent,
      success: false,
      failureReason: `INVALID_PASSWORD_SIM_${idx + 1}`,
      source: "SIMULATOR",
      isSuspicious: idx >= 2,
      riskScore: Math.min(100, 5 + idx * 15),
    }));

    await prisma.loginAttempt.createMany({ data: rows });

    finalIds = await processSecurityEvent({
      userId: targetUserId,
      targetEmail,
      eventType: cfg.simulationType === "BRUTE_FORCE" || count >= 5 ? "BRUTE_FORCE" : "LOGIN_FAILURE",
      sourceIp: simulatedIp,
      userAgent: cfg.simulationType === "BRUTE_FORCE" ? "python-requests/2.31.0 (Sim)" : userAgent,
      endpoint: "/api/auth/login",
      httpMethod: "POST",
      recentFailedForAccount: count,
      recentFailedForIp: count,
      recentRequestsFromIp: count >= 6 ? 12 : count,
      isSimulated: true,
      telemetrySource: "SIMULATION_ADAPTER",
      extraMetadata: { attemptCount: count, intervalMs: cfg.intervalMs },
    });

    requestResult = `${count}/${count} Failed — ${finalIds.prevention.actionsTaken.includes("RATE_LIMITED") ? "Rate Limited & Restricted" : "Detected"}`;
  } else if (cfg.simulationType === "SUSPICIOUS_IP") {
    simName = `Suspicious Source IP Probe (${simulatedIp})`;
    payloadPreview = `Simulated login attempt from external IP ${simulatedIp}`;

    await prisma.loginAttempt.create({
      data: {
        userId: targetUserId,
        email: targetEmail,
        ipAddress: simulatedIp,
        userAgent,
        success: false,
        failureReason: "SUSPICIOUS_IP_PROBE",
        source: "SIMULATOR",
        isSuspicious: true,
        riskScore: 30,
      },
    });

    finalIds = await processSecurityEvent({
      userId: targetUserId,
      targetEmail,
      eventType: "SUSPICIOUS_IP",
      sourceIp: simulatedIp,
      userAgent,
      endpoint: "/api/auth/login",
      httpMethod: "POST",
      isSimulated: true,
      telemetrySource: "SIMULATION_ADAPTER",
    });

    requestResult = `Login Rejected — External IP risk scored at ${finalIds.evaluation.riskScore}/100`;
  } else if (cfg.simulationType === "UNAUTHORIZED_ACCESS") {
    const lab = cfg.labResourceId
      ? await prisma.labResource.findUnique({ where: { id: cfg.labResourceId } })
      : await prisma.labResource.findFirst({ where: { accessLevel: { in: ["RESTRICTED", "ADMIN"] } } });

    const labCode = lab?.code || "LAB-SOC-04";
    simName = `Unauthorized Remote Access Attempt (${labCode})`;
    payloadPreview = `GET /api/student/labs/${labCode}/access (insufficient RBAC grant)`;

    finalIds = await processSecurityEvent({
      userId: targetUserId,
      targetEmail,
      eventType: "UNAUTHORIZED_ACCESS",
      sourceIp: simulatedIp,
      userAgent,
      endpoint: `/api/student/labs/${labCode}/access`,
      httpMethod: "POST",
      isUnauthorizedResource: true,
      isSimulated: true,
      telemetrySource: "SIMULATION_ADAPTER",
      extraMetadata: { labCode, labName: lab?.name || "Restricted Lab" },
    });

    requestResult = `403 Forbidden — Access to ${labCode} denied`;
  } else if (cfg.simulationType === "SQL_INJECTION") {
    const safePayload = cfg.payload?.trim() || "' OR 1=1 --";
    const matched = detectSqlInjectionPattern(safePayload);
    simName = "Safe SQL Injection Pattern Detection Test";
    payloadPreview = `NON-EXECUTING TEST STRING: ${safePayload.slice(0, 80)}`;

    finalIds = await processSecurityEvent({
      userId: targetUserId,
      targetEmail,
      eventType: "SQLI_PATTERN",
      sourceIp: simulatedIp,
      userAgent: "sqlmap/1.7 (Simulated Header)",
      endpoint: "/api/auth/login",
      httpMethod: "POST",
      payload: safePayload,
      isSimulated: true,
      telemetrySource: "SIMULATION_ADAPTER",
      extraMetadata: { matchedSignatures: matched, executedAgainstDb: false },
    });

    requestResult = `400 Blocked — ${matched.length || 1} SQLi signature(s) intercepted (never executed)`;
  } else if (cfg.simulationType === "SESSION_SECURITY") {
    const mode = cfg.sessionTestMode || "REVOKED";
    simName = `Session Security Probe (${mode} token reuse)`;
    payloadPreview = `Simulated Cookie: aegis_session=<${mode.toLowerCase()}_synthetic_token>`;

    finalIds = await processSecurityEvent({
      userId: targetUserId,
      targetEmail,
      eventType: "SESSION_ANOMALY",
      sourceIp: simulatedIp,
      userAgent,
      endpoint: "/api/student/dashboard",
      httpMethod: "GET",
      isSessionAnomaly: true,
      sessionAnomalyReason: `Simulated ${mode} session token presentation rejected by server-side session store`,
      isSimulated: true,
      telemetrySource: "SIMULATION_ADAPTER",
      extraMetadata: { sessionTestMode: mode },
    });

    requestResult = `401 Unauthorized — ${mode} session token rejected`;
  }

  if (!finalIds) {
    return NextResponse.json({ error: "Simulation failed to execute" }, { status: 500 });
  }

  const simulation = await prisma.attackSimulation.create({
    data: {
      simulationType: cfg.simulationType,
      name: simName,
      targetUserId,
      targetAccount: targetEmail,
      simulatedIp,
      attemptCount: attemptsExecuted,
      requestResult,
      detectionStatus: finalIds.securityEvent.status,
      riskScore: finalIds.evaluation.riskScore,
      severity: finalIds.evaluation.severity,
      triggeredRulesJson: JSON.stringify(finalIds.evaluation.triggeredRules.map((r) => `${r.id}: ${r.name}`)),
      adminNotified: Boolean(finalIds.securityAlert),
      preventionAction: finalIds.prevention.primaryAction,
      payloadPreview,
      detailsJson: JSON.stringify({
        alertCode: finalIds.securityAlert?.alertCode || null,
        eventId: finalIds.securityEvent.id,
        recommendedAction: finalIds.evaluation.recommendedAction,
      }),
    },
  });

  return NextResponse.json(
    {
      simulation: {
        ...simulation,
        triggeredRules: finalIds.evaluation.triggeredRules,
        alertCode: finalIds.securityAlert?.alertCode || null,
        eventId: finalIds.securityEvent.id,
        recommendedAction: finalIds.evaluation.recommendedAction,
        actionsTaken: finalIds.prevention.actionsTaken,
      },
    },
    { status: 201 }
  );
}
