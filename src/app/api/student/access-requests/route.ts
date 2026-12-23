import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { verifyCsrfOrigin } from "@/lib/security/csrf";
import { requireAuth } from "@/lib/security/rbac";
import { remoteAccessRequestSchema } from "@/lib/security/validation";
import { extractClientIp } from "@/lib/utils";

export async function GET() {
  const auth = await requireAuth(["STUDENT", "ADMIN"]);
  if (!auth.ok) return auth.response;

  const requests = await prisma.remoteAccessRequest.findMany({
    where: { studentId: auth.user.id },
    include: { labResource: true },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ requests });
}

export async function POST(request: Request) {
  const csrf = verifyCsrfOrigin(request);
  if (!csrf.ok) return csrf.response;

  const auth = await requireAuth(["STUDENT", "ADMIN"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = remoteAccessRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid request" },
      { status: 400 }
    );
  }

  const lab = await prisma.labResource.findUnique({
    where: { id: parsed.data.labResourceId },
  });
  if (!lab) {
    return NextResponse.json({ error: "Lab resource not found" }, { status: 404 });
  }

  const ip = extractClientIp(request);
  const created = await prisma.remoteAccessRequest.create({
    data: {
      studentId: auth.user.id,
      labResourceId: lab.id,
      purpose: parsed.data.purpose,
      requestedIp: ip,
      durationHours: parsed.data.durationHours,
      status: "PENDING",
    },
    include: { labResource: true },
  });

  await prisma.auditLog.create({
    data: {
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: "REMOTE_ACCESS_REQUESTED",
      entityType: "RemoteAccessRequest",
      entityId: created.id,
      ipAddress: ip,
      detailsJson: JSON.stringify({ labCode: lab.code, durationHours: parsed.data.durationHours }),
    },
  });

  return NextResponse.json({ request: created }, { status: 201 });
}
