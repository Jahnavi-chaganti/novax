import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { verifyCsrfOrigin } from "@/lib/security/csrf";
import { requireAuth } from "@/lib/security/rbac";
import { revokeSessionById } from "@/lib/security/session";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrf = verifyCsrfOrigin(request);
  if (!csrf.ok) return csrf.response;

  const auth = await requireAuth(["STUDENT", "ADMIN"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const session = await prisma.session.findUnique({ where: { id } });
  if (!session) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  if (session.userId !== auth.user.id && auth.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await revokeSessionById(
    id,
    auth.user.role === "ADMIN" && session.userId !== auth.user.id
      ? `Revoked by admin ${auth.user.email}`
      : "Terminated by user"
  );

  await prisma.auditLog.create({
    data: {
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: "SESSION_REVOKED",
      entityType: "Session",
      entityId: id,
      ipAddress: session.ipAddress,
    },
  });

  return NextResponse.json({ ok: true, revokedId: id });
}
