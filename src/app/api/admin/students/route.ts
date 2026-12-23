import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAuth } from "@/lib/security/rbac";

export async function GET(request: Request) {
  const auth = await requireAuth(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search")?.trim();
  const status = searchParams.get("status");

  const where: Record<string, unknown> = { role: "STUDENT" };
  if (status && status !== "ALL") where.status = status;
  if (search) {
    where.OR = [
      { email: { contains: search } },
      { studentProfile: { fullName: { contains: search } } },
      { studentProfile: { studentId: { contains: search } } },
      { studentProfile: { department: { contains: search } } },
    ];
  }

  const now = new Date();
  const students = await prisma.user.findMany({
    where,
    include: {
      studentProfile: true,
      sessions: {
        where: { isRevoked: false, expiresAt: { gt: now } },
        select: { id: true, ipAddress: true, deviceLabel: true, riskScore: true, lastActivityAt: true },
      },
      loginAttempts: {
        orderBy: { createdAt: "desc" },
        take: 10,
      },
      securityAlerts: {
        where: { status: "OPEN" },
        select: { id: true, severity: true, alertCode: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({
    students: students.map((s) => ({
      id: s.id,
      email: s.email,
      status: s.status,
      isSyntheticTest: s.isSyntheticTest,
      failedLoginCount: s.failedLoginCount,
      lockedUntil: s.lockedUntil,
      lastLoginAt: s.lastLoginAt,
      lastLoginIp: s.lastLoginIp,
      mfaRequired: s.mfaRequired,
      createdAt: s.createdAt,
      studentProfile: s.studentProfile,
      activeSessions: s.sessions,
      recentLogins: s.loginAttempts,
      openAlertsCount: s.securityAlerts.length,
    })),
  });
}
