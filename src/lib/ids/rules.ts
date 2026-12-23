import { env } from "@/lib/env";
import { classifyIp } from "@/lib/security/ip-intel";
import type { IdsEvaluationInput, IdsEvaluationResult, ThreatSeverity, TriggeredRule } from "./types";

/**
 * Safe non-executing SQL injection pattern signatures.
 * These only inspect input strings to detect attack attempts; input is NEVER executed as SQL.
 */
const SQLI_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: "Tautology / OR 1=1", regex: /(\bOR\b|\bAND\b)\s+['"]?\d+['"]?\s*=\s*['"]?\d+['"]?/i },
  { label: "Quote Comment Injection", regex: /['"]\s*(--|#|\/\*)/ },
  { label: "UNION SELECT Probe", regex: /\bUNION\s+(ALL\s+)?SELECT\b/i },
  { label: "Stacked Query / DROP/DELETE", regex: /;\s*(DROP|DELETE|UPDATE|INSERT|ALTER|TRUNCATE|EXEC)\b/i },
  { label: "Time-Based Blind SQLi", regex: /\b(SLEEP|WAITFOR\s+DELAY|BENCHMARK|PG_SLEEP)\s*\(/i },
  { label: "Schema Enumeration", regex: /\bINFORMATION_SCHEMA\b|\bsqlite_master\b|\bsysobjects\b/i },
];

export function detectSqlInjectionPattern(input: string | null | undefined): string[] {
  if (!input) return [];
  const hits: string[] = [];
  for (const p of SQLI_PATTERNS) {
    if (p.regex.test(input)) {
      hits.push(p.label);
    }
  }
  return hits;
}

export function scoreToSeverity(score: number): ThreatSeverity {
  if (score >= env.idsRiskCriticalThreshold) return "CRITICAL"; // 70-100
  if (score >= env.idsRiskHighThreshold) return "HIGH"; // 40-69
  if (score >= 20) return "MEDIUM"; // 20-39
  return "LOW"; // 0-19
}

export const IDS_RULE_CATALOG = [
  { id: "RULE-01", name: "Single Failed Login", basePoints: 5, description: "Logs baseline failed authentication attempts." },
  { id: "RULE-02", name: "Repeated Failed Logins", basePoints: 20, description: "Detects repeated failures against an account within the window." },
  { id: "RULE-03", name: "Brute-Force Attack Pattern", basePoints: 35, description: "Triggers when failure volume crosses the brute-force threshold." },
  { id: "RULE-04", name: "Suspicious Credential Reuse / Misuse", basePoints: 30, description: "Valid credentials used from an unrecognized or high-risk source IP." },
  { id: "RULE-05", name: "Unusual / Suspicious Source IP", basePoints: 20, description: "Flags Tor exits, flagged threat-intel ranges, or anomalous external IPs." },
  { id: "RULE-06", name: "Multiple Source IPs on Account", basePoints: 25, description: "Account targeted or accessed across 3+ distinct IPs in a short window." },
  { id: "RULE-07", name: "Unauthorized Remote Lab Access", basePoints: 30, description: "Attempt to access restricted laboratory resources without permission." },
  { id: "RULE-08", name: "Suspicious / Invalid Session Activity", basePoints: 35, description: "Expired, revoked, forged, or hijacked session token reuse." },
  { id: "RULE-09", name: "Abnormal Request Frequency", basePoints: 25, description: "High-velocity request bursts indicative of automated tooling." },
  { id: "RULE-10", name: "SQL Injection Pattern Detected", basePoints: 55, description: "Safe regex detection of SQLi payloads before any database execution." },
];

/**
 * Pure, deterministic evaluation function covering all 10 IDS detection rules
 * and dynamic risk scoring capped at 100.
 */
export function evaluateIdsRules(input: IdsEvaluationInput): IdsEvaluationResult {
  const rules: TriggeredRule[] = [];
  const ipIntel = classifyIp(input.sourceIp);
  const failedAcct = input.recentFailedForAccount ?? 0;
  const failedIp = input.recentFailedForIp ?? 0;
  const distinctIps = input.distinctIpsForAccount ?? 1;
  const reqFreq = input.recentRequestsFromIp ?? 1;

  // RULE-01: Single failed login
  if (input.eventType === "LOGIN_FAILURE") {
    rules.push({
      id: "RULE-01",
      name: "Single Failed Login",
      points: 5,
      detail: `Failed authentication attempt for ${input.targetEmail || "unknown account"}`,
    });
  }

  // RULE-02: Repeated failed logins
  if (
    failedAcct >= 3 ||
    failedIp >= 3 ||
    input.eventType === "BRUTE_FORCE"
  ) {
    const count = Math.max(failedAcct, failedIp);
    rules.push({
      id: "RULE-02",
      name: "Repeated Failed Logins",
      points: 20,
      detail: `${count || 3}+ failed login attempts detected within ${env.idsBruteForceWindowMinutes}m window`,
    });
  }

  // RULE-03: Brute-force behavior detection
  if (
    failedAcct >= env.idsMaxFailedLogins ||
    failedIp >= env.idsMaxFailedLogins ||
    input.eventType === "BRUTE_FORCE"
  ) {
    rules.push({
      id: "RULE-03",
      name: "Brute-Force Attack Pattern",
      points: 35,
      detail: `Automated password-guessing velocity exceeded threshold (${env.idsMaxFailedLogins} attempts)`,
    });
  }

  // RULE-04: Suspicious credential reuse / misuse
  if (
    input.eventType === "CREDENTIAL_MISUSE" ||
    input.isNewIpForValidCredential
  ) {
    rules.push({
      id: "RULE-04",
      name: "Suspicious Credential Misuse",
      points: 30,
      detail: `Valid credential authenticated from unrecognized source IP ${input.sourceIp}`,
    });
  }

  // RULE-05: Unusual / suspicious IP reputation
  if (ipIntel.isAnomalous || input.eventType === "SUSPICIOUS_IP" || input.eventType === "IP_BLOCKED") {
    rules.push({
      id: "RULE-05",
      name: "Unusual / Suspicious Source IP",
      points: ipIntel.reputation === "MALICIOUS" || ipIntel.reputation === "TOR_EXIT" ? 25 : 20,
      detail: `${ipIntel.reputation}: ${ipIntel.note} (${ipIntel.ipAddress})`,
    });
  }

  // RULE-06: Multiple source IPs targeting same account
  if (distinctIps >= 3 || input.eventType === "MULTI_SOURCE_IP") {
    rules.push({
      id: "RULE-06",
      name: "Multiple Source IPs on Account",
      points: 25,
      detail: `Account accessed or targeted from ${Math.max(distinctIps, 3)} distinct source IPs`,
    });
  }

  // RULE-07: Unauthorized remote access detection
  if (input.isUnauthorizedResource || input.eventType === "UNAUTHORIZED_ACCESS") {
    rules.push({
      id: "RULE-07",
      name: "Unauthorized Remote Lab Access",
      points: 30,
      detail: `Attempted access to protected resource ${input.endpoint || "lab resource"} without required grant`,
    });
  }

  // RULE-08: Suspicious / invalid session activity
  if (input.isSessionAnomaly || input.eventType === "SESSION_ANOMALY") {
    rules.push({
      id: "RULE-08",
      name: "Suspicious / Invalid Session Activity",
      points: 35,
      detail: input.sessionAnomalyReason || "Invalid, expired, or revoked session token reuse detected",
    });
  }

  // RULE-09: Abnormal request frequency / rate limit
  if (reqFreq >= 10 || input.eventType === "RATE_LIMITED" || input.eventType === "ABNORMAL_FREQUENCY") {
    rules.push({
      id: "RULE-09",
      name: "Abnormal Request Frequency",
      points: 25,
      detail: `Abnormal burst rate detected (${reqFreq} requests in short window)`,
    });
  }

  // RULE-10: SQL Injection pattern detection (non-executing)
  const sqliHits = detectSqlInjectionPattern(input.payload);
  if (sqliHits.length > 0 || input.eventType === "SQLI_PATTERN") {
    rules.push({
      id: "RULE-10",
      name: "SQL Injection Pattern Detected",
      points: 55,
      detail: `Matched SQLi signature(s): ${sqliHits.length > 0 ? sqliHits.join(", ") : "Malicious SQL syntax probe"}`,
    });
  }

  // Additional indicator bonus when 2+ rules fire together
  let rawScore = rules.reduce((acc, r) => acc + r.points, 0);
  if (rules.length >= 2) {
    rawScore += 10;
    rules.push({
      id: "RULE-COMP",
      name: "Correlated Multi-Indicator Bonus",
      points: 10,
      detail: `${rules.length} concurrent threat indicators correlated for this event`,
    });
  }

  // Automated CLI user-agent anomaly for web portals
  if (
    input.userAgent &&
    /(sqlmap|nikto|hydra|nmap|masscan|curl\/|python-requests)/i.test(input.userAgent) &&
    input.eventType !== "LOGIN_SUCCESS"
  ) {
    rawScore += 10;
    rules.push({
      id: "RULE-UA",
      name: "Automated Attack Tool User-Agent",
      points: 10,
      detail: `Suspicious client signature detected: ${input.userAgent.slice(0, 60)}`,
    });
  }

  const riskScore = Math.min(100, Math.max(0, rawScore));
  const severity = scoreToSeverity(riskScore);

  const shouldAlert = riskScore >= 20 || input.eventType === "UNAUTHORIZED_ACCESS" || input.eventType === "SQLI_PATTERN";
  const shouldRateLimit = failedIp >= 4 || reqFreq >= 10 || input.eventType === "RATE_LIMITED";
  const shouldBlockIp =
    (riskScore >= env.idsRiskCriticalThreshold && !ipIntel.isCampusSubnet) ||
    input.eventType === "SQLI_PATTERN" ||
    (input.eventType === "BRUTE_FORCE" && !ipIntel.isCampusSubnet);
  const shouldLockAccount =
    Boolean(input.targetEmail) &&
    (failedAcct >= env.idsMaxFailedLogins ||
      (input.eventType === "BRUTE_FORCE" && riskScore >= 60));
  const shouldRevokeSessions =
    input.eventType === "CREDENTIAL_MISUSE" ||
    input.eventType === "SESSION_ANOMALY" ||
    riskScore >= 85;
  const shouldRequireMfa =
    input.eventType === "CREDENTIAL_MISUSE" ||
    (Boolean(input.isNewIpForValidCredential) && riskScore >= 30);

  const detectionReason =
    rules.length > 0
      ? rules.map((r) => `${r.name} (+${r.points})`).join(" • ")
      : input.eventType === "LOGIN_SUCCESS"
        ? "Normal authenticated session from recognized pattern"
        : "Baseline security telemetry event";

  let recommendedAction = "Continue routine monitoring.";
  if (severity === "CRITICAL") {
    recommendedAction = "Immediately verify IP block, review compromised account sessions, and open a formal incident investigation.";
  } else if (severity === "HIGH") {
    recommendedAction = "Temporarily restrict source IP, require step-up verification for target account, and audit recent access logs.";
  } else if (severity === "MEDIUM") {
    recommendedAction = "Monitor repeated activity from this IP/account and consider requesting secondary verification.";
  }

  return {
    riskScore,
    severity,
    triggeredRules: rules,
    detectionReason,
    recommendedAction,
    shouldAlert,
    shouldBlockIp,
    shouldLockAccount,
    shouldRevokeSessions,
    shouldRequireMfa,
    shouldRateLimit,
  };
}
