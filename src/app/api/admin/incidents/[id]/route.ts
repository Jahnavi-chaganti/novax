import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { publishRealtimeEvent } from "@/lib/realtime/bus";
import { verifyCsrfOrigin } from "@/lib/security/csrf";
import { requireAuth } from "@/lib/security/rbac";
import { incidentUpdateSchema } from "@/lib/security/validation";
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
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = incidentUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid incident update" }, { status: 400 });
  }

  const existing = await prisma.incidentReport.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Incident not found" }, { status: 404 });
  }

  const notes = safeJsonParse<Array<{ author: string; note: string; timestamp: string }>>(
    existing.investigationNotes,
    []
  );
  if (parsed.data.note) {
    notes.push({
      author: auth.user.adminProfile?.fullName || auth.user.email,
      note: parsed.data.note,
      timestamp: new Date().toISOString(),
    });
  }

  const nextStatus = parsed.data.status || existing.status;
  const updated = await prisma.incidentReport.update({
    where: { id },
    data: {
      status: nextStatus,
      assignedToId: existing.assignedToId || auth.user.id,
      investigationNotes: JSON.stringify(notes),
      ...(parsed.data.resolutionSummary !== undefined
        ? { resolutionSummary: parsed.data.resolutionSummary }
        : {}),
      ...(nextStatus === "RESOLVED" ? { resolvedAt: new Date() } : {}),
    },
  });

  if (existing.alertId && (nextStatus === "ACKNOWLEDGED" || nextStatus === "RESOLVED")) {
    await prisma.securityAlert.update({
      where: { id: existing.alertId },
      data: {
        status: nextStatus,
        isRead: true,
        acknowledgedById: auth.user.id,
        acknowledgedAt: new Date(),
        ...(nextStatus === "RESOLVED" ? { resolvedAt: new Date() } : {}),
      },
    });
  }

  await prisma.auditLog.create({
    data: {
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: `INCIDENT_${nextStatus}`,
      entityType: "IncidentReport",
      entityId: id,
      ipAddress: existing.sourceIp,
      detailsJson: JSON.stringify({ addedNote: Boolean(parsed.data.note) }),
    },
  });

  publishRealtimeEvent({
    type: "INCIDENT_UPDATED",
    payload: { id: updated.id, status: updated.status, incidentCode: updated.incidentCode },
    timestamp: new Date().toISOString(),
  });

  return NextResponse.json({
    incident: { ...updated, notes },
  });
}
