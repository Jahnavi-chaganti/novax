import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { env } from "@/lib/env";
import { processSecurityEvent } from "@/lib/ids/engine";
import { isIpCurrentlyBlocked } from "@/lib/ids/prevention";
import { detectSqlInjectionPattern } from "@/lib/ids/rules";
import { verifyCsrfOrigin } from "@/lib/security/csrf";
import { verifyPassword } from "@/lib/security/password";
import { checkRateLimit, resetRateLimit } from "@/lib/security/rate-limit";
import { createServerSession, setSessionCookie } from "@/lib/security/session";
import { loginSchema } from "@/lib/security/validation";
import { extractClientIp, safeJsonParse } from "@/lib/utils";

export async function POST(request: Request) {
  const csrf = verifyCsrfOrigin(request);
  if (!csrf.ok) return csrf.response;

  const ip = extractClientIp(request);
  const userAgent = request.headers.get("user-agent") || "Unknown";

  // 1. Check IPS active IP blocklist
  const ipBlock = await isIpCurrentlyBlocked(ip);
  if (ipBlock.blocked) {
    await processSecurityEvent({
      eventType: "IP_BLOCKED",
      sourceIp: ip,
      userAgent,
      endpoint: "/api/auth/login",
      httpMethod: "POST",
    });
    return NextResponse.json(
      {
        error: "Your IP address is temporarily blocked by the Intrusion Prevention System.",
        expiresAt: ipBlock.record?.expiresAt,
      },
      { status: 403 }
    );
  }

  // 2. Sliding window rate limiting
  const rl = checkRateLimit(`login:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    await processSecurityEvent({
      eventType: "RATE_LIMITED",
      sourceIp: ip,
      userAgent,
      endpoint: "/api/auth/login",
      httpMethod: "POST",
      recentRequestsFromIp: rl.count,
    });
    return NextResponse.json(
      { error: "Rate limit exceeded. Too many login requests." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  // 3. Safe non-executing SQLi pattern inspection before parsing/DB access
  const rawEmailField =
    typeof (body as { email?: unknown })?.email === "string"
      ? (body as { email: string }).email
      : "";
  const rawPassField =
    typeof (body as { password?: unknown })?.password === "string"
      ? (body as { password: string }).password
      : "";

  if (
    detectSqlInjectionPattern(rawEmailField).length > 0 ||
    detectSqlInjectionPattern(rawPassField).length > 0
  ) {
    const result = await processSecurityEvent({
      targetEmail: rawEmailField.slice(0, 80),
      eventType: "SQLI_PATTERN",
      sourceIp: ip,
      userAgent,
      endpoint: "/api/auth/login",
      httpMethod: "POST",
      payload: `${rawEmailField} ${rawPassField}`,
    });
    return NextResponse.json(
      {
        error: "Request rejected by IDS/IPS: suspicious SQL injection pattern detected.",
        riskScore: result.evaluation.riskScore,
      },
      { status: 400 }
    );
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid credentials format" },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const password = parsed.data.password;

  const user = await prisma.user.findUnique({
    where: { email },
    include: { studentProfile: true, adminProfile: true },
  });

  // 4. Account status / lockout checks
  if (user && user.status === "SUSPENDED") {
    await prisma.loginAttempt.create({
      data: {
        userId: user.id,
        email,
        ipAddress: ip,
        userAgent,
        success: false,
        failureReason: "ACCOUNT_SUSPENDED",
        source: "PORTAL",
        isSuspicious: true,
        riskScore: 30,
      },
    });
    return NextResponse.json(
      { error: "This account has been suspended by an administrator." },
      { status: 403 }
    );
  }

  if (user && user.status === "LOCKED") {
    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      return NextResponse.json(
        {
          error: "Account temporarily locked due to repeated failed attempts. Use verification recovery or wait.",
          lockedUntil: user.lockedUntil,
          canRecover: true,
        },
        { status: 423 }
      );
    } else {
      // Auto-unlock expired lockout
      await prisma.user.update({
        where: { id: user.id },
        data: { status: "ACTIVE", lockedUntil: null, failedLoginCount: 0 },
      });
    }
  }

  // 5. Verify password hash
  const valid = user ? await verifyPassword(password, user.passwordHash) : false;

  if (!user || !valid) {
    if (user) {
      await prisma.user.update({
        where: { id: user.id },
        data: { failedLoginCount: { increment: 1 } },
      });
    }

    const failedWindowCount = await prisma.loginAttempt.count({
      where: {
        email,
        success: false,
        createdAt: { gte: new Date(Date.now() - env.idsBruteForceWindowMinutes * 60_000) },
      },
    });

    const eventType =
      failedWindowCount + 1 >= env.idsMaxFailedLogins ? "BRUTE_FORCE" : "LOGIN_FAILURE";

    const idsResult = await processSecurityEvent({
      userId: user?.id || null,
      targetEmail: email,
      eventType,
      sourceIp: ip,
      userAgent,
      endpoint: "/api/auth/login",
      httpMethod: "POST",
      recentFailedForAccount: failedWindowCount + 1,
    });

    await prisma.loginAttempt.create({
      data: {
        userId: user?.id || null,
        email,
        ipAddress: ip,
        userAgent,
        success: false,
        failureReason: user ? "INVALID_PASSWORD" : "UNKNOWN_ACCOUNT",
        source: "PORTAL",
        isSuspicious: idsResult.evaluation.riskScore >= 20,
        riskScore: idsResult.evaluation.riskScore,
        tlsMetadataJson: JSON.stringify({
          tlsVersion: request.headers.get("x-tls-version") || "TLS 1.3 (Dev HTTP)",
        }),
      },
    });

    return NextResponse.json(
      {
        error: "Invalid email or password.",
        riskWarning:
          idsResult.evaluation.riskScore >= 40
            ? "Multiple failed attempts detected. Security monitoring is active."
            : undefined,
      },
      { status: 401 }
    );
  }

  // 6. Valid credentials — check for credential misuse / unrecognized IP
  const knownIps = safeJsonParse<string[]>(user.knownIpsJson, []);
  const isNewIp = knownIps.length > 0 && !knownIps.includes(ip) && ip !== "127.0.0.1" && ip !== "::1";

  const eventType = isNewIp ? "CREDENTIAL_MISUSE" : "LOGIN_SUCCESS";
  const idsResult = await processSecurityEvent({
    userId: user.id,
    targetEmail: user.email,
    eventType,
    sourceIp: ip,
    userAgent,
    endpoint: "/api/auth/login",
    httpMethod: "POST",
    knownIps,
    isNewIpForValidCredential: isNewIp,
  });

  await prisma.loginAttempt.create({
    data: {
      userId: user.id,
      email,
      ipAddress: ip,
      userAgent,
      success: true,
      source: "PORTAL",
      isSuspicious: isNewIp || idsResult.evaluation.riskScore >= 20,
      riskScore: idsResult.evaluation.riskScore,
      tlsMetadataJson: JSON.stringify({
        tlsVersion: request.headers.get("x-tls-version") || "TLS 1.3 (Dev HTTP)",
      }),
    },
  });

  // Update user login metadata & reset failure counter
  const updatedKnownIps = Array.from(new Set([...knownIps, ip])).slice(-10);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      failedLoginCount: 0,
      lockedUntil: null,
      status: "ACTIVE",
      lastLoginAt: new Date(),
      lastLoginIp: ip,
      knownIpsJson: JSON.stringify(updatedKnownIps),
    },
  });

  resetRateLimit(`login:${ip}`);

  const { rawToken, session } = await createServerSession({
    userId: user.id,
    ipAddress: ip,
    userAgent,
    riskScore: idsResult.evaluation.riskScore,
  });

  await setSessionCookie(rawToken, session.expiresAt);

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
      mfaRequired: isNewIp,
      studentProfile: user.studentProfile,
      adminProfile: user.adminProfile,
    },
    security: {
      riskScore: idsResult.evaluation.riskScore,
      severity: idsResult.evaluation.severity,
      flaggedNewIp: isNewIp,
    },
  });
}
