import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAuth } from "@/lib/security/rbac";
import { safeJsonParse } from "@/lib/utils";

export async function GET() {
  const auth = await requireAuth(["STUDENT", "ADMIN"]);
  if (!auth.ok) return auth.response;

  const [labs, approvedRequests] = await Promise.all([
    prisma.labResource.findMany({ orderBy: { code: "asc" } }),
    prisma.remoteAccessRequest.findMany({
      where: {
        studentId: auth.user.id,
        status: "APPROVED",
      },
    }),
  ]);

  const allowedIds = safeJsonParse<string[]>(
    auth.user.studentProfile?.allowedLabIdsJson,
    []
  );

  const enriched = labs.map((lab) => ({
    ...lab,
    authorized:
      auth.user.role === "ADMIN" ||
      (Boolean(auth.user.studentProfile?.remoteAccessEnabled) && allowedIds.includes(lab.id)) ||
      approvedRequests.some(
        (r) =>
          r.labResourceId === lab.id &&
          (!r.expiresAt || r.expiresAt.getTime() > Date.now())
      ),
  }));

  return NextResponse.json({ labs: enriched });
}
