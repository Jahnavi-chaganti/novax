import { describe, expect, it } from "vitest";
import {
  detectSqlInjectionPattern,
  evaluateIdsRules,
  IDS_RULE_CATALOG,
  scoreToSeverity,
} from "@/lib/ids/rules";

describe("IDS Rule Engine & Dynamic Risk Scoring", () => {
  it("exposes all 10 detection rules", () => {
    expect(IDS_RULE_CATALOG).toHaveLength(10);
  });

  it("maps risk scores to correct severity bands", () => {
    expect(scoreToSeverity(0)).toBe("LOW");
    expect(scoreToSeverity(19)).toBe("LOW");
    expect(scoreToSeverity(20)).toBe("MEDIUM");
    expect(scoreToSeverity(39)).toBe("MEDIUM");
    expect(scoreToSeverity(40)).toBe("HIGH");
    expect(scoreToSeverity(69)).toBe("HIGH");
    expect(scoreToSeverity(70)).toBe("CRITICAL");
    expect(scoreToSeverity(100)).toBe("CRITICAL");
  });

  it("scores a normal login from campus subnet as LOW risk", () => {
    const res = evaluateIdsRules({
      eventType: "LOGIN_SUCCESS",
      sourceIp: "10.14.22.108",
      targetEmail: "student@institution.test",
    });
    expect(res.riskScore).toBe(0);
    expect(res.severity).toBe("LOW");
    expect(res.shouldAlert).toBe(false);
    expect(res.shouldBlockIp).toBe(false);
  });

  it("scores a single failed login from campus IP as 5 points (LOW)", () => {
    const res = evaluateIdsRules({
      eventType: "LOGIN_FAILURE",
      sourceIp: "10.14.22.108",
      targetEmail: "student@institution.test",
      recentFailedForAccount: 1,
      recentFailedForIp: 1,
    });
    expect(res.riskScore).toBe(5);
    expect(res.severity).toBe("LOW");
  });

  it("detects repeated failed logins and brute-force threshold with auto-lock and IP block", () => {
    const res = evaluateIdsRules({
      eventType: "BRUTE_FORCE",
      sourceIp: "203.0.113.77",
      targetEmail: "student@institution.test",
      recentFailedForAccount: 6,
      recentFailedForIp: 6,
    });
    expect(res.riskScore).toBeLessThanOrEqual(100);
    expect(res.severity).toBe("CRITICAL");
    expect(res.shouldAlert).toBe(true);
    expect(res.shouldLockAccount).toBe(true);
    expect(res.shouldBlockIp).toBe(true);
    expect(res.shouldRateLimit).toBe(true);
  });

  it("detects suspicious credential misuse from an anomalous Tor exit IP", () => {
    const res = evaluateIdsRules({
      eventType: "CREDENTIAL_MISUSE",
      sourceIp: "185.220.101.42",
      targetEmail: "student@institution.test",
      isNewIpForValidCredential: true,
    });
    expect(res.riskScore).toBeGreaterThanOrEqual(60);
    expect(["HIGH", "CRITICAL"]).toContain(res.severity);
    expect(res.shouldAlert).toBe(true);
    expect(res.shouldRequireMfa).toBe(true);
    expect(res.shouldRevokeSessions).toBe(true);
  });

  it("detects unauthorized remote laboratory access", () => {
    const res = evaluateIdsRules({
      eventType: "UNAUTHORIZED_ACCESS",
      sourceIp: "10.14.22.108",
      targetEmail: "student@institution.test",
      endpoint: "/api/student/labs/LAB-SOC-04/access",
      isUnauthorizedResource: true,
    });
    expect(res.riskScore).toBeGreaterThanOrEqual(30);
    expect(res.shouldAlert).toBe(true);
  });

  it("detects revoked/invalid session reuse", () => {
    const res = evaluateIdsRules({
      eventType: "SESSION_ANOMALY",
      sourceIp: "192.0.2.50",
      isSessionAnomaly: true,
      sessionAnomalyReason: "Revoked token reused",
    });
    expect(res.riskScore).toBeGreaterThanOrEqual(35);
    expect(res.shouldRevokeSessions).toBe(true);
  });

  it("detects SQL injection patterns safely without execution", () => {
    expect(detectSqlInjectionPattern("' OR 1=1 --").length).toBeGreaterThan(0);
    expect(detectSqlInjectionPattern("' UNION SELECT * FROM users --").length).toBeGreaterThan(0);
    expect(detectSqlInjectionPattern("1; DROP TABLE users; --").length).toBeGreaterThan(0);
    expect(detectSqlInjectionPattern("student@institution.test")).toHaveLength(0);

    const res = evaluateIdsRules({
      eventType: "SQLI_PATTERN",
      sourceIp: "45.155.205.91",
      payload: "' OR 1=1 --",
    });
    expect(res.severity).toBe("CRITICAL");
    expect(res.shouldBlockIp).toBe(true);
    expect(res.riskScore).toBeLessThanOrEqual(100);
  });

  it("caps dynamic risk score strictly at 100 even when all rules fire", () => {
    const res = evaluateIdsRules({
      eventType: "BRUTE_FORCE",
      sourceIp: "203.0.113.77",
      targetEmail: "student@institution.test",
      recentFailedForAccount: 12,
      recentFailedForIp: 12,
      distinctIpsForAccount: 5,
      recentRequestsFromIp: 25,
      isNewIpForValidCredential: true,
      isUnauthorizedResource: true,
      isSessionAnomaly: true,
      payload: "' UNION SELECT null -- ; DROP TABLE users; --",
      userAgent: "sqlmap/1.7",
    });
    expect(res.riskScore).toBe(100);
    expect(res.severity).toBe("CRITICAL");
  });
});
