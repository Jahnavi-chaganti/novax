import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAuth } from "@/lib/security/rbac";

export async function GET(request: Request) {
  const auth = await requireAuth(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const severity = searchParams.get("severity");
  const status = searchParams.get("status");
  const search = searchParams.get("search")?.trim();

  const where: Record<string, unknown> = {};
  if (severity && severity !== "ALL") where.severity = severity;
  if (status && status !== "ALL") where.status = status;
  if (search) {
    where.OR = [
      { alertCode: { contains: search } },
      { sourceIp: { contains: search } },
      { targetAccount: { contains: search } },
      { title: { contains: search } },
    ];
  }

  const [alerts, unreadCount] = await Promise.all([
    prisma.securityAlert.findMany({
      where,
      include: {
        incident: { select: { id: true, incidentCode: true, status: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.securityAlert.count({ where: { isRead: false } }),
  ]);

  return NextResponse.json({ alerts, unreadCount });
}

export async function PATCH() {
  const auth = await requireAuth(["ADMIN"]);
  if (!auth.ok) return auth.response;

  await prisma.securityAlert.updateMany({
    where: { isRead: false },
    data: { isRead: true },
  });

  return NextResponse.json({ ok: true });
}
