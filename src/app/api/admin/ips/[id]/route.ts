import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { publishRealtimeEvent } from "@/lib/realtime/bus";
import { verifyCsrfOrigin } from "@/lib/security/csrf";
import { requireAuth } from "@/lib/security/rbac";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrf = verifyCsrfOrigin(request);
  if (!csrf.ok) return csrf.response;

  const auth = await requireAuth(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const existing = await prisma.blockedIP.findFirst({
    where: { OR: [{ id }, { ipAddress: id }] },
  });

  if (!existing) {
    return NextResponse.json({ error: "Blocked IP record not found" }, { status: 404 });
  }

  const updated = await prisma.blockedIP.update({
    where: { id: existing.id },
    data: { isActive: false, unblockedAt: new Date() },
  });

  await prisma.auditLog.create({
    data: {
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: "IP_UNBLOCKED",
      entityType: "BlockedIP",
      entityId: updated.id,
      ipAddress: updated.ipAddress,
    },
  });

  publishRealtimeEvent({
    type: "IP_UNBLOCKED",
    payload: { ipAddress: updated.ipAddress },
    timestamp: new Date().toISOString(),
  });

  return NextResponse.json({ ok: true, record: updated });
}
