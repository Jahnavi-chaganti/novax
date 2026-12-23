import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { verifyCsrfOrigin } from "@/lib/security/csrf";
import { requireAuth } from "@/lib/security/rbac";
import { alertUpdateSchema } from "@/lib/security/validation";
import { generateCode } from "@/lib/utils";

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

  const parsed = alertUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid alert update" }, { status: 400 });
  }

  const existing = await prisma.securityAlert.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Alert not found" }, { status: 404 });
  }

  const data: Record<string, unknown> = {};
  if (parsed.data.isRead !== undefined) data.isRead = parsed.data.isRead;
  if (parsed.data.status) {
    data.status = parsed.data.status;
    data.isRead = true;
    if (parsed.data.status === "ACKNOWLEDGED") {
      data.acknowledgedById = auth.user.id;
      data.acknowledgedAt = new Date();
    } else if (parsed.data.status === "RESOLVED") {
      data.acknowledgedById = existing.acknowledgedById || auth.user.id;
      data.acknowledgedAt = existing.acknowledgedAt || new Date();
      data.resolvedAt = new Date();
    }
  }

  const alert = await prisma.securityAlert.update({
    where: { id },
    data,
  });

  let incident = null;
  if (parsed.data.createIncident) {
    const existingInc = await prisma.incidentReport.findUnique({
      where: { alertId: alert.id },
    });
    if (existingInc) {
      incident = existingInc;
    } else {
      incident = await prisma.incidentReport.create({
        data: {
          incidentCode: generateCode("INC"),
          alertId: alert.id,
          title: alert.title.replace(/\s*\[[A-Z]+\]$/, ""),
          summary: alert.description,
          severity: alert.severity,
          status: "INVESTIGATING",
          sourceIp: alert.sourceIp,
          targetAccount: alert.targetAccount,
          riskScore: alert.riskScore,
          assignedToId: auth.user.id,
          isSimulated: alert.isSimulated,
          investigationNotes: JSON.stringify([
            {
              author: auth.user.adminProfile?.fullName || auth.user.email,
              note: `Incident opened from alert ${alert.alertCode}.`,
              timestamp: new Date().toISOString(),
            },
          ]),
        },
      });
    }
  }

  await prisma.auditLog.create({
    data: {
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: `ALERT_${parsed.data.status || "UPDATED"}`,
      entityType: "SecurityAlert",
      entityId: alert.id,
      ipAddress: alert.sourceIp,
    },
  });

  return NextResponse.json({ alert, incident });
}
