"use client";

import React, { useEffect, useState } from "react";
import { Bell, CheckCheck, FilePlus2, CheckCircle2 } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  RiskBar,
  Select,
  SeverityBadge,
  StatusBadge,
} from "@/components/ui/primitives";
import { useAdminRealtime } from "@/components/admin/RealtimeProvider";
import { formatTimestamp } from "@/lib/utils";

interface AlertItem {
  id: string;
  alertCode: string;
  title: string;
  description: string;
  severity: string;
  riskScore: number;
  sourceIp: string;
  targetAccount: string | null;
  recommendedAction: string;
  status: string;
  isRead: boolean;
  isSimulated: boolean;
  createdAt: string;
  incident?: { id: string; incidentCode: string; status: string } | null;
}

export default function AlertCenterPage() {
  const { setUnreadCount, lastEventTick } = useAdminRealtime();
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [severity, setSeverity] = useState("ALL");
  const [status, setStatus] = useState("ALL");

  async function load() {
    const params = new URLSearchParams();
    if (severity !== "ALL") params.set("severity", severity);
    if (status !== "ALL") params.set("status", status);
    const res = await fetch(`/api/admin/alerts?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setAlerts(data.alerts || []);
      setUnreadCount(data.unreadCount ?? 0);
    }
  }

  useEffect(() => {
    load();
  }, [severity, status, lastEventTick]);

  async function updateAlert(id: string, body: Record<string, unknown>) {
    await fetch(`/api/admin/alerts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    load();
  }

  async function markAllRead() {
    await fetch("/api/admin/alerts", { method: "PATCH" });
    load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#d4af37]" /> Security Alert Center
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Triage, acknowledge, resolve, or escalate alerts into formal investigation incidents.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={markAllRead}>
          <CheckCheck className="w-3.5 h-3.5" /> Mark All Read
        </Button>
      </div>

      <Card>
        <CardContent className="p-4 flex flex-wrap gap-3">
          <Select className="w-44" value={severity} onChange={(e) => setSeverity(e.target.value)}>
            <option value="ALL">All Severities</option>
            <option value="CRITICAL">CRITICAL</option>
            <option value="HIGH">HIGH</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LOW">LOW</option>
          </Select>
          <Select className="w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="ALL">All Statuses</option>
            <option value="OPEN">OPEN</option>
            <option value="ACKNOWLEDGED">ACKNOWLEDGED</option>
            <option value="RESOLVED">RESOLVED</option>
          </Select>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {alerts.map((alert) => (
          <Card
            key={alert.id}
            className={
              !alert.isRead
                ? "border-[#d4af37]/40 bg-[#141310]"
                : "border-[#27272f]"
            }
          >
            <CardContent className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5 flex-1 min-w-[260px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge severity={alert.severity} />
                    <StatusBadge status={alert.status} />
                    <span className="font-mono text-xs text-zinc-400">{alert.alertCode}</span>
                    {alert.isSimulated && <Badge variant="default">SIMULATED</Badge>}
                    {!alert.isRead && <Badge variant="gold">UNREAD</Badge>}
                  </div>
                  <h3 className="text-sm font-bold text-white">{alert.title}</h3>
                  <p className="text-xs text-zinc-300 leading-relaxed">{alert.description}</p>
                  <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-zinc-400 pt-1">
                    <span>IP: <span className="text-zinc-200">{alert.sourceIp}</span></span>
                    <span>Target: <span className="text-zinc-200">{alert.targetAccount || "N/A"}</span></span>
                    <span>Detected: {formatTimestamp(alert.createdAt)}</span>
                  </div>
                  <p className="text-[11px] text-[#ecc94b]/90 pt-1">
                    Recommended Action: {alert.recommendedAction}
                  </p>
                </div>

                <div className="flex flex-col items-end gap-3">
                  <RiskBar score={alert.riskScore} />
                  <div className="flex flex-wrap gap-2">
                    {alert.status === "OPEN" && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => updateAlert(alert.id, { status: "ACKNOWLEDGED" })}
                      >
                        Acknowledge
                      </Button>
                    )}
                    {alert.status !== "RESOLVED" && (
                      <Button
                        size="sm"
                        variant="success"
                        onClick={() => updateAlert(alert.id, { status: "RESOLVED" })}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                      </Button>
                    )}
                    {!alert.incident ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => updateAlert(alert.id, { createIncident: true, isRead: true })}
                      >
                        <FilePlus2 className="w-3.5 h-3.5" /> Open Incident
                      </Button>
                    ) : (
                      <Badge variant="blue">{alert.incident.incidentCode}</Badge>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
