"use client";

import React, { useEffect, useState } from "react";
import { Globe, Ban, Unlock, ShieldAlert } from "lucide-react";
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
  StatusBadge,
} from "@/components/ui/primitives";
import { formatTimestamp } from "@/lib/utils";
import { useAdminRealtime } from "@/components/admin/RealtimeProvider";

interface IpRow {
  ipAddress: string;
  totalEvents: number;
  failedLogins: number;
  successfulLogins: number;
  maxRiskScore: number;
  lastSeenAt: string;
  isBlocked: boolean;
  blockedRecordId: string | null;
  expiresAt: string | null;
  reputation: string;
  country: string;
  city: string;
  isp: string;
  note: string;
}

export default function IpMonitoringPage() {
  const { lastEventTick } = useAdminRealtime();
  const [ips, setIps] = useState<IpRow[]>([]);
  const [ipAddress, setIpAddress] = useState("");
  const [reason, setReason] = useState("");
  const [severity, setSeverity] = useState("HIGH");
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/admin/ips");
    if (res.ok) {
      const data = await res.json();
      setIps(data.ipActivity || []);
    }
  }

  useEffect(() => {
    load();
  }, [lastEventTick]);

  async function handleBlock(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch("/api/admin/ips/block", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ipAddress, reason, severity, durationMinutes }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback(data.error || "Failed to block IP");
    } else {
      setFeedback(`Blocked ${ipAddress} for ${durationMinutes} minutes.`);
      setIpAddress("");
      setReason("");
      load();
    }
  }

  async function quickBlock(ip: string) {
    await fetch("/api/admin/ips/block", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ipAddress: ip,
        reason: "Manually blocked from SOC IP Monitoring console",
        severity: "HIGH",
        durationMinutes: 60,
      }),
    });
    load();
  }

  async function unblock(recordId: string) {
    await fetch(`/api/admin/ips/${recordId}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Globe className="w-5 h-5 text-[#d4af37]" /> IP Address Monitoring & IPS Blocklist
        </h1>
        <p className="text-xs text-zinc-400 mt-1">
          Privacy-conscious offline IP reputation, failed-login tracking, and backend-enforced temporary blocking.
        </p>
      </div>

      {/* Manual Block Form */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-400" /> Manually Block IP Address
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleBlock} className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <Input
              placeholder="e.g. 198.51.100.44"
              value={ipAddress}
              onChange={(e) => setIpAddress(e.target.value)}
              required
            />
            <Input
              className="md:col-span-2"
              placeholder="Reason for temporary IPS block..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
            <Select value={severity} onChange={(e) => setSeverity(e.target.value)}>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
              <option value="CRITICAL">CRITICAL</option>
            </Select>
            <div className="flex gap-2">
              <Input
                type="number"
                min={1}
                max={10080}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                title="Duration in minutes"
              />
              <Button type="submit" variant="danger">
                <Ban className="w-3.5 h-3.5" /> Block
              </Button>
            </div>
          </form>
          {feedback && <p className="text-xs text-[#ecc94b] mt-2">{feedback}</p>}
        </CardContent>
      </Card>

      {/* IP Activity Table */}
      <Card>
        <CardHeader>
          <CardTitle>Observed Source IPs ({ips.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#0d0d11] text-zinc-400 border-b border-[#22222a]">
              <tr>
                <th className="text-left px-4 py-3">IP Address</th>
                <th className="text-left px-3 py-3">Reputation</th>
                <th className="text-left px-3 py-3">Location / Network (Local Intel)</th>
                <th className="text-left px-3 py-3">Events</th>
                <th className="text-left px-3 py-3">Failed</th>
                <th className="text-left px-3 py-3">Max Risk</th>
                <th className="text-left px-3 py-3">Status</th>
                <th className="text-left px-3 py-3">Last Seen</th>
                <th className="text-right px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e1e26]">
              {ips.map((row) => (
                <tr key={row.ipAddress} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-mono font-medium text-zinc-100 whitespace-nowrap">
                    {row.ipAddress}
                  </td>
                  <td className="px-3 py-3">
                    <Badge
                      variant={
                        row.reputation === "MALICIOUS" || row.reputation === "TOR_EXIT"
                          ? "red"
                          : row.reputation === "SUSPICIOUS"
                            ? "yellow"
                            : row.reputation === "CLEAN"
                              ? "green"
                              : "default"
                      }
                    >
                      {row.reputation}
                    </Badge>
                  </td>
                  <td className="px-3 py-3 text-zinc-300">
                    <div>{row.country}</div>
                    <div className="text-[10px] text-zinc-500">{row.isp}</div>
                  </td>
                  <td className="px-3 py-3 font-mono text-zinc-200">{row.totalEvents}</td>
                  <td className="px-3 py-3 font-mono text-amber-300">{row.failedLogins}</td>
                  <td className="px-3 py-3">
                    <RiskBar score={row.maxRiskScore} />
                  </td>
                  <td className="px-3 py-3">
                    {row.isBlocked ? (
                      <div>
                        <StatusBadge status="BLOCKED" />
                        {row.expiresAt && (
                          <div className="text-[10px] text-zinc-500 mt-0.5">
                            until {formatTimestamp(row.expiresAt)}
                          </div>
                        )}
                      </div>
                    ) : (
                      <StatusBadge status="ALLOWED" />
                    )}
                  </td>
                  <td className="px-3 py-3 text-[11px] font-mono text-zinc-400 whitespace-nowrap">
                    {formatTimestamp(row.lastSeenAt)}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {row.isBlocked && row.blockedRecordId ? (
                      <Button variant="success" size="sm" onClick={() => unblock(row.blockedRecordId!)}>
                        <Unlock className="w-3 h-3" /> Unblock
                      </Button>
                    ) : row.ipAddress !== "127.0.0.1" && row.ipAddress !== "::1" ? (
                      <Button variant="danger" size="sm" onClick={() => quickBlock(row.ipAddress)}>
                        <Ban className="w-3 h-3" /> Block
                      </Button>
                    ) : (
                      <span className="text-[11px] text-zinc-600">Loopback</span>
                    )}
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
