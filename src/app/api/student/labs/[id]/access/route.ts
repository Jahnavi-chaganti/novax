import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { processSecurityEvent } from "@/lib/ids/engine";
import { verifyCsrfOrigin } from "@/lib/security/csrf";
import { requireAuth } from "@/lib/security/rbac";
import { extractClientIp, safeJsonParse } from "@/lib/utils";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrf = verifyCsrfOrigin(request);
  if (!csrf.ok) return csrf.response;

  const auth = await requireAuth(["STUDENT", "ADMIN"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const ip = extractClientIp(request);
  const userAgent = request.headers.get("user-agent") || "Unknown";

  const lab = await prisma.labResource.findFirst({
    where: { OR: [{ id }, { code: id }] },
  });

  if (!lab) {
    return NextResponse.json({ error: "Lab resource not found" }, { status: 404 });
  }

  const allowedIds = safeJsonParse<string[]>(
    auth.user.studentProfile?.allowedLabIdsJson,
    []
  );

  const activeApproval = await prisma.remoteAccessRequest.findFirst({
    where: {
      studentId: auth.user.id,
      labResourceId: lab.id,
      status: "APPROVED",
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
  });

  const authorized =
    auth.user.role === "ADMIN" ||
    (Boolean(auth.user.studentProfile?.remoteAccessEnabled) && allowedIds.includes(lab.id)) ||
    Boolean(activeApproval);

  if (!authorized) {
    const idsResult = await processSecurityEvent({
      userId: auth.user.id,
      targetEmail: auth.user.email,
      eventType: "UNAUTHORIZED_ACCESS",
      sourceIp: ip,
      userAgent,
      endpoint: `/api/student/labs/${lab.code}/access`,
      httpMethod: "POST",
      isUnauthorizedResource: true,
    });

    return NextResponse.json(
      {
        error: `Access denied: you do not have remote-access authorization for ${lab.name}.`,
        alertCode: idsResult.securityAlert?.alertCode,
        riskScore: idsResult.evaluation.riskScore,
      },
      { status: 403 }
    );
  }

  await prisma.auditLog.create({
    data: {
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: "LAB_REMOTE_ACCESS_GRANTED",
      entityType: "LabResource",
      entityId: lab.id,
      ipAddress: ip,
      detailsJson: JSON.stringify({ labCode: lab.code, hostname: lab.hostname }),
    },
  });

  return NextResponse.json({
    ok: true,
    lab: {
      code: lab.code,
      name: lab.name,
      hostname: lab.hostname,
      protocol: lab.protocol,
      port: lab.port,
    },
    tunnelTokenPreview: `TLS-SIM-${lab.code}-${Math.random().toString(36).slice(2, 10).toUpperCase()}`,
    note: "Simulated encrypted tunnel handoff established for demonstration purposes.",
  });
}
