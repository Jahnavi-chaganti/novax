import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { verifyCsrfOrigin } from "@/lib/security/csrf";
import { requireAuth } from "@/lib/security/rbac";
import { incidentCreateSchema } from "@/lib/security/validation";
import { generateCode, safeJsonParse } from "@/lib/utils";

export async function GET(request: Request) {
  const auth = await requireAuth(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const severity = searchParams.get("severity");

  const where: Record<string, unknown> = {};
  if (status && status !== "ALL") where.status = status;
  if (severity && severity !== "ALL") where.severity = severity;

  const incidents = await prisma.incidentReport.findMany({
    where,
    include: {
      alert: { select: { alertCode: true, title: true } },
      assignedTo: { select: { email: true, adminProfile: { select: { fullName: true } } } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({
    incidents: incidents.map((i) => ({
      ...i,
      notes: safeJsonParse(i.investigationNotes, []),
    })),
  });
}

export async function POST(request: Request) {
  const csrf = verifyCsrfOrigin(request);
  if (!csrf.ok) return csrf.response;

  const auth = await requireAuth(["ADMIN"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = incidentCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid incident report data" },
      { status: 400 }
    );
  }

  const inc = await prisma.incidentReport.create({
    data: {
      incidentCode: generateCode("INC"),
      alertId: parsed.data.alertId || null,
      title: parsed.data.title,
      summary: parsed.data.summary,
      severity: parsed.data.severity,
      status: "OPEN",
      sourceIp: parsed.data.sourceIp,
      targetAccount: parsed.data.targetAccount || null,
      riskScore: parsed.data.riskScore,
      assignedToId: auth.user.id,
      investigationNotes: JSON.stringify([
        {
          author: auth.user.adminProfile?.fullName || auth.user.email,
          note: "Incident report opened manually by SOC analyst.",
          timestamp: new Date().toISOString(),
        },
      ]),
    },
  });

  return NextResponse.json({ incident: inc }, { status: 201 });
}
