"use client";

import React, { useEffect, useState } from "react";
import {
  TerminalSquare,
  Play,
  KeyRound,
  Flame,
  AlertOctagon,
  Globe,
  Lock,
  Code2,
  Cookie,
  CheckCircle2,
  ShieldAlert,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  RiskBar,
  Select,
  SeverityBadge,
  StatusBadge,
} from "@/components/ui/primitives";
import { formatTimestamp } from "@/lib/utils";

interface TargetAccount {
  id: string;
  email: string;
  status: string;
  lastLoginIp: string | null;
  studentProfile: {
    studentId: string;
    fullName: string;
    department: string;
  } | null;
}

interface LabTarget {
  id: string;
  code: string;
  name: string;
  accessLevel: string;
}

interface SimulationResult {
  id: string;
  simulationType: string;
  name: string;
  targetAccount: string;
  simulatedIp: string;
  attemptCount: number;
  requestResult: string;
  detectionStatus: string;
  riskScore: number;
  severity: string;
  triggeredRules: Array<string | { id: string; name: string; points?: number }>;
  adminNotified: boolean;
  preventionAction: string;
  payloadPreview: string | null;
  alertCode?: string | null;
  createdAt: string;
}

const SIM_MODULES = [
  {
    id: "CREDENTIAL_MISUSE",
    label: "Credential Misuse",
    desc: "Valid synthetic credential used from an unrecognized external IP",
    icon: KeyRound,
    defaultIp: "185.220.101.42",
  },
  {
    id: "BRUTE_FORCE",
    label: "Brute-Force Attack",
    desc: "Repeated invalid password burst triggering threshold & IP block",
    icon: Flame,
    defaultIp: "203.0.113.77",
  },
  {
    id: "MULTI_FAILED_LOGIN",
    label: "Multiple Failed Logins",
    desc: "Configurable failed attempts against a synthetic student account",
    icon: AlertOctagon,
    defaultIp: "198.51.100.23",
  },
  {
    id: "SUSPICIOUS_IP",
    label: "Suspicious IP Probe",
    desc: "Login attempt originating from configurable high-risk IP range",
    icon: Globe,
    defaultIp: "91.240.118.55",
  },
  {
    id: "UNAUTHORIZED_ACCESS",
    label: "Unauthorized Lab Access",
    desc: "Access attempt to a restricted laboratory resource without grant",
    icon: Lock,
    defaultIp: "198.51.100.88",
  },
  {
    id: "SQL_INJECTION",
    label: "SQLi Pattern Probe (Safe)",
    desc: "Non-executing SQLi test string evaluated by input validation regexes",
    icon: Code2,
    defaultIp: "45.155.205.91",
  },
  {
    id: "SESSION_SECURITY",
    label: "Session Security Test",
    desc: "Present invalid, expired, or revoked session token to backend",
    icon: Cookie,
    defaultIp: "192.0.2.99",
  },
];

const IP_PRESETS = [
  { label: "Tor Exit (185.220.101.42)", ip: "185.220.101.42" },
  { label: "Botnet Sim (203.0.113.77)", ip: "203.0.113.77" },
  { label: "Scanner Sim (45.155.205.91)", ip: "45.155.205.91" },
  { label: "External TEST-NET (198.51.100.23)", ip: "198.51.100.23" },
  { label: "VPN Gateway (192.0.2.15)", ip: "192.0.2.15" },
];

const SQLI_PAYLOADS = [
  "' OR 1=1 --",
  "admin'--",
  "' UNION SELECT null, username, password FROM users --",
  "1; DROP TABLE users; --",
  "' OR SLEEP(5) --",
];

