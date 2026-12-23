import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAuth } from "@/lib/security/rbac";
import { safeJsonParse } from "@/lib/utils";

export async function GET(request: Request) {
  const auth = await requireAuth(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const severity = searchParams.get("severity");
  const eventType = searchParams.get("eventType");
  const search = searchParams.get("search")?.trim();
  const limit = Math.min(100, Math.max(10, Number(searchParams.get("limit") || "50")));

  const where: Record<string, unknown> = {};
  if (severity && severity !== "ALL") where.severity = severity;
  if (eventType && eventType !== "ALL") where.eventType = eventType;
  if (search) {
    where.OR = [
      { sourceIp: { contains: search } },
      { targetEmail: { contains: search } },
      { detectionReason: { contains: search } },
    ];
  }

  const events = await prisma.securityEvent.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      alert: { select: { id: true, alertCode: true, status: true } },
    },
  });

  return NextResponse.json({
    events: events.map((e) => ({
      ...e,
      triggeredRules: safeJsonParse(e.triggeredRulesJson, []),
      metadata: safeJsonParse(e.metadataJson, null),
    })),
  });
}
