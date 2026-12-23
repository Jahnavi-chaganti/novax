import { afterAll, describe, expect, it } from "vitest";
import prisma from "@/lib/db";
import { processSecurityEvent } from "@/lib/ids/engine";
import { isIpCurrentlyBlocked } from "@/lib/ids/prevention";
import { subscribeRealtimeEvents } from "@/lib/realtime/bus";
import { createServerSession, revokeSessionById, validateSessionToken } from "@/lib/security/session";

describe("IDS/IPS & Session Database Integration", () => {
  const testIp = "203.0.113.249";
  let createdSessionId: string | null = null;
  let createdEventId: string | null = null;
  let createdAlertId: string | null = null;
  let createdIncidentId: string | null = null;

  afterAll(async () => {
    if (createdSessionId) {
      await prisma.session.deleteMany({ where: { id: createdSessionId } });
    }
    if (createdIncidentId) {
      await prisma.incidentReport.deleteMany({ where: { id: createdIncidentId } });
    }
    if (createdAlertId) {
      await prisma.securityAlert.deleteMany({ where: { id: createdAlertId } });
    }
    if (createdEventId) {
      await prisma.securityEvent.deleteMany({ where: { id: createdEventId } });
    }
    await prisma.blockedIP.deleteMany({ where: { ipAddress: testIp } });
    await prisma.$disconnect();
  });

  it("contains seeded admin, synthetic student, and lab resources", async () => {
    const admin = await prisma.user.findUnique({ where: { email: "admin@institution.test" } });
    const student = await prisma.user.findUnique({ where: { email: "student@institution.test" } });
    const labs = await prisma.labResource.count();
    expect(admin?.role).toBe("ADMIN");
    expect(student?.role).toBe("STUDENT");
    expect(student?.isSyntheticTest).toBe(true);
    expect(labs).toBeGreaterThanOrEqual(4);
  });

  it("creates, validates, and revokes server-side sessions", async () => {
    const student = await prisma.user.findUniqueOrThrow({ where: { email: "student@institution.test" } });
    const { rawToken, session } = await createServerSession({
      userId: student.id,
      ipAddress: "10.14.22.108",
      userAgent: "Vitest/1.0",
    });
    createdSessionId = session.id;

    const validRes = await validateSessionToken(rawToken);
    expect(validRes.valid).toBe(true);

    await revokeSessionById(session.id, "TEST_REVOKE");
    const revokedRes = await validateSessionToken(rawToken);
    expect(revokedRes.valid).toBe(false);
    if (!revokedRes.valid) {
      expect(revokedRes.reason).toBe("REVOKED_TOKEN");
    }
  });

  it("runs full IDS/IPS pipeline: scores event, blocks IP, saves alert & pushes SSE event", async () => {
    let pushed = false;
    const unsub = subscribeRealtimeEvents((msg) => {
      if (msg.type === "SECURITY_ALERT") pushed = true;
    });

    const result = await processSecurityEvent({
      targetEmail: "student@institution.test",
      eventType: "BRUTE_FORCE",
      sourceIp: testIp,
      endpoint: "/api/auth/login",
      recentFailedForAccount: 6,
      recentFailedForIp: 6,
      isSimulated: true,
    });

    unsub();
    createdEventId = result.securityEvent.id;
    createdAlertId = result.securityAlert?.id || null;
    createdIncidentId = result.prevention.incidentCreatedId || null;

    expect(pushed).toBe(true);
    expect(result.evaluation.severity).toBe("CRITICAL");
    expect(result.securityAlert).not.toBeNull();

    const blocked = await isIpCurrentlyBlocked(testIp);
    expect(blocked.blocked).toBe(true);
  });
});
