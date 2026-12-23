import fs from "node:fs";
import { env } from "@/lib/env";

export interface NetworkTelemetryFlow {
  id: string;
  source: "SIMULATION_ADAPTER" | "SURICATA" | "ZEEK";
  isSimulated: boolean;
  timestamp: string;
  srcIp: string;
  destHost: string;
  destPort: number;
  protocol: string;
  tlsVersion: string;
  ja3Fingerprint: string;
  sni: string;
  bytesIn: number;
  bytesOut: number;
  packetRate: number;
  signature?: string;
  anomalyFlag: boolean;
  note: string;
}

export interface NetworkAdapterStatus {
  mode: "SIMULATION" | "SURICATA" | "ZEEK";
  isSimulatedFallback: boolean;
  suricataAvailable: boolean;
  zeekAvailable: boolean;
  statusMessage: string;
  encryptedTrafficPolicy: string[];
  recentFlows: NetworkTelemetryFlow[];
}

/**
 * Reads optional Suricata EVE JSON log lines if configured and present on disk.
 * When unavailable (local Windows/hackathon environments), uses a clearly labeled
 * Local Simulation Adapter emitting encrypted-traffic metadata only (no payload inspection).
 */
export function getNetworkTelemetryStatus(): NetworkAdapterStatus {
  const suricataAvailable = Boolean(
    env.suricataEveLogPath && fs.existsSync(env.suricataEveLogPath)
  );
  const zeekAvailable = Boolean(env.zeekLogDir && fs.existsSync(env.zeekLogDir));

  let recentFlows: NetworkTelemetryFlow[] = [];
  let activeMode: "SIMULATION" | "SURICATA" | "ZEEK" = "SIMULATION";
  let isSimulatedFallback = true;
  let statusMessage =
    "Suricata/Zeek not detected locally — running clearly labeled Local Metadata Simulation Adapter.";

  if (env.networkIdsMode === "SURICATA" && suricataAvailable) {
    try {
      const lines = fs
        .readFileSync(env.suricataEveLogPath, "utf8")
        .trim()
        .split("\n")
        .slice(-20);
      recentFlows = lines
        .map((line, i) => {
          try {
            const ev = JSON.parse(line);
            return {
              id: `suricata-${i}-${ev.timestamp || Date.now()}`,
              source: "SURICATA" as const,
              isSimulated: false,
              timestamp: ev.timestamp || new Date().toISOString(),
              srcIp: ev.src_ip || "0.0.0.0",
              destHost: ev.dest_ip || "lab-gateway.internal",
              destPort: ev.dest_port || 443,
              protocol: ev.proto || "TLS",
              tlsVersion: ev.tls?.version || "TLS 1.3",
              ja3Fingerprint: ev.tls?.ja3?.hash || "unavailable",
              sni: ev.tls?.sni || "portal.institution.edu",
              bytesIn: ev.flow?.bytes_toclient || 0,
              bytesOut: ev.flow?.bytes_toserver || 0,
              packetRate: ev.flow?.pkts_toserver || 0,
              signature: ev.alert?.signature,
              anomalyFlag: Boolean(ev.alert),
              note: "Parsed from live Suricata EVE JSON log",
            };
          } catch {
            return null;
          }
        })
        .filter(Boolean) as NetworkTelemetryFlow[];
      activeMode = "SURICATA";
      isSimulatedFallback = false;
      statusMessage = `Connected to live Suricata EVE JSON telemetry (${env.suricataEveLogPath}).`;
    } catch {
      // Fallback below
    }
  }

  if (recentFlows.length === 0) {
    const now = Date.now();
    recentFlows = [
      {
        id: "sim-flow-1",
        source: "SIMULATION_ADAPTER",
        isSimulated: true,
        timestamp: new Date(now - 18_000).toISOString(),
        srcIp: "10.14.22.108",
        destHost: "ai-gpu-lab01.campus.local",
        destPort: 443,
        protocol: "TLS/HTTPS",
        tlsVersion: "TLS 1.3",
        ja3Fingerprint: "771,4865-4866-4867-49195,0-23-65281,29-23-24",
        sni: "ai-gpu-lab01.campus.local",
        bytesIn: 48200,
        bytesOut: 14210,
        packetRate: 18,
        anomalyFlag: false,
        note: "Normal student HTTPS lab session (metadata only — payload remains encrypted)",
      },
      {
        id: "sim-flow-2",
        source: "SIMULATION_ADAPTER",
        isSimulated: true,
        timestamp: new Date(now - 42_000).toISOString(),
        srcIp: "185.220.101.42",
        destHost: "portal.campus.local",
        destPort: 443,
        protocol: "TLS/HTTPS",
        tlsVersion: "TLS 1.2",
        ja3Fingerprint: "a0e9f5d64349fb13191bc781f81f42e1",
        sni: "portal.campus.local",
        bytesIn: 6240,
        bytesOut: 18400,
        packetRate: 142,
        signature: "ET-SIM High-Rate TLS Handshake Burst",
        anomalyFlag: true,
        note: "Simulated anomalous request rate & older TLS fingerprint (no TLS payload decryption)",
      },
      {
        id: "sim-flow-3",
        source: "SIMULATION_ADAPTER",
        isSimulated: true,
        timestamp: new Date(now - 95_000).toISOString(),
        srcIp: "203.0.113.77",
        destHost: "cyber-range.campus.local",
        destPort: 2222,
        protocol: "SSH-over-TLS",
        tlsVersion: "TLS 1.3",
        ja3Fingerprint: "e7d705a3286e19ea42f587b344ee6865",
        sni: "cyber-range.campus.local",
        bytesIn: 910,
        bytesOut: 4320,
        packetRate: 88,
        signature: "ET-SIM Repeated Encrypted Auth Failures",
        anomalyFlag: true,
        note: "Simulated brute-force timing metadata inferred from handshake & session close cadence",
      },
      {
        id: "sim-flow-4",
        source: "SIMULATION_ADAPTER",
        isSimulated: true,
        timestamp: new Date(now - 160_000).toISOString(),
        srcIp: "192.168.10.44",
        destHost: "net-lab-core.campus.local",
        destPort: 443,
        protocol: "TLS/HTTPS",
        tlsVersion: "TLS 1.3",
        ja3Fingerprint: "771,4865-4866-4867-49195,0-23-65281,29-23-24",
        sni: "net-lab-core.campus.local",
        bytesIn: 129800,
        bytesOut: 22100,
        packetRate: 24,
        anomalyFlag: false,
        note: "Campus subnet traffic — normal flow volume & cipher suite",
      },
    ];
  }

  return {
    mode: activeMode,
    isSimulatedFallback,
    suricataAvailable,
    zeekAvailable,
    statusMessage,
    encryptedTrafficPolicy: [
      "Zero TLS payload decryption: AegisAccess never claims to inspect encrypted payloads without authorized termination.",
      "Application-layer logs post-TLS termination capture authentication outcomes, RBAC checks, and request patterns.",
      "Network-level metadata analysis tracks TLS version, SNI, JA3-style fingerprints, packet rate, and byte-ratio anomalies.",
      "Optional Suricata EVE JSON and Zeek conn.log/ssl.log adapters can run alongside the local engine via Docker Compose.",
    ],
    recentFlows,
  };
}
