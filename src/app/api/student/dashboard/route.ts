import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAuth, sanitizeUser } from "@/lib/security/rbac";
import { safeJsonParse } from "@/lib/utils";

export async function GET() {
  const auth = await requireAuth(["STUDENT", "ADMIN"]);
  if (!auth.ok) return auth.response;

  const userId = auth.user.id;
  const now = new Date();

  const [sessions, loginHistory, labs, accessRequests, recentEvents] = await Promise.all([
    prisma.session.findMany({
      where: { userId, isRevoked: false, expiresAt: { gt: now } },
      orderBy: { lastActivityAt: "desc" },
    }),
    prisma.loginAttempt.findMany({
      where: { email: auth.user.email },
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
    prisma.labResource.findMany({ orderBy: { code: "asc" } }),
    prisma.remoteAccessRequest.findMany({
      where: { studentId: userId },
      include: { labResource: true },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.securityEvent.findMany({
      where: { OR: [{ userId }, { targetEmail: auth.user.email }] },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
  ]);

  const allowedLabIds = safeJsonParse<string[]>(
    auth.user.studentProfile?.allowedLabIdsJson,
    []
  );

  const enrichedLabs = labs.map((lab) => ({
    ...lab,
    authorized:
      auth.user.role === "ADMIN" ||
      (auth.user.studentProfile?.remoteAccessEnabled && allowedLabIds.includes(lab.id)) ||
      accessRequests.some(
        (r) =>
          r.labResourceId === lab.id &&
          r.status === "APPROVED" &&
          (!r.expiresAt || r.expiresAt.getTime() > Date.now())
      ),
  }));

  return NextResponse.json({
    user: sanitizeUser(auth.user),
    currentSessionId: auth.session.id,
    activeSessions: sessions.map((s) => ({
      id: s.id,
      ipAddress: s.ipAddress,
      deviceLabel: s.deviceLabel,
      tlsVersion: s.tlsVersion,
      riskScore: s.riskScore,
      lastActivityAt: s.lastActivityAt,
      expiresAt: s.expiresAt,
      createdAt: s.createdAt,
      isCurrent: s.id === auth.session.id,
    })),
    loginHistory,
    labs: enrichedLabs,
    accessRequests,
    recentActivity: recentEvents.map((e) => ({
      id: e.id,
      eventType: e.eventType,
      sourceIp: e.sourceIp,
      severity: e.severity,
      riskScore: e.riskScore,
      status: e.status,
      detectionReason: e.detectionReason,
      isSimulated: e.isSimulated,
      createdAt: e.createdAt,
    })),
  });
}
