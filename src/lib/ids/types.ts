export type ThreatSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export type SecurityEventType =
  | "LOGIN_SUCCESS"
  | "LOGIN_FAILURE"
  | "BRUTE_FORCE"
  | "CREDENTIAL_MISUSE"
  | "SQLI_PATTERN"
  | "UNAUTHORIZED_ACCESS"
  | "SESSION_ANOMALY"
  | "RATE_LIMITED"
  | "IP_BLOCKED"
  | "SUSPICIOUS_IP"
  | "MULTI_SOURCE_IP"
  | "ABNORMAL_FREQUENCY"
  | "NETWORK_IDS";

export interface TriggeredRule {
  id: string;
  name: string;
  points: number;
  detail: string;
}

export interface IdsEvaluationInput {
  userId?: string | null;
  targetEmail?: string | null;
  eventType: SecurityEventType;
  sourceIp: string;
  userAgent?: string | null;
  endpoint?: string | null;
  httpMethod?: string | null;
  payload?: string | null;
  knownIps?: string[];
  recentFailedForAccount?: number;
  recentFailedForIp?: number;
  distinctIpsForAccount?: number;
  recentRequestsFromIp?: number;
  isNewIpForValidCredential?: boolean;
  isUnauthorizedResource?: boolean;
  isSessionAnomaly?: boolean;
  sessionAnomalyReason?: string;
  isSimulated?: boolean;
  telemetrySource?: "APPLICATION_IDS" | "SIMULATION_ADAPTER" | "SURICATA" | "ZEEK";
  extraMetadata?: Record<string, unknown>;
}

export interface IdsEvaluationResult {
  riskScore: number;
  severity: ThreatSeverity;
  triggeredRules: TriggeredRule[];
  detectionReason: string;
  recommendedAction: string;
  shouldAlert: boolean;
  shouldBlockIp: boolean;
  shouldLockAccount: boolean;
  shouldRevokeSessions: boolean;
  shouldRequireMfa: boolean;
  shouldRateLimit: boolean;
}
