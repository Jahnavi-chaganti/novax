import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAuth } from "@/lib/security/rbac";

export async function GET() {
  const auth = await requireAuth(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const [events, attempts] = await Promise.all([
    prisma.securityEvent.findMany({ orderBy: { createdAt: "asc" }, take: 500 }),
    prisma.loginAttempt.findMany({ orderBy: { createdAt: "asc" }, take: 500 }),
  ]);

  // Bucket events & failed logins by hour label
  const timeBuckets = new Map<string, { label: string; attacks: number; failedLogins: number; normalLogins: number }>();
  const toHourLabel = (d: Date) =>
    d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", hour12: false }) + ":00";

  for (const e of events) {
    const label = toHourLabel(e.createdAt);
    const bucket = timeBuckets.get(label) || { label, attacks: 0, failedLogins: 0, normalLogins: 0 };
    if (e.riskScore >= 20) bucket.attacks += 1;
    timeBuckets.set(label, bucket);
  }

  for (const a of attempts) {
    const label = toHourLabel(a.createdAt);
    const bucket = timeBuckets.get(label) || { label, attacks: 0, failedLogins: 0, normalLogins: 0 };
    if (a.success) bucket.normalLogins += 1;
    else bucket.failedLogins += 1;
    timeBuckets.set(label, bucket);
  }

  // Attack categories
  const categoryMap = new Map<string, number>();
  const severityMap = new Map<string, number>([
    ["LOW", 0],
    ["MEDIUM", 0],
    ["HIGH", 0],
    ["CRITICAL", 0],
  ]);
  const accountMap = new Map<string, number>();
  const ipMap = new Map<string, number>();

  for (const e of events) {
    severityMap.set(e.severity, (severityMap.get(e.severity) || 0) + 1);
    if (e.eventType !== "LOGIN_SUCCESS") {
      categoryMap.set(e.eventType, (categoryMap.get(e.eventType) || 0) + 1);
      ipMap.set(e.sourceIp, (ipMap.get(e.sourceIp) || 0) + 1);
      if (e.targetEmail) {
        accountMap.set(e.targetEmail, (accountMap.get(e.targetEmail) || 0) + 1);
      }
    }
  }

  return NextResponse.json({
    timeline: Array.from(timeBuckets.values()).slice(-12),
    categories: Array.from(categoryMap.entries())
      .map(([name, count]) => ({ name: name.replace(/_/g, " "), count }))
      .sort((a, b) => b.count - a.count),
    severities: Array.from(severityMap.entries()).map(([name, value]) => ({ name, value })),
    topTargetedAccounts: Array.from(accountMap.entries())
      .map(([account, count]) => ({ account, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
    topSourceIps: Array.from(ipMap.entries())
      .map(([ip, count]) => ({ ip, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
  });
}
