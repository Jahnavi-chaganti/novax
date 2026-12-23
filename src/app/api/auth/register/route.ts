import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { verifyCsrfOrigin } from "@/lib/security/csrf";
import { hashPassword, hashRecoveryCode } from "@/lib/security/password";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createServerSession, setSessionCookie } from "@/lib/security/session";
import { registerSchema } from "@/lib/security/validation";
import { detectSqlInjectionPattern } from "@/lib/ids/rules";
import { processSecurityEvent } from "@/lib/ids/engine";
import { isIpCurrentlyBlocked } from "@/lib/ids/prevention";
import { extractClientIp, safeJsonParse } from "@/lib/utils";

export async function POST(request: Request) {
  const csrf = verifyCsrfOrigin(request);
  if (!csrf.ok) return csrf.response;

  const ip = extractClientIp(request);
  const userAgent = request.headers.get("user-agent") || "Unknown";

  const ipBlock = await isIpCurrentlyBlocked(ip);
  if (ipBlock.blocked) {
    return NextResponse.json(
      { error: "Access temporarily blocked by IPS due to suspicious activity." },
      { status: 403 }
    );
  }

  const rl = checkRateLimit(`register:${ip}`, 10, 10 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  // Non-executing SQLi pattern inspection across incoming string values
  const rawPayload = JSON.stringify(body || {});
  if (detectSqlInjectionPattern(rawPayload).length > 0) {
    await processSecurityEvent({
      eventType: "SQLI_PATTERN",
      sourceIp: ip,
      userAgent,
      endpoint: "/api/auth/register",
      httpMethod: "POST",
      payload: rawPayload,
      isSimulated: false,
    });
    return NextResponse.json(
      { error: "Request rejected: suspicious input pattern detected." },
      { status: 400 }
    );
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid input", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const email = data.email.toLowerCase();

  const existing = await prisma.user.findFirst({
    where: {
      OR: [{ email }, { studentProfile: { studentId: data.studentId } }],
    },
  });

  if (existing) {
    return NextResponse.json(
      { error: "An account with this email or student ID already exists." },
      { status: 409 }
    );
  }

  // Default access to standard student labs
  const studentLabs = await prisma.labResource.findMany({
    where: { accessLevel: "STUDENT" },
    select: { id: true },
  });

  const passwordHash = await hashPassword(data.password);
  const recoveryCodePlain = `AEGIS-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
  const recoveryCodeHash = await hashRecoveryCode(recoveryCodePlain);

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      role: "STUDENT",
      status: "ACTIVE",
      knownIpsJson: JSON.stringify([ip]),
      lastLoginAt: new Date(),
      lastLoginIp: ip,
      recoveryCodeHash,
      studentProfile: {
        create: {
          studentId: data.studentId.toUpperCase(),
          fullName: data.fullName,
          department: data.department,
          academicYear: data.academicYear,
          phone: data.phone || null,
          remoteAccessEnabled: true,
          allowedLabIdsJson: JSON.stringify(studentLabs.map((l) => l.id)),
          securityScore: 100,
        },
      },
    },
    include: { studentProfile: true },
  });

  const { rawToken, session } = await createServerSession({
    userId: user.id,
    ipAddress: ip,
    userAgent,
    riskScore: 0,
  });

  await setSessionCookie(rawToken, session.expiresAt);

  await prisma.auditLog.create({
    data: {
      actorId: user.id,
      actorEmail: user.email,
      action: "STUDENT_REGISTERED",
      entityType: "User",
      entityId: user.id,
      ipAddress: ip,
      detailsJson: JSON.stringify({ studentId: user.studentProfile?.studentId }),
    },
  });

  await processSecurityEvent({
    userId: user.id,
    targetEmail: user.email,
    eventType: "LOGIN_SUCCESS",
    sourceIp: ip,
    userAgent,
    endpoint: "/api/auth/register",
    httpMethod: "POST",
    knownIps: safeJsonParse<string[]>(user.knownIpsJson, [ip]),
  });

  return NextResponse.json(
    {
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        status: user.status,
        studentProfile: user.studentProfile,
      },
      recoveryCode: recoveryCodePlain,
      message: "Account created successfully. Save your recovery code for lockout recovery.",
    },
    { status: 201 }
  );
}
