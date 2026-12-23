import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getActiveDbLabel, env } from "@/lib/env";
import { requireAuth } from "@/lib/security/rbac";
import { safeJsonParse } from "@/lib/utils";

export async function GET() {
  const auth = await requireAuth(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const now = new Date();

  const [
    totalStudents,
    totalLoginAttempts,
    successfulLogins,
    failedLogins,
    suspiciousActivities,
    blockedIpsCount,
    activeSessionsCount,
    criticalIncidents,
    unreadAlerts,
    pendingAccessRequests,
    recentEvents,
    recentAlerts,
    openIncidents,
  ] = await Promise.all([
    prisma.user.count({ where: { role: "STUDENT" } }),
    prisma.loginAttempt.count(),
    prisma.loginAttempt.count({ where: { success: true } }),
    prisma.loginAttempt.count({ where: { success: false } }),
    prisma.securityEvent.count({ where: { riskScore: { gte: 20 } } }),
    prisma.blockedIP.count({
      where: {
        isActive: true,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
    }),
    prisma.session.count({ where: { isRevoked: false, expiresAt: { gt: now } } }),
    prisma.incidentReport.count({
      where: { severity: "CRITICAL", status: { not: "RESOLVED" } },
    }),
    prisma.securityAlert.count({ where: { isRead: false } }),
    prisma.remoteAccessRequest.count({ where: { status: "PENDING" } }),
    prisma.securityEvent.findMany({ orderBy: { createdAt: "desc" }, take: 15 }),
    prisma.securityAlert.findMany({ orderBy: { createdAt: "desc" }, take: 10 }),
    prisma.incidentReport.count({ where: { status: { not: "RESOLVED" } } }),
  ]);

  return NextResponse.json({
    metrics: {
      totalStudents,
      totalLoginAttempts,
      successfulLogins,
      failedLogins,
      suspiciousActivities,
      blockedIpsCount,
      activeSessionsCount,
      criticalIncidents,
      unreadAlerts,
      pendingAccessRequests,
      openIncidents,
    },
    system: {
      database: getActiveDbLabel(),
      dbProvider: env.dbProvider,
      networkIdsMode: env.networkIdsMode,
      isSimulatedIds: env.networkIdsMode === "SIMULATION",
    },
    recentEvents: recentEvents.map((e) => ({
      ...e,
      triggeredRules: safeJsonParse(e.triggeredRulesJson, []),
    })),
    recentAlerts,
  });
}
