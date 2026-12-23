import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { verifyCsrfOrigin } from "@/lib/security/csrf";
import { requireAuth } from "@/lib/security/rbac";
import { safeJsonParse } from "@/lib/utils";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrf = verifyCsrfOrigin(request);
  if (!csrf.ok) return csrf.response;

  const auth = await requireAuth(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: { status?: "APPROVED" | "DENIED" | "REVOKED"; reviewNote?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  if (!body.status || !["APPROVED", "DENIED", "REVOKED"].includes(body.status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const reqRow = await prisma.remoteAccessRequest.findUnique({
    where: { id },
    include: { student: { include: { studentProfile: true } }, labResource: true },
  });
  if (!reqRow) {
    return NextResponse.json({ error: "Access request not found" }, { status: 404 });
  }

  const updated = await prisma.remoteAccessRequest.update({
    where: { id },
    data: {
      status: body.status,
      reviewedById: auth.user.id,
      reviewNote: body.reviewNote || null,
      reviewedAt: new Date(),
      expiresAt:
        body.status === "APPROVED"
          ? new Date(Date.now() + reqRow.durationHours * 3600_000)
          : null,
    },
  });

  if (body.status === "APPROVED" && reqRow.student.studentProfile) {
    const allowed = safeJsonParse<string[]>(reqRow.student.studentProfile.allowedLabIdsJson, []);
    if (!allowed.includes(reqRow.labResourceId)) {
      allowed.push(reqRow.labResourceId);
      await prisma.studentProfile.update({
        where: { userId: reqRow.studentId },
        data: { remoteAccessEnabled: true, allowedLabIdsJson: JSON.stringify(allowed) },
      });
    }
  }

  await prisma.auditLog.create({
    data: {
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: `REMOTE_ACCESS_${body.status}`,
      entityType: "RemoteAccessRequest",
      entityId: id,
      detailsJson: JSON.stringify({
        studentEmail: reqRow.student.email,
        labCode: reqRow.labResource.code,
      }),
    },
  });

  return NextResponse.json({ request: updated });
}
