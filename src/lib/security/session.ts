import crypto from "node:crypto";
import { cookies } from "next/headers";
import prisma from "@/lib/db";
import { env } from "@/lib/env";
import { parseDeviceLabel } from "@/lib/utils";

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function hashSessionToken(rawToken: string): string {
  return crypto
    .createHmac("sha256", process.env.SESSION_SECRET || "dev-fallback-secret")
    .update(rawToken)
    .digest("hex");
}

export interface CreateSessionInput {
  userId: string;
  ipAddress: string;
  userAgent?: string | null;
  riskScore?: number;
  tlsVersion?: string;
}

export async function createServerSession(input: CreateSessionInput) {
  const rawToken = generateOpaqueToken();
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + env.sessionTtlHours * 60 * 60 * 1000);

  const session = await prisma.session.create({
    data: {
      userId: input.userId,
      tokenHash,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent || "Unknown",
      deviceLabel: parseDeviceLabel(input.userAgent),
      tlsVersion: input.tlsVersion || "TLS 1.3",
      riskScore: input.riskScore ?? 0,
      expiresAt,
    },
  });

  return { rawToken, session };
}

export function getSessionCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: env.cookieSecure,
    path: "/",
    expires: expiresAt,
  };
}

export async function setSessionCookie(rawToken: string, expiresAt: Date) {
  const cookieStore = await cookies();
  cookieStore.set(env.sessionCookieName, rawToken, getSessionCookieOptions(expiresAt));
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.set(env.sessionCookieName, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: env.cookieSecure,
    path: "/",
    maxAge: 0,
  });
}

export async function getRawSessionToken(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(env.sessionCookieName)?.value ?? null;
}

export async function validateSessionToken(rawToken: string | null) {
  if (!rawToken || rawToken.length < 16) {
    return { valid: false as const, reason: "MISSING_TOKEN" as const };
  }

  const tokenHash = hashSessionToken(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          studentProfile: true,
          adminProfile: true,
        },
      },
    },
  });

  if (!session) {
    return { valid: false as const, reason: "INVALID_TOKEN" as const };
  }
  if (session.isRevoked) {
    return { valid: false as const, reason: "REVOKED_TOKEN" as const, session };
  }
  if (session.expiresAt.getTime() <= Date.now()) {
    return { valid: false as const, reason: "EXPIRED_TOKEN" as const, session };
  }
  if (session.user.status === "SUSPENDED") {
    return { valid: false as const, reason: "USER_SUSPENDED" as const, session };
  }

  // Update lastActivityAt lazily (at most once per minute)
  if (Date.now() - session.lastActivityAt.getTime() > 60_000) {
    await prisma.session.update({
      where: { id: session.id },
      data: { lastActivityAt: new Date() },
    });
  }

  return { valid: true as const, session, user: session.user };
}

export async function getCurrentSession() {
  const rawToken = await getRawSessionToken();
  return validateSessionToken(rawToken);
}

export async function revokeSessionById(sessionId: string, reason: string) {
  return prisma.session.update({
    where: { id: sessionId },
    data: {
      isRevoked: true,
      revokedReason: reason,
      revokedAt: new Date(),
    },
  });
}

export async function revokeAllUserSessions(userId: string, reason: string) {
  return prisma.session.updateMany({
    where: { userId, isRevoked: false },
    data: {
      isRevoked: true,
      revokedReason: reason,
      revokedAt: new Date(),
    },
  });
}