export default function SimulatorPage() {
  const [accounts, setAccounts] = useState<TargetAccount[]>([]);
  const [labs, setLabs] = useState<LabTarget[]>([]);
  const [history, setHistory] = useState<SimulationResult[]>([]);
  const [activeType, setActiveType] = useState("CREDENTIAL_MISUSE");
  const [targetAccount, setTargetAccount] = useState("student@institution.test");
  const [simulatedIp, setSimulatedIp] = useState("185.220.101.42");
  const [attemptCount, setAttemptCount] = useState(6);
  const [intervalMs, setIntervalMs] = useState(60);
  const [labResourceId, setLabResourceId] = useState("");
  const [payload, setPayload] = useState(SQLI_PAYLOADS[0]);
  const [sessionTestMode, setSessionTestMode] = useState<"INVALID" | "EXPIRED" | "REVOKED">("REVOKED");
  const [running, setRunning] = useState(false);
  const [latest, setLatest] = useState<SimulationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadTargetsAndHistory() {
    const [tRes, hRes] = await Promise.all([
      fetch("/api/simulator/targets").then((r) => r.json()),
      fetch("/api/simulator/history").then((r) => r.json()),
    ]);
    setAccounts(tRes.testAccounts || []);
    setLabs(tRes.labs || []);
    setHistory(hRes.history || []);
    if (!targetAccount && tRes.testAccounts?.length) {
      setTargetAccount(tRes.testAccounts[0].email);
    }
    if (!labResourceId && tRes.labs?.length) {
      const restricted = tRes.labs.find((l: LabTarget) => l.accessLevel !== "STUDENT");
      setLabResourceId(restricted?.id || tRes.labs[0].id);
    }
  }

  useEffect(() => {
    loadTargetsAndHistory();
  }, []);

  function selectModule(modId: string) {
    setActiveType(modId);
    const mod = SIM_MODULES.find((m) => m.id === modId);
    if (mod) setSimulatedIp(mod.defaultIp);
  }

  async function runSimulation(e: React.FormEvent) {
    e.preventDefault();
    setRunning(true);
    setError(null);
    try {
      const res = await fetch("/api/simulator/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          simulationType: activeType,
          targetAccount,
          simulatedIp,
          attemptCount,
          intervalMs,
          labResourceId,
          payload,
          sessionTestMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Simulation failed");
        return;
      }
      setLatest(data.simulation);
      loadTargetsAndHistory();
    } catch {
      setError("Network error while contacting backend IDS engine.");
    } finally {
      setRunning(false);
    }
  }

  const activeMeta = SIM_MODULES.find((m) => m.id === activeType)!;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.22em] text-red-400 font-semibold mb-1">
            Isolated Penetration Testing Console
          </p>
          <h1 className="text-2xl font-bold text-white">Attack Simulation Control Panel</h1>
          <p className="text-xs text-zinc-400 mt-1">
            Every simulation dispatches genuine backend telemetry through the IDS detection engine, IPS preventer, database, and live Admin SOC SSE stream.
          </p>
        </div>
      </div>

      {/* Scenario Selector Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2.5">
        {SIM_MODULES.map((mod) => {
          const Icon = mod.icon;
          const selected = activeType === mod.id;
          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => selectModule(mod.id)}
              className={`rounded-xl p-3 text-left border transition-all cursor-pointer ${
                selected
                  ? "bg-red-500/15 border-red-500/60 text-white"
                  : "bg-[#111115] border-[#27272f] text-zinc-400 hover:border-red-500/35 hover:text-zinc-200"
              }`}
            >
              <Icon className={`w-4 h-4 mb-2 ${selected ? "text-red-400" : "text-zinc-500"}`} />
              <div className="text-[11px] font-semibold leading-tight">{mod.label}</div>
            </button>
          );
        })}
      </div>

      {/* Configuration + Live Latest Result */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <Card className="lg:col-span-3 border-red-500/25">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-red-300">
              <TerminalSquare className="w-4 h-4" /> Configure: {activeMeta.label}
            </CardTitle>
            <Badge variant="red">Local Synthetic Only</Badge>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-zinc-400 mb-5">{activeMeta.desc}</p>

            {error && (
              <div className="mb-4 rounded-lg bg-red-500/10 border border-red-500/35 p-3 text-xs text-red-300">
                {error}
              </div>
            )}

            <form onSubmit={runSimulation} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-300 mb-1.5">
                    Synthetic Target Account
                  </label>
                  <Select
                    value={targetAccount}
                    onChange={(e) => setTargetAccount(e.target.value)}
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.email}>
                        {a.studentProfile?.fullName || a.email} ({a.email})
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <label className="block text-xs text-zinc-300 mb-1.5">
                    Simulated Source IP
                  </label>
                  <Input
                    value={simulatedIp}
                    onChange={(e) => setSimulatedIp(e.target.value)}
                    placeholder="185.220.101.42"
                    required
                  />
                </div>
              </div>

              {/* Quick IP Presets */}
              <div className="flex flex-wrap gap-1.5">
                {IP_PRESETS.map((p) => (
                  <button
                    key={p.ip}
                    type="button"
                    onClick={() => setSimulatedIp(p.ip)}
                    className="px-2 py-1 rounded bg-[#0a0a0e] border border-[#2c2c36] hover:border-[#d4af37]/50 text-[10px] font-mono text-zinc-300 cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {(activeType === "BRUTE_FORCE" || activeType === "MULTI_FAILED_LOGIN") && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-zinc-300 mb-1.5">
                      Failed Attempt Count (2–12)
                    </label>
                    <Input
                      type="number"
                      min={2}
                      max={12}
                      value={attemptCount}
                      onChange={(e) => setAttemptCount(Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-300 mb-1.5">
                      Attempt Frequency (ms interval)
                    </label>
                    <Input
                      type="number"
                      min={0}
                      max={1000}
                      value={intervalMs}
                      onChange={(e) => setIntervalMs(Number(e.target.value))}
                    />
                  </div>
                </div>
              )}

              {activeType === "UNAUTHORIZED_ACCESS" && (
                <div>
                  <label className="block text-xs text-zinc-300 mb-1.5">
                    Protected Laboratory Resource
                  </label>
                  <Select
                    value={labResourceId}
                    onChange={(e) => setLabResourceId(e.target.value)}
                  >
                    {labs.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.code} — {l.name} [{l.accessLevel}]
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              {activeType === "SQL_INJECTION" && (
                <div className="space-y-2">
                  <label className="block text-xs text-zinc-300">
                    Non-Executing Test Payload String
                  </label>
                  <Input
                    className="font-mono"
                    value={payload}
                    onChange={(e) => setPayload(e.target.value)}
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {SQLI_PAYLOADS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPayload(p)}
                        className="px-2 py-1 rounded bg-[#0a0a0e] border border-[#2c2c36] hover:border-red-500/40 text-[10px] font-mono text-zinc-400 cursor-pointer"
                      >
                        {p.slice(0, 28)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeType === "SESSION_SECURITY" && (
                <div>
                  <label className="block text-xs text-zinc-300 mb-1.5">
                    Session Failure Mode
                  </label>
                  <Select
                    value={sessionTestMode}
                    onChange={(e) => setSessionTestMode(e.target.value as "INVALID" | "EXPIRED" | "REVOKED")}
                  >
                    <option value="REVOKED">Revoked Session Token Reuse</option>
                    <option value="EXPIRED">Expired Session Token Reuse</option>
                    <option value="INVALID">Forged / Invalid Token Presentation</option>
                  </Select>
                </div>
              )}

              <Button type="submit" variant="danger" size="lg" disabled={running} className="w-full">
                <Play className="w-4 h-4" />
                {running ? "Dispatching Through IDS/IPS Pipeline..." : `Execute ${activeMeta.label}`}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Latest Simulation Result Telemetry */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#d4af37]" /> Latest Detection Result
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!latest ? (
              <div className="py-12 text-center text-xs text-zinc-500">
                Execute a simulation to inspect live backend risk scoring, triggered IDS rules, IPS enforcement, and Admin notification status.
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <SeverityBadge severity={latest.severity} />
                  <StatusBadge status={latest.detectionStatus} />
                  {latest.alertCode && <Badge variant="gold">{latest.alertCode}</Badge>}
                </div>

                <div>
                  <div className="text-sm font-bold text-white">{latest.name}</div>
                  <div className="font-mono text-[11px] text-zinc-400 mt-1">
                    {latest.requestResult}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-lg bg-[#0a0a0e] border border-[#22222a] p-3">
                  <div>
                    <div className="text-[10px] text-zinc-500 uppercase">Risk Score</div>
                    <div className="mt-1"><RiskBar score={latest.riskScore} /></div>
                  </div>
                  <div>
                    <div className="text-[10px] text-zinc-500 uppercase">Admin Notified</div>
                    <div className="mt-1 flex items-center gap-1 font-semibold text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {latest.adminNotified ? "YES (SSE Pushed)" : "Logged Only"}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1.5">
                    Triggered IDS Rules
                  </div>
                  <div className="space-y-1">
                    {latest.triggeredRules.map((r, i) => (
                      <div
                        key={i}
                        className="rounded bg-[#0a0a0e] border border-[#22222a] px-2.5 py-1.5 font-mono text-[11px] text-zinc-200"
                      >
                        {typeof r === "string" ? r : `${r.id}: ${r.name} (+${r.points ?? 0})`}
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1">
                    IPS Prevention Executed
                  </div>
                  <div className="font-mono text-[11px] text-[#ecc94b]">
                    {latest.preventionAction}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Simulation Execution History */}
      <Card>
        <CardHeader>
          <CardTitle>Attack Simulation History ({history.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#0d0d11] text-zinc-400 border-b border-[#22222a]">
              <tr>
                <th className="text-left px-4 py-3">Simulation Name</th>
                <th className="text-left px-3 py-3">Target</th>
                <th className="text-left px-3 py-3">Sim IP</th>
                <th className="text-left px-3 py-3">Risk</th>
                <th className="text-left px-3 py-3">Status</th>
                <th className="text-left px-3 py-3">Prevention Action</th>
                <th className="text-left px-3 py-3">Admin</th>
                <th className="text-right px-4 py-3">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e1e26]">
              {history.map((h) => (
                <tr key={h.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <div className="font-medium text-zinc-100">{h.name}</div>
                    <div className="text-[11px] text-zinc-500">{h.requestResult}</div>
                  </td>
                  <td className="px-3 py-3 font-mono text-zinc-300">{h.targetAccount}</td>
                  <td className="px-3 py-3 font-mono text-zinc-300">{h.simulatedIp}</td>
                  <td className="px-3 py-3"><RiskBar score={h.riskScore} /></td>
                  <td className="px-3 py-3"><StatusBadge status={h.detectionStatus} /></td>
                  <td className="px-3 py-3 font-mono text-[10px] text-[#ecc94b] max-w-[200px]">
                    {h.preventionAction}
                  </td>
                  <td className="px-3 py-3">
                    <Badge variant={h.adminNotified ? "green" : "default"}>
                      {h.adminNotified ? "Notified" : "Logged"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-[11px] text-zinc-500 whitespace-nowrap">
                    {formatTimestamp(h.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
