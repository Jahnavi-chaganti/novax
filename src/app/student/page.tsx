"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Server,
  MonitorSmartphone,
  Clock,
  ArrowRight,
  Lock,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  SeverityBadge,
  StatusBadge,
} from "@/components/ui/primitives";
import { formatRelativeTime, formatTimestamp } from "@/lib/utils";

interface DashboardData {
  user: {
    email: string;
    role: string;
    status: string;
    lastLoginAt: string | null;
    lastLoginIp: string | null;
    studentProfile?: {
      studentId: string;
      fullName: string;
      department: string;
      academicYear: string;
      remoteAccessEnabled: boolean;
      securityScore: number;
    } | null;
  };
  activeSessions: Array<{
    id: string;
    ipAddress: string;
    deviceLabel: string;
    tlsVersion: string;
    lastActivityAt: string;
    isCurrent: boolean;
  }>;
  labs: Array<{
    id: string;
    code: string;
    name: string;
    category: string;
    status: string;
    accessLevel: string;
    authorized: boolean;
  }>;
  recentActivity: Array<{
    id: string;
    eventType: string;
    sourceIp: string;
    severity: string;
    riskScore: number;
    status: string;
    detectionReason: string;
    isSimulated: boolean;
    createdAt: string;
  }>;
}

export default function StudentDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/student/dashboard")
      .then((r) => r.json())
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return <div className="text-sm text-zinc-400 py-12">Loading student dashboard...</div>;
  }

  const profile = data.user.studentProfile;

  return (
    <div className="space-y-6">
      {/* Header Welcome */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-emerald-400 font-semibold mb-1">
            Authorized Student Workspace
          </p>
          <h1 className="text-2xl font-bold text-white">
            Welcome back, {profile?.fullName || data.user.email}
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Student ID: <span className="font-mono text-zinc-200">{profile?.studentId || "N/A"}</span> ·{" "}
            {profile?.department || "Institutional Account"} · {profile?.academicYear || ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={data.user.status} />
          <Badge variant={profile?.remoteAccessEnabled ? "green" : "yellow"}>
            {profile?.remoteAccessEnabled ? "Remote Access Enabled" : "Remote Access Pending"}
          </Badge>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
              <span>Account Security Score</span>
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-2xl font-bold text-white">
              {profile?.securityScore ?? 100}
              <span className="text-xs font-normal text-zinc-500"> / 100</span>
            </div>
            <div className="text-[11px] text-emerald-400 mt-1">Protected by IDS/IPS</div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
              <span>Active Sessions</span>
              <MonitorSmartphone className="w-4 h-4 text-[#d4af37]" />
            </div>
            <div className="text-2xl font-bold text-white">{data.activeSessions.length}</div>
            <div className="text-[11px] text-zinc-400 mt-1">HTTP-only server-side tokens</div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
              <span>Authorized Labs</span>
              <Server className="w-4 h-4 text-sky-400" />
            </div>
            <div className="text-2xl font-bold text-white">
              {data.labs.filter((l) => l.authorized).length}
              <span className="text-xs font-normal text-zinc-500"> / {data.labs.length}</span>
            </div>
            <div className="text-[11px] text-zinc-400 mt-1">RBAC-enforced resources</div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
              <span>Last Authenticated</span>
              <Clock className="w-4 h-4 text-zinc-400" />
            </div>
            <div className="text-sm font-semibold text-white">
              {formatTimestamp(data.user.lastLoginAt)}
            </div>
            <div className="text-[11px] font-mono text-zinc-400 mt-1">
              IP: {data.user.lastLoginIp || "127.0.0.1"}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Labs + Active Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Institutional Laboratory Resources</CardTitle>
            <Link href="/student/labs">
              <Button variant="ghost" size="sm">
                View All Labs <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-[#22222a]">
              {data.labs.map((lab) => (
                <div key={lab.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-zinc-100">{lab.name}</span>
                      <span className="text-[10px] font-mono text-zinc-500">{lab.code}</span>
                    </div>
                    <div className="text-xs text-zinc-400 mt-0.5">{lab.category}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {lab.authorized ? (
                      <Badge variant="green">
                        <CheckCircle2 className="w-3 h-3" /> Authorized
                      </Badge>
                    ) : (
                      <Badge variant="gold">
                        <Lock className="w-3 h-3" /> {lab.accessLevel}
                      </Badge>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Active Sessions</CardTitle>
            <Link href="/student/sessions">
              <Button variant="ghost" size="sm">Manage</Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.activeSessions.map((s) => (
              <div
                key={s.id}
                className="rounded-lg bg-[#0a0a0e] border border-[#22222a] p-3 text-xs"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-medium text-zinc-200">{s.deviceLabel}</span>
                  {s.isCurrent && <Badge variant="gold">Current</Badge>}
                </div>
                <div className="font-mono text-[11px] text-zinc-400">
                  {s.ipAddress} · {s.tlsVersion}
                </div>
                <div className="text-[10px] text-zinc-500 mt-1">
                  Active {formatRelativeTime(s.lastActivityAt)}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Recent Account Security Activity */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Account Security Activity</CardTitle>
          <span className="text-[11px] text-zinc-500">Live IDS telemetry for your account</span>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#0d0d11] text-zinc-400 border-b border-[#22222a]">
              <tr>
                <th className="text-left px-5 py-3 font-medium">Event</th>
                <th className="text-left px-4 py-3 font-medium">Source IP</th>
                <th className="text-left px-4 py-3 font-medium">Severity</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-left px-4 py-3 font-medium">Detection Summary</th>
                <th className="text-right px-5 py-3 font-medium">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e1e26]">
              {data.recentActivity.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-zinc-500">
                    No security events recorded for this account yet.
                  </td>
                </tr>
              ) : (
                data.recentActivity.map((ev) => (
                  <tr key={ev.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-3 font-medium text-zinc-200 flex items-center gap-2">
                      {ev.riskScore >= 40 ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-orange-400" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                      {ev.eventType.replace(/_/g, " ")}
                      {ev.isSimulated && <Badge variant="default">SIM</Badge>}
                    </td>
                    <td className="px-4 py-3 font-mono text-zinc-300">{ev.sourceIp}</td>
                    <td className="px-4 py-3">
                      <SeverityBadge severity={ev.severity} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={ev.status} />
                    </td>
                    <td className="px-4 py-3 text-zinc-400 max-w-xs truncate">
                      {ev.detectionReason}
                    </td>
                    <td className="px-5 py-3 text-right text-zinc-500">
                      {formatRelativeTime(ev.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
