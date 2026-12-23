import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { verifyCsrfOrigin } from "@/lib/security/csrf";
import { verifyPassword } from "@/lib/security/password";
import { recoverAccountSchema } from "@/lib/security/validation";
import { extractClientIp } from "@/lib/utils";

/**
 * Authorized recovery endpoint allowing locked-out legitimate students
 * to unlock their account using their stored recovery code hash.
 * (Demo seeded students use recovery code: AEGIS-RECOVER-2026)
 */
export async function POST(request: Request) {
  const csrf = verifyCsrfOrigin(request);
  if (!csrf.ok) return csrf.response;

  const ip = extractClientIp(request);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = recoverAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Email and recovery code are required." }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email.toLowerCase() },
  });

  if (!user || !user.recoveryCodeHash) {
    return NextResponse.json({ error: "Invalid recovery credentials." }, { status: 400 });
  }

  const match = await verifyPassword(parsed.data.recoveryCode.trim().toUpperCase(), user.recoveryCodeHash);
  if (!match) {
    return NextResponse.json({ error: "Invalid recovery code." }, { status: 401 });
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      status: "ACTIVE",
      lockedUntil: null,
      failedLoginCount: 0,
      mfaRequired: false,
    },
  });

  await prisma.auditLog.create({
    data: {
      actorId: user.id,
      actorEmail: user.email,
      action: "ACCOUNT_LOCKOUT_RECOVERED",
      entityType: "User",
      entityId: user.id,
      ipAddress: ip,
      detailsJson: JSON.stringify({ method: "RECOVERY_CODE" }),
    },
  });

  return NextResponse.json({
    ok: true,
    message: "Account unlocked and verified. You may now sign in.",
  });
}
