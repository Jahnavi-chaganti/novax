"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  LogIn,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Ban,
  MonitorSmartphone,
  ShieldAlert,
  ArrowRight,
  Radio,
  Database,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  RiskBar,
  SeverityBadge,
  StatusBadge,
} from "@/components/ui/primitives";
import { useAdminRealtime } from "@/components/admin/RealtimeProvider";
import { formatRelativeTime } from "@/lib/utils";

interface OverviewResponse {
  metrics: {
    totalStudents: number;
    totalLoginAttempts: number;
    successfulLogins: number;
    failedLogins: number;
    suspiciousActivities: number;
    blockedIpsCount: number;
    activeSessionsCount: number;
    criticalIncidents: number;
    unreadAlerts: number;
    pendingAccessRequests: number;
    openIncidents: number;
  };
  system: {
    database: string;
    dbProvider: string;
    networkIdsMode: string;
    isSimulatedIds: boolean;
  };
  recentAlerts: Array<{
    id: string;
    alertCode: string;
    title: string;
    severity: string;
    riskScore: number;
    sourceIp: string;
    targetAccount: string | null;
    status: string;
    createdAt: string;
  }>;
}

export default function AdminOverviewPage() {
  const { liveEvents, lastEventTick, connected } = useAdminRealtime();
  const [data, setData] = useState<OverviewResponse | null>(null);

  useEffect(() => {
    fetch("/api/admin/overview")
      .then((r) => r.json())
      .then(setData)
      .catch(() => {});
  }, [lastEventTick]);

  const m = data?.metrics;

  const kpis = [
    { label: "Registered Students", value: m?.totalStudents ?? 0, icon: Users, color: "text-sky-400" },
    { label: "Total Login Attempts", value: m?.totalLoginAttempts ?? 0, icon: LogIn, color: "text-zinc-300" },
    { label: "Successful Logins", value: m?.successfulLogins ?? 0, icon: CheckCircle2, color: "text-emerald-400" },
    { label: "Failed Login Attempts", value: m?.failedLogins ?? 0, icon: XCircle, color: "text-amber-400" },
    { label: "Suspicious Activities", value: m?.suspiciousActivities ?? 0, icon: AlertTriangle, color: "text-orange-400" },
    { label: "Blocked IP Addresses", value: m?.blockedIpsCount ?? 0, icon: Ban, color: "text-red-400" },
    { label: "Active Student Sessions", value: m?.activeSessionsCount ?? 0, icon: MonitorSmartphone, color: "text-[#d4af37]" },
    { label: "Critical Incidents", value: m?.criticalIncidents ?? 0, icon: ShieldAlert, color: "text-red-500" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#d4af37] font-semibold mb-1">
            Security Operations Center
          </p>
          <h1 className="text-2xl font-bold text-white">Real-Time Security Overview</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={connected ? "green" : "yellow"}>
            <Radio className="w-3 h-3" /> {connected ? "Live Telemetry Active" : "Syncing"}
          </Badge>
          <Badge variant="gold">
            <Database className="w-3 h-3" /> {data?.system?.dbProvider === "postgresql" ? "PostgreSQL" : "SQLite Fallback"}
          </Badge>
          <Badge variant={data?.system?.isSimulatedIds ? "default" : "green"}>
            IDS Adapter: {data?.system?.networkIdsMode || "SIMULATION"}
          </Badge>
        </div>
      </div>

      {/* 8 Required SOC KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="hover:border-[#d4af37]/30 transition-colors">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-medium text-zinc-400">{kpi.label}</span>
                  <Icon className={`w-4 h-4 ${kpi.color}`} />
                </div>
                <div className="text-2xl font-bold font-mono text-white">{kpi.value}</div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Quick Action Banner */}
      <Card className="border-[#d4af37]/30 bg-gradient-to-r from-[#111115] via-[#151412] to-[#111115]">
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs">
            <span className="font-semibold text-[#ecc94b]">Live Demo Ready:</span>{" "}
            <span className="text-zinc-300">
              Open the isolated Attack Simulator in another tab and fire a Credential Misuse or Brute-Force scenario to watch events stream here instantaneously.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/simulator">
              <Button variant="danger" size="sm">Open Attack Simulator</Button>
            </Link>
            <Link href="/admin/alerts">
              <Button variant="outline" size="sm">Alert Center ({m?.unreadAlerts ?? 0})</Button>
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* Live Feed + Recent Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-red-400 animate-pulse" /> Live Attack & Event Stream
            </CardTitle>
            <Link href="/admin/live">
              <Button variant="ghost" size="sm">
                Full Monitor <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#0d0d11] text-zinc-400 border-b border-[#22222a]">
                <tr>
                  <th className="text-left px-4 py-2.5">Type</th>
                  <th className="text-left px-3 py-2.5">Source IP</th>
                  <th className="text-left px-3 py-2.5">Target</th>
                  <th className="text-left px-3 py-2.5">Risk</th>
                  <th className="text-left px-3 py-2.5">Severity</th>
                  <th className="text-left px-3 py-2.5">Status</th>
                  <th className="text-right px-4 py-2.5">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e1e26]">
                {liveEvents.slice(0, 10).map((ev) => (
                  <tr key={ev.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-2.5 font-medium text-zinc-200 whitespace-nowrap">
                      {ev.eventType.replace(/_/g, " ")}{" "}
                      {ev.isSimulated && <Badge variant="default">SIM</Badge>}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-zinc-300">{ev.sourceIp}</td>
                    <td className="px-3 py-2.5 text-zinc-400 truncate max-w-[140px]">
                      {ev.targetEmail || "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      <RiskBar score={ev.riskScore} />
                    </td>
                    <td className="px-3 py-2.5">
                      <SeverityBadge severity={ev.severity} />
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge status={ev.status} />
                    </td>
                    <td className="px-4 py-2.5 text-right text-zinc-500 whitespace-nowrap">
                      {formatRelativeTime(ev.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Alerts</CardTitle>
            <Link href="/admin/alerts">
              <Button variant="ghost" size="sm">View All</Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {(data?.recentAlerts || []).slice(0, 6).map((a) => (
              <div
                key={a.id}
                className="rounded-lg bg-[#0a0a0e] border border-[#22222a] p-3 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <SeverityBadge severity={a.severity} />
                  <span className="font-mono text-[10px] text-zinc-500">{a.alertCode}</span>
                </div>
                <div className="font-medium text-zinc-200 line-clamp-1">{a.title}</div>
                <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                  <span>{a.sourceIp}</span>
                  <span>Risk {a.riskScore}</span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
