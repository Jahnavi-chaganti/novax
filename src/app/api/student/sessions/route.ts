import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAuth } from "@/lib/security/rbac";

export async function GET() {
  const auth = await requireAuth(["STUDENT", "ADMIN"]);
  if (!auth.ok) return auth.response;

  const [sessions, loginHistory] = await Promise.all([
    prisma.session.findMany({
      where: { userId: auth.user.id },
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
    prisma.loginAttempt.findMany({
      where: { email: auth.user.email },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  return NextResponse.json({
    sessions: sessions.map((s) => ({
      id: s.id,
      ipAddress: s.ipAddress,
      deviceLabel: s.deviceLabel,
      tlsVersion: s.tlsVersion,
      riskScore: s.riskScore,
      isRevoked: s.isRevoked,
      revokedReason: s.revokedReason,
      lastActivityAt: s.lastActivityAt,
      expiresAt: s.expiresAt,
      createdAt: s.createdAt,
      isCurrent: s.id === auth.session.id,
    })),
    loginHistory,
  });
}
