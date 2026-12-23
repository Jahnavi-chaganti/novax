import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { classifyIp } from "@/lib/security/ip-intel";
import { requireAuth } from "@/lib/security/rbac";

export async function GET() {
  const auth = await requireAuth(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const [blockedIps, loginGrouped, eventGrouped] = await Promise.all([
    prisma.blockedIP.findMany({ orderBy: [{ isActive: "desc" }, { updatedAt: "desc" }] }),
    prisma.loginAttempt.findMany({
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
    prisma.securityEvent.findMany({
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
  ]);

  const ipMap = new Map<
    string,
    {
      ipAddress: string;
      totalEvents: number;
      failedLogins: number;
      successfulLogins: number;
      maxRiskScore: number;
      lastSeenAt: string;
      isBlocked: boolean;
      blockedRecordId: string | null;
      expiresAt: string | null;
      reputation: string;
      country: string;
      city: string;
      isp: string;
      note: string;
    }
  >();

  const ensureIp = (ip: string, ts: Date) => {
    let item = ipMap.get(ip);
    if (!item) {
      const intel = classifyIp(ip);
      item = {
        ipAddress: ip,
        totalEvents: 0,
        failedLogins: 0,
        successfulLogins: 0,
        maxRiskScore: 0,
        lastSeenAt: ts.toISOString(),
        isBlocked: false,
        blockedRecordId: null,
        expiresAt: null,
        reputation: intel.reputation,
        country: intel.country,
        city: intel.city,
        isp: intel.isp,
        note: intel.note,
      };
      ipMap.set(ip, item);
    } else if (ts.toISOString() > item.lastSeenAt) {
      item.lastSeenAt = ts.toISOString();
    }
    return item;
  };

  for (const a of loginGrouped) {
    const entry = ensureIp(a.ipAddress, a.createdAt);
    entry.totalEvents += 1;
    if (a.success) entry.successfulLogins += 1;
    else entry.failedLogins += 1;
    entry.maxRiskScore = Math.max(entry.maxRiskScore, a.riskScore);
  }

  for (const e of eventGrouped) {
    const entry = ensureIp(e.sourceIp, e.createdAt);
    entry.totalEvents += 1;
    entry.maxRiskScore = Math.max(entry.maxRiskScore, e.riskScore);
  }

  for (const b of blockedIps) {
    const entry = ensureIp(b.ipAddress, b.blockedAt);
    const active = b.isActive && (!b.expiresAt || b.expiresAt.getTime() > Date.now());
    entry.isBlocked = active;
    entry.blockedRecordId = b.id;
    entry.expiresAt = b.expiresAt ? b.expiresAt.toISOString() : null;
    entry.reputation = b.reputation;
    if (b.country) entry.country = b.country;
    if (b.city) entry.city = b.city;
    if (b.isp) entry.isp = b.isp;
    entry.failedLogins = Math.max(entry.failedLogins, b.failedAttempts);
  }

  const ipActivity = Array.from(ipMap.values()).sort((a, b) => {
    if (a.isBlocked !== b.isBlocked) return a.isBlocked ? -1 : 1;
    return b.maxRiskScore - a.maxRiskScore || b.totalEvents - a.totalEvents;
  });

  return NextResponse.json({ blockedIps, ipActivity });
}
