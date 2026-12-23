"use client";

import React, { useEffect, useState } from "react";
import { MonitorSmartphone, Trash2, CheckCircle2, XCircle } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  RiskBar,
} from "@/components/ui/primitives";
import { formatTimestamp } from "@/lib/utils";

interface SessionItem {
  id: string;
  ipAddress: string;
  deviceLabel: string;
  tlsVersion: string;
  riskScore: number;
  isRevoked: boolean;
  revokedReason: string | null;
  lastActivityAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

interface LoginAttemptItem {
  id: string;
  ipAddress: string;
  success: boolean;
  failureReason: string | null;
  source: string;
  isSuspicious: boolean;
  riskScore: number;
  createdAt: string;
}

export default function StudentSessionsPage() {
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [history, setHistory] = useState<LoginAttemptItem[]>([]);

  async function load() {
    const res = await fetch("/api/student/sessions");
    const data = await res.json();
    setSessions(data.sessions || []);
    setHistory(data.loginHistory || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function revoke(id: string) {
    await fetch(`/api/student/sessions/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Sessions & Login History</h1>
        <p className="text-xs text-zinc-400 mt-1">
          Inspect active server-side tokens and immediately revoke unrecognized sessions.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MonitorSmartphone className="w-4 h-4 text-[#d4af37]" /> Sessions
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#0d0d11] text-zinc-400 border-b border-[#22222a]">
              <tr>
                <th className="text-left px-5 py-3">Device / Client</th>
                <th className="text-left px-4 py-3">IP Address</th>
                <th className="text-left px-4 py-3">TLS</th>
                <th className="text-left px-4 py-3">Risk</th>
                <th className="text-left px-4 py-3">State</th>
                <th className="text-left px-4 py-3">Last Activity</th>
                <th className="text-right px-5 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e1e26]">
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td className="px-5 py-3 text-zinc-200 font-medium">
                    {s.deviceLabel}{" "}
                    {s.isCurrent && <Badge variant="gold">Current</Badge>}
                  </td>
                  <td className="px-4 py-3 font-mono text-zinc-300">{s.ipAddress}</td>
                  <td className="px-4 py-3 font-mono text-zinc-400">{s.tlsVersion}</td>
                  <td className="px-4 py-3">
                    <RiskBar score={s.riskScore} />
                  </td>
                  <td className="px-4 py-3">
                    {s.isRevoked ? (
                      <Badge variant="default">Revoked</Badge>
                    ) : (
                      <Badge variant="green">Active</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-zinc-400">{formatTimestamp(s.lastActivityAt)}</td>
                  <td className="px-5 py-3 text-right">
                    {!s.isRevoked && (
                      <Button variant="danger" size="sm" onClick={() => revoke(s.id)}>
                        <Trash2 className="w-3 h-3" /> Revoke
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Authentication History</CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#0d0d11] text-zinc-400 border-b border-[#22222a]">
              <tr>
                <th className="text-left px-5 py-3">Outcome</th>
                <th className="text-left px-4 py-3">Source IP</th>
                <th className="text-left px-4 py-3">Origin</th>
                <th className="text-left px-4 py-3">Risk Score</th>
                <th className="text-left px-4 py-3">Details</th>
                <th className="text-right px-5 py-3">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e1e26]">
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="px-5 py-3">
                    {h.success ? (
                      <Badge variant="green">
                        <CheckCircle2 className="w-3 h-3" /> Success
                      </Badge>
                    ) : (
                      <Badge variant="red">
                        <XCircle className="w-3 h-3" /> Failed
                      </Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-zinc-300">{h.ipAddress}</td>
                  <td className="px-4 py-3">
                    <Badge variant={h.source === "SIMULATOR" ? "gold" : "default"}>
                      {h.source}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <RiskBar score={h.riskScore} />
                  </td>
                  <td className="px-4 py-3 text-zinc-400">
                    {h.failureReason || (h.isSuspicious ? "Flagged unusual pattern" : "Normal login")}
                  </td>
                  <td className="px-5 py-3 text-right text-zinc-400">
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
