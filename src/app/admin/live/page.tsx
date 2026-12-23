"use client";

import React, { useEffect, useState } from "react";
import { Radio, Search, RefreshCw } from "lucide-react";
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
import { useAdminRealtime } from "@/components/admin/RealtimeProvider";
import { formatTimestamp } from "@/lib/utils";

interface EventRow {
  id: string;
  eventType: string;
  sourceIp: string;
  targetEmail: string | null;
  severity: string;
  riskScore: number;
  detectionReason: string;
  automatedAction: string;
  status: string;
  isSimulated: boolean;
  telemetrySource: string;
  createdAt: string;
}

export default function LiveAttackMonitorPage() {
  const { connected, lastEventTick } = useAdminRealtime();
  const [events, setEvents] = useState<EventRow[]>([]);
  const [severity, setSeverity] = useState("ALL");
  const [search, setSearch] = useState("");

  async function load() {
    const params = new URLSearchParams();
    if (severity !== "ALL") params.set("severity", severity);
    if (search.trim()) params.set("search", search.trim());
    const res = await fetch(`/api/admin/live-events?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setEvents(data.events || []);
    }
  }

  useEffect(() => {
    load();
  }, [severity, lastEventTick]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <Radio className="w-5 h-5 text-red-400 animate-pulse" /> Live Attack Monitoring
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Real-time Server-Sent Events (SSE) telemetry from authentication, lab RBAC, and isolated attack simulations.
          </p>
        </div>
        <Badge variant={connected ? "green" : "yellow"}>
          {connected ? "Connected · Real-Time Push" : "Reconnecting"}
        </Badge>
      </div>

      <Card>
        <CardContent className="p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
            <Input
              className="pl-9"
              placeholder="Search IP address, target email, or detection rule..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && load()}
            />
          </div>
          <Select className="w-44" value={severity} onChange={(e) => setSeverity(e.target.value)}>
            <option value="ALL">All Severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </Select>
          <Button variant="secondary" onClick={load}>
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Security Event Stream ({events.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#0d0d11] text-zinc-400 border-b border-[#22222a]">
              <tr>
                <th className="text-left px-4 py-3">Attack / Event Type</th>
                <th className="text-left px-3 py-3">Source IP</th>
                <th className="text-left px-3 py-3">Target Account</th>
                <th className="text-left px-3 py-3">Timestamp</th>
                <th className="text-left px-3 py-3">Severity</th>
                <th className="text-left px-3 py-3">Risk</th>
                <th className="text-left px-3 py-3">Detection Reason</th>
                <th className="text-left px-3 py-3">Status</th>
                <th className="text-left px-4 py-3">Automated Response</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e1e26]">
              {events.map((ev) => (
                <tr key={ev.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-medium text-zinc-100 whitespace-nowrap">
                    {ev.eventType.replace(/_/g, " ")}{" "}
                    {ev.isSimulated && <Badge variant="default">SIM</Badge>}
                  </td>
                  <td className="px-3 py-3 font-mono text-zinc-300 whitespace-nowrap">{ev.sourceIp}</td>
                  <td className="px-3 py-3 text-zinc-300 truncate max-w-[150px]">
                    {ev.targetEmail || "—"}
                  </td>
                  <td className="px-3 py-3 font-mono text-[11px] text-zinc-400 whitespace-nowrap">
                    {formatTimestamp(ev.createdAt)}
                  </td>
                  <td className="px-3 py-3">
                    <SeverityBadge severity={ev.severity} />
                  </td>
                  <td className="px-3 py-3">
                    <RiskBar score={ev.riskScore} />
                  </td>
                  <td className="px-3 py-3 text-zinc-400 max-w-xs">{ev.detectionReason}</td>
                  <td className="px-3 py-3">
                    <StatusBadge status={ev.status} />
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[#ecc94b]">
                    {ev.automatedAction}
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
