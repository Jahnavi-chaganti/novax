import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAuth } from "@/lib/security/rbac";

export async function GET() {
  const auth = await requireAuth(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const requests = await prisma.remoteAccessRequest.findMany({
    include: {
      labResource: true,
      student: {
        select: {
          email: true,
          studentProfile: { select: { fullName: true, studentId: true, department: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ requests });
}
