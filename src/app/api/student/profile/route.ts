import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { verifyCsrfOrigin } from "@/lib/security/csrf";
import { hashPassword, verifyPassword } from "@/lib/security/password";
import { requireAuth, sanitizeUser } from "@/lib/security/rbac";
import { updateProfileSchema } from "@/lib/security/validation";
import { extractClientIp } from "@/lib/utils";

export async function GET() {
  const auth = await requireAuth(["STUDENT", "ADMIN"]);
  if (!auth.ok) return auth.response;
  return NextResponse.json({ user: sanitizeUser(auth.user) });
}

export async function PATCH(request: Request) {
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

  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid profile update" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const ip = extractClientIp(request);

  if (data.newPassword) {
    if (!data.currentPassword) {
      return NextResponse.json(
        { error: "Current password is required to change your password." },
        { status: 400 }
      );
    }
    const dbUser = await prisma.user.findUnique({ where: { id: auth.user.id } });
    if (!dbUser || !(await verifyPassword(data.currentPassword, dbUser.passwordHash))) {
      return NextResponse.json({ error: "Current password is incorrect." }, { status: 401 });
    }
    await prisma.user.update({
      where: { id: auth.user.id },
      data: { passwordHash: await hashPassword(data.newPassword) },
    });
  }

  if (auth.user.studentProfile) {
    await prisma.studentProfile.update({
      where: { userId: auth.user.id },
      data: {
        ...(data.fullName ? { fullName: data.fullName } : {}),
        ...(data.department ? { department: data.department } : {}),
        ...(data.academicYear ? { academicYear: data.academicYear } : {}),
        ...(data.phone !== undefined ? { phone: data.phone || null } : {}),
      },
    });
  }

  await prisma.auditLog.create({
    data: {
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: data.newPassword ? "PASSWORD_AND_PROFILE_UPDATED" : "PROFILE_UPDATED",
      entityType: "User",
      entityId: auth.user.id,
      ipAddress: ip,
    },
  });

  const updated = await prisma.user.findUnique({
    where: { id: auth.user.id },
    include: { studentProfile: true, adminProfile: true },
  });

  return NextResponse.json({
    ok: true,
    user: updated ? sanitizeUser(updated as unknown as typeof auth.user) : null,
  });
}
