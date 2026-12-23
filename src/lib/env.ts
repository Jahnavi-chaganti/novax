export const env = {
  dbProvider: (process.env.DB_PROVIDER || (process.env.DATABASE_URL?.startsWith("postgres") ? "postgresql" : "sqlite")) as
    | "sqlite"
    | "postgresql",
  sessionCookieName: process.env.SESSION_COOKIE_NAME || "aegis_session",
  sessionTtlHours: Number(process.env.SESSION_TTL_HOURS || "24"),
  cookieSecure: process.env.COOKIE_SECURE === "true",
  idsMaxFailedLogins: Number(process.env.IDS_MAX_FAILED_LOGINS || "5"),
  idsBruteForceWindowMinutes: Number(process.env.IDS_BRUTE_FORCE_WINDOW_MINUTES || "10"),
  idsLockoutDurationMinutes: Number(process.env.IDS_LOCKOUT_DURATION_MINUTES || "15"),
  idsIpBlockDurationMinutes: Number(process.env.IDS_IP_BLOCK_DURATION_MINUTES || "30"),
  idsRiskHighThreshold: Number(process.env.IDS_RISK_HIGH_THRESHOLD || "40"),
  idsRiskCriticalThreshold: Number(process.env.IDS_RISK_CRITICAL_THRESHOLD || "70"),
  networkIdsMode: (process.env.NETWORK_IDS_MODE || "SIMULATION").toUpperCase() as
    | "SIMULATION"
    | "SURICATA"
    | "ZEEK",
  suricataEveLogPath: process.env.SURICATA_EVE_LOG_PATH || "",
  zeekLogDir: process.env.ZEEK_LOG_DIR || "",
  appUrl: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
};

export function getActiveDbLabel(): string {
  return env.dbProvider === "postgresql"
    ? "PostgreSQL (Production)"
    : "SQLite (Local Zero-Dependency Fallback)";
}
