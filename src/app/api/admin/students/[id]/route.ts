import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { verifyCsrfOrigin } from "@/lib/security/csrf";
import { requireAuth } from "@/lib/security/rbac";
import { revokeAllUserSessions } from "@/lib/security/session";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrf = verifyCsrfOrigin(request);
  if (!csrf.ok) return csrf.response;

  const auth = await requireAuth(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: { action?: string; remoteAccessEnabled?: boolean };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { id },
    include: { studentProfile: true },
  });
  if (!user || user.role !== "STUDENT") {
    return NextResponse.json({ error: "Student account not found" }, { status: 404 });
  }

  let message = "Account updated.";
  if (body.action === "SUSPEND") {
    await prisma.user.update({ where: { id }, data: { status: "SUSPENDED" } });
    await revokeAllUserSessions(id, `Account suspended by ${auth.user.email}`);
    message = "Student account suspended and all active sessions revoked.";
  } else if (body.action === "REACTIVATE") {
    await prisma.user.update({
      where: { id },
      data: { status: "ACTIVE", lockedUntil: null, failedLoginCount: 0, mfaRequired: false },
    });
    message = "Student account reactivated.";
  } else if (body.action === "TERMINATE_SESSIONS") {
    const res = await revokeAllUserSessions(id, `Admin session termination by ${auth.user.email}`);
    message = `Terminated ${res.count} active session(s).`;
  } else if (body.action === "TOGGLE_REMOTE_ACCESS" && user.studentProfile) {
    await prisma.studentProfile.update({
      where: { userId: id },
      data: { remoteAccessEnabled: Boolean(body.remoteAccessEnabled) },
    });
    message = `Remote lab access ${body.remoteAccessEnabled ? "enabled" : "disabled"}.`;
  } else {
    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  }

  await prisma.auditLog.create({
    data: {
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: `ADMIN_STUDENT_${body.action}`,
      entityType: "User",
      entityId: id,
      detailsJson: JSON.stringify({ targetEmail: user.email }),
    },
  });

  return NextResponse.json({ ok: true, message });
}
