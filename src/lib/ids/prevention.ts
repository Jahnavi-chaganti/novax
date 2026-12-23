import prisma from "@/lib/db";
import { env } from "@/lib/env";
import { classifyIp } from "@/lib/security/ip-intel";
import { revokeAllUserSessions } from "@/lib/security/session";
import { generateCode } from "@/lib/utils";
import type { IdsEvaluationResult } from "./types";

export interface PreventionContext {
  userId?: string | null;
  targetEmail?: string | null;
  sourceIp: string;
  eventType: string;
  isSimulated?: boolean;
  evaluation: IdsEvaluationResult;
}

export async function executePreventionActions(ctx: PreventionContext): Promise<{
  actionsTaken: string[];
  primaryAction: string;
  blockedIpRecordId?: string;
  incidentCreatedId?: string;
}> {
  const actions: string[] = [];
  let blockedIpRecordId: string | undefined;
  let incidentCreatedId: string | undefined;
  const ipIntel = classifyIp(ctx.sourceIp);

  // 1. Temporary IP block
  if (ctx.evaluation.shouldBlockIp && ctx.sourceIp && ctx.sourceIp !== "127.0.0.1" && ctx.sourceIp !== "::1") {
    const expiresAt = new Date(Date.now() + env.idsIpBlockDurationMinutes * 60 * 1000);
    const blocked = await prisma.blockedIP.upsert({
      where: { ipAddress: ctx.sourceIp },
      update: {
        isActive: true,
        severity: ctx.evaluation.severity,
        reason: `Auto-blocked by IPS: ${ctx.evaluation.detectionReason.slice(0, 200)}`,
        reputation: ipIntel.reputation === "CLEAN" ? "SUSPICIOUS" : ipIntel.reputation,
        country: ipIntel.country,
        city: ipIntel.city,
        isp: ipIntel.isp,
        failedAttempts: { increment: 1 },
        isSimulated: Boolean(ctx.isSimulated),
        blockedBy: "IPS_AUTO",
        blockedAt: new Date(),
        expiresAt,
        unblockedAt: null,
      },
      create: {
        ipAddress: ctx.sourceIp,
        reason: `Auto-blocked by IPS: ${ctx.evaluation.detectionReason.slice(0, 200)}`,
        severity: ctx.evaluation.severity,
        reputation: ipIntel.reputation === "CLEAN" ? "SUSPICIOUS" : ipIntel.reputation,
        country: ipIntel.country,
        city: ipIntel.city,
        isp: ipIntel.isp,
        failedAttempts: 1,
        isActive: true,
        isSimulated: Boolean(ctx.isSimulated),
        blockedBy: "IPS_AUTO",
        expiresAt,
      },
    });
    blockedIpRecordId = blocked.id;
    actions.push(`IP_BLOCKED (${env.idsIpBlockDurationMinutes}m)`);
  }

  // 2. Temporary account lockout
  if (ctx.evaluation.shouldLockAccount && ctx.userId) {
    const lockedUntil = new Date(Date.now() + env.idsLockoutDurationMinutes * 60 * 1000);
    await prisma.user.update({
      where: { id: ctx.userId },
      data: {
        status: "LOCKED",
        lockedUntil,
      },
    });
    actions.push(`ACCOUNT_LOCKED (${env.idsLockoutDurationMinutes}m)`);
  }

  // 3. Require step-up verification flag
  if (ctx.evaluation.shouldRequireMfa && ctx.userId) {
    await prisma.user.update({
      where: { id: ctx.userId },
      data: { mfaRequired: true },
    });
    actions.push("STEP_UP_VERIFICATION_REQUIRED");
  }

  // 4. Revoke active sessions for severe compromise indicators
  if (ctx.evaluation.shouldRevokeSessions && ctx.userId) {
    const revoked = await revokeAllUserSessions(
      ctx.userId,
      `IPS auto-revocation: ${ctx.eventType} (risk ${ctx.evaluation.riskScore})`
    );
    if (revoked.count > 0) {
      actions.push(`SESSIONS_REVOKED (${revoked.count})`);
    }
  }

  // 5. Rate limiting
  if (ctx.evaluation.shouldRateLimit) {
    actions.push("RATE_LIMITED");
  }

  // 6. Unauthorized / SQLi request rejection
  if (ctx.eventType === "UNAUTHORIZED_ACCESS" || ctx.eventType === "SQLI_PATTERN") {
    actions.push("REQUEST_REJECTED");
  }

  // 7. Update student security score gently when high-risk activity occurs
  if (ctx.userId && ctx.evaluation.riskScore >= 40) {
    const profile = await prisma.studentProfile.findUnique({ where: { userId: ctx.userId } });
    if (profile) {
      const penalty = ctx.evaluation.severity === "CRITICAL" ? 12 : 6;
      await prisma.studentProfile.update({
        where: { userId: ctx.userId },
        data: { securityScore: Math.max(20, profile.securityScore - penalty) },
      });
    }
  }

  // 8. Auto-create incident draft for CRITICAL alerts
  if (ctx.evaluation.severity === "CRITICAL") {
    const inc = await prisma.incidentReport.create({
      data: {
        incidentCode: generateCode("INC"),
        title: `${ctx.eventType.replace(/_/g, " ")} — ${ctx.sourceIp}`,
        summary: `${ctx.evaluation.detectionReason}. Automated response: ${actions.join(", ") || "ADMIN_NOTIFIED"}.`,
        severity: "CRITICAL",
        status: "OPEN",
        sourceIp: ctx.sourceIp,
        targetAccount: ctx.targetEmail || null,
        riskScore: ctx.evaluation.riskScore,
        isSimulated: Boolean(ctx.isSimulated),
        investigationNotes: JSON.stringify([
          {
            author: "Aegis IPS Engine",
            note: `Auto-escalated CRITICAL event (score ${ctx.evaluation.riskScore}/100). Actions: ${actions.join(", ") || "Logged & alerted"}.`,
            timestamp: new Date().toISOString(),
          },
        ]),
      },
    });
    incidentCreatedId = inc.id;
    actions.push("INCIDENT_OPENED");
  }

  if (actions.length === 0) {
    actions.push(ctx.evaluation.shouldAlert ? "ADMIN_NOTIFIED" : "LOGGED");
  } else {
    actions.push("ADMIN_NOTIFIED");
  }

  return {
    actionsTaken: actions,
    primaryAction: actions.join(", "),
    blockedIpRecordId,
    incidentCreatedId,
  };
}

export async function isIpCurrentlyBlocked(ipAddress: string): Promise<{
  blocked: boolean;
  record?: { id: string; reason: string; expiresAt: Date | null };
}> {
  if (!ipAddress) return { blocked: false };
  const record = await prisma.blockedIP.findUnique({
    where: { ipAddress },
  });
  if (!record || !record.isActive) return { blocked: false };

  // Auto-expire temporary blocks
  if (record.expiresAt && record.expiresAt.getTime() <= Date.now()) {
    await prisma.blockedIP.update({
      where: { id: record.id },
      data: { isActive: false, unblockedAt: new Date() },
    });
    return { blocked: false };
  }

  return {
    blocked: true,
    record: { id: record.id, reason: record.reason, expiresAt: record.expiresAt },
  };
}
