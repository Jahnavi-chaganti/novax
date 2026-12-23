import prisma from "@/lib/db";
import { env } from "@/lib/env";
import { publishRealtimeEvent } from "@/lib/realtime/bus";
import { generateCode } from "@/lib/utils";
import { executePreventionActions } from "./prevention";
import { evaluateIdsRules } from "./rules";
import type { IdsEvaluationInput } from "./types";

/**
 * Centralized IDS/IPS Processing Pipeline:
 * 1. Correlates recent DB telemetry (failed logins, distinct IPs, frequency)
 * 2. Evaluates all 10 IDS detection rules & computes dynamic risk score (0-100)
 * 3. Executes backend IPS prevention actions (block IP, lock account, revoke sessions, rate limit)
 * 4. Persists SecurityEvent, SecurityAlert (if triggered), AuditLog
 * 5. Broadcasts real-time SSE notification to Admin SOC dashboard
 */
export async function processSecurityEvent(input: IdsEvaluationInput) {
  const windowStart = new Date(Date.now() - env.idsBruteForceWindowMinutes * 60 * 1000);

  // Gather live DB correlation context
  const [recentFailedForAccount, recentFailedForIp, recentAccountAttempts, recentEventsFromIp] =
    await Promise.all([
      input.recentFailedForAccount !== undefined
        ? Promise.resolve(input.recentFailedForAccount)
        : input.targetEmail
          ? prisma.loginAttempt.count({
              where: {
                email: input.targetEmail.toLowerCase(),
                success: false,
                createdAt: { gte: windowStart },
              },
            })
          : Promise.resolve(0),
      input.recentFailedForIp !== undefined
        ? Promise.resolve(input.recentFailedForIp)
        : prisma.loginAttempt.count({
            where: {
              ipAddress: input.sourceIp,
              success: false,
              createdAt: { gte: windowStart },
            },
          }),
      input.distinctIpsForAccount !== undefined
        ? Promise.resolve([])
        : input.targetEmail
          ? prisma.loginAttempt.findMany({
              where: {
                email: input.targetEmail.toLowerCase(),
                createdAt: { gte: windowStart },
              },
              select: { ipAddress: true },
              distinct: ["ipAddress"],
            })
          : Promise.resolve([]),
      input.recentRequestsFromIp !== undefined
        ? Promise.resolve(input.recentRequestsFromIp)
        : prisma.securityEvent.count({
            where: {
              sourceIp: input.sourceIp,
              createdAt: { gte: new Date(Date.now() - 60_000) },
            },
          }),
    ]);

  const distinctIpsForAccount =
    input.distinctIpsForAccount ?? Math.max(1, recentAccountAttempts.length);

  const evaluation = evaluateIdsRules({
    ...input,
    recentFailedForAccount,
    recentFailedForIp,
    distinctIpsForAccount,
    recentRequestsFromIp: recentEventsFromIp + 1,
  });

  // Execute IPS prevention
  const prevention = await executePreventionActions({
    userId: input.userId,
    targetEmail: input.targetEmail,
    sourceIp: input.sourceIp,
    eventType: input.eventType,
    isSimulated: input.isSimulated,
    evaluation,
  });

  const eventStatus =
    prevention.actionsTaken.some((a) => a.startsWith("IP_BLOCKED")) || input.eventType === "IP_BLOCKED"
      ? "BLOCKED"
      : prevention.actionsTaken.includes("REQUEST_REJECTED")
        ? "REJECTED"
        : prevention.actionsTaken.some((a) => a.startsWith("ACCOUNT_LOCKED") || a.startsWith("SESSIONS_REVOKED") || a === "RATE_LIMITED")
          ? "MITIGATED"
          : evaluation.shouldAlert
            ? "DETECTED"
            : "ALLOWED";

  // Persist SecurityEvent
  const securityEvent = await prisma.securityEvent.create({
    data: {
      userId: input.userId || null,
      targetEmail: input.targetEmail || null,
      eventType: input.eventType,
      sourceIp: input.sourceIp,
      userAgent: input.userAgent || null,
      endpoint: input.endpoint || null,
      httpMethod: input.httpMethod || "POST",
      riskScore: evaluation.riskScore,
      severity: evaluation.severity,
      triggeredRulesJson: JSON.stringify(evaluation.triggeredRules),
      detectionReason: evaluation.detectionReason,
      automatedAction: prevention.primaryAction,
      status: eventStatus,
      isSimulated: Boolean(input.isSimulated),
      telemetrySource: input.telemetrySource || (input.isSimulated ? "SIMULATION_ADAPTER" : "APPLICATION_IDS"),
      metadataJson: input.extraMetadata ? JSON.stringify(input.extraMetadata) : null,
    },
  });

  // Create SecurityAlert when threshold met
  let securityAlert = null;
  if (evaluation.shouldAlert) {
    securityAlert = await prisma.securityAlert.create({
      data: {
        eventId: securityEvent.id,
        alertCode: generateCode("ALT"),
        title: formatAlertTitle(input.eventType, evaluation.severity),
        description: `${evaluation.detectionReason}. Source IP: ${input.sourceIp}${input.targetEmail ? ` targeting ${input.targetEmail}` : ""}.`,
        severity: evaluation.severity,
        riskScore: evaluation.riskScore,
        sourceIp: input.sourceIp,
        targetUserId: input.userId || null,
        targetAccount: input.targetEmail || null,
        recommendedAction: evaluation.recommendedAction,
        status: "OPEN",
        isRead: false,
        isSimulated: Boolean(input.isSimulated),
      },
    });

    // Attach auto-created incident to alert
    if (prevention.incidentCreatedId) {
      await prisma.incidentReport.update({
        where: { id: prevention.incidentCreatedId },
        data: { alertId: securityAlert.id },
      });
    }
  }

  // Record audit log for significant events
  if (evaluation.shouldAlert || prevention.actionsTaken.some((a) => a !== "LOGGED")) {
    await prisma.auditLog.create({
      data: {
        actorId: input.userId || null,
        actorEmail: input.targetEmail || "SYSTEM_IDS",
        action: `IDS_${input.eventType}`,
        entityType: "SecurityEvent",
        entityId: securityEvent.id,
        ipAddress: input.sourceIp,
        detailsJson: JSON.stringify({
          riskScore: evaluation.riskScore,
          severity: evaluation.severity,
          actionsTaken: prevention.actionsTaken,
          isSimulated: Boolean(input.isSimulated),
        }),
      },
    });
  }

  // Broadcast live event over SSE bus
  publishRealtimeEvent({
    type: securityAlert ? "SECURITY_ALERT" : "SECURITY_EVENT",
    payload: {
      event: {
        id: securityEvent.id,
        eventType: securityEvent.eventType,
        sourceIp: securityEvent.sourceIp,
        targetEmail: securityEvent.targetEmail,
        severity: securityEvent.severity,
        riskScore: securityEvent.riskScore,
        detectionReason: securityEvent.detectionReason,
        automatedAction: securityEvent.automatedAction,
        status: securityEvent.status,
        isSimulated: securityEvent.isSimulated,
        telemetrySource: securityEvent.telemetrySource,
        createdAt: securityEvent.createdAt.toISOString(),
      },
      alert: securityAlert
        ? {
            id: securityAlert.id,
            alertCode: securityAlert.alertCode,
            title: securityAlert.title,
            description: securityAlert.description,
            severity: securityAlert.severity,
            riskScore: securityAlert.riskScore,
            sourceIp: securityAlert.sourceIp,
            targetAccount: securityAlert.targetAccount,
            recommendedAction: securityAlert.recommendedAction,
            status: securityAlert.status,
            isSimulated: securityAlert.isSimulated,
            createdAt: securityAlert.createdAt.toISOString(),
          }
        : null,
    },
    timestamp: new Date().toISOString(),
  });

  return {
    evaluation,
    prevention,
    securityEvent,
    securityAlert,
  };
}

function formatAlertTitle(eventType: string, severity: string): string {
  const labels: Record<string, string> = {
    CREDENTIAL_MISUSE: "Suspicious Credential Misuse Detected",
    BRUTE_FORCE: "Brute-Force Authentication Attack",
    SQLI_PATTERN: "SQL Injection Pattern Blocked",
    UNAUTHORIZED_ACCESS: "Unauthorized Remote Lab Access Attempt",
    SESSION_ANOMALY: "Invalid / Revoked Session Reuse",
    SUSPICIOUS_IP: "Suspicious Source IP Activity",
    RATE_LIMITED: "Rate Limit Triggered (Abnormal Velocity)",
    IP_BLOCKED: "Blocked IP Access Attempt",
    MULTI_SOURCE_IP: "Multiple Source IPs on Same Account",
    ABNORMAL_FREQUENCY: "Abnormal Request Frequency Burst",
    LOGIN_FAILURE: "Repeated Failed Login Activity",
    NETWORK_IDS: "Network IDS Metadata Alert",
  };
  return `${labels[eventType] || eventType.replace(/_/g, " ")} [${severity}]`;
}
