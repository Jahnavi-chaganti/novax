import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { publishRealtimeEvent } from "@/lib/realtime/bus";
import { verifyCsrfOrigin } from "@/lib/security/csrf";
import { classifyIp } from "@/lib/security/ip-intel";
import { requireAuth } from "@/lib/security/rbac";
import { blockIpSchema } from "@/lib/security/validation";
import { isValidIpLike } from "@/lib/utils";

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

  const parsed = blockIpSchema.safeParse(body);
  if (!parsed.success || !isValidIpLike(parsed.data.ipAddress)) {
    return NextResponse.json({ error: "Please provide a valid IP address and reason." }, { status: 400 });
  }

  const { ipAddress, reason, severity, durationMinutes } = parsed.data;
  if (ipAddress === "127.0.0.1" || ipAddress === "::1") {
    return NextResponse.json(
      { error: "Cannot block localhost loopback address to avoid locking out the local demo." },
      { status: 400 }
    );
  }

  const intel = classifyIp(ipAddress);
  const expiresAt = new Date(Date.now() + durationMinutes * 60 * 1000);

  const record = await prisma.blockedIP.upsert({
    where: { ipAddress },
    update: {
      reason,
      severity,
      reputation: intel.reputation === "CLEAN" ? "SUSPICIOUS" : intel.reputation,
      country: intel.country,
      city: intel.city,
      isp: intel.isp,
      isActive: true,
      blockedBy: auth.user.email,
      blockedAt: new Date(),
      expiresAt,
      unblockedAt: null,
    },
    create: {
      ipAddress,
      reason,
      severity,
      reputation: intel.reputation === "CLEAN" ? "SUSPICIOUS" : intel.reputation,
      country: intel.country,
      city: intel.city,
      isp: intel.isp,
      isActive: true,
      blockedBy: auth.user.email,
      expiresAt,
    },
  });

  await prisma.auditLog.create({
    data: {
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: "IP_MANUALLY_BLOCKED",
      entityType: "BlockedIP",
      entityId: record.id,
      ipAddress,
      detailsJson: JSON.stringify({ reason, durationMinutes }),
    },
  });

  publishRealtimeEvent({
    type: "IP_BLOCKED",
    payload: { ipAddress, reason, severity, expiresAt: expiresAt.toISOString() },
    timestamp: new Date().toISOString(),
  });

  return NextResponse.json({ record }, { status: 201 });
}
