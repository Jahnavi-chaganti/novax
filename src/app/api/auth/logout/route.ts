import { NextResponse } from "next/server";
import { verifyCsrfOrigin } from "@/lib/security/csrf";
import {
  clearSessionCookie,
  getCurrentSession,
  revokeSessionById,
} from "@/lib/security/session";
import prisma from "@/lib/db";

export async function POST(request: Request) {
  const csrf = verifyCsrfOrigin(request);
  if (!csrf.ok) return csrf.response;

  const current = await getCurrentSession();
  if (current.valid) {
    await revokeSessionById(current.session.id, "USER_LOGOUT");
    await prisma.auditLog.create({
      data: {
        actorId: current.user.id,
        actorEmail: current.user.email,
        action: "USER_LOGOUT",
        entityType: "Session",
        entityId: current.session.id,
        ipAddress: current.session.ipAddress,
      },
    });
  }

  await clearSessionCookie();
  return NextResponse.json({ ok: true, message: "Signed out and session revoked." });
}
