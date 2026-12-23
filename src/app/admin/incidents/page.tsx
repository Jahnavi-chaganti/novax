"use client";

import React, { useEffect, useState } from "react";
import { FileWarning, Download, Plus, CheckCircle2, MessageSquarePlus } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  RiskBar,
  SeverityBadge,
  StatusBadge,
  Textarea,
} from "@/components/ui/primitives";
import { formatTimestamp } from "@/lib/utils";
import { useAdminRealtime } from "@/components/admin/RealtimeProvider";

interface Incident {
  id: string;
  incidentCode: string;
  title: string;
  summary: string;
  severity: string;
  status: string;
  sourceIp: string;
  targetAccount: string | null;
  riskScore: number;
  resolutionSummary: string | null;
  isSimulated: boolean;
  createdAt: string;
  resolvedAt: string | null;
  notes: Array<{ author: string; note: string; timestamp: string }>;
}

export default function IncidentsPage() {
  const { lastEventTick } = useAdminRealtime();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [showCreate, setShowCreate] = useState(false);
  const [newForm, setNewForm] = useState({
    title: "",
    summary: "",
    severity: "HIGH",
    sourceIp: "198.51.100.23",
    targetAccount: "student@institution.test",
  });

  async function load() {
    const res = await fetch("/api/admin/incidents");
    if (res.ok) {
      const data = await res.json();
      setIncidents(data.incidents || []);
    }
  }

  useEffect(() => {
    load();
  }, [lastEventTick]);

  async function updateIncident(id: string, body: Record<string, unknown>) {
    await fetch(`/api/admin/incidents/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setNoteDrafts((d) => ({ ...d, [id]: "" }));
    load();
  }

  async function createIncident(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/incidents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...newForm, riskScore: newForm.severity === "CRITICAL" ? 85 : 55 }),
    });
    if (res.ok) {
      setShowCreate(false);
      setNewForm({ title: "", summary: "", severity: "HIGH", sourceIp: "", targetAccount: "" });
      load();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <FileWarning className="w-5 h-5 text-[#d4af37]" /> Security Incident Management
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Investigate, annotate, resolve, and export formal cybersecurity incident reports.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/api/admin/incidents/export?format=csv">
            <Button variant="outline" size="sm">
              <Download className="w-3.5 h-3.5" /> Export CSV
            </Button>
          </a>
          <a href="/api/admin/incidents/export?format=json">
            <Button variant="secondary" size="sm">
              <Download className="w-3.5 h-3.5" /> Export JSON
            </Button>
          </a>
          <Button size="sm" onClick={() => setShowCreate((v) => !v)}>
            <Plus className="w-3.5 h-3.5" /> New Incident
          </Button>
        </div>
      </div>

      {showCreate && (
        <Card className="border-[#d4af37]/40">
          <CardContent className="p-5">
            <form onSubmit={createIncident} className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <Input
                  placeholder="Incident title"
                  required
                  value={newForm.title}
                  onChange={(e) => setNewForm({ ...newForm, title: e.target.value })}
                />
                <Input
                  placeholder="Source IP"
                  required
                  value={newForm.sourceIp}
                  onChange={(e) => setNewForm({ ...newForm, sourceIp: e.target.value })}
                />
                <select
                  value={newForm.severity}
                  onChange={(e) => setNewForm({ ...newForm, severity: e.target.value })}
                  className="rounded-lg bg-[#0a0a0e] border border-[#2c2c36] px-3 py-2 text-sm text-zinc-100"
                >
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </div>
              <Textarea
                rows={2}
                placeholder="Incident summary..."
                required
                value={newForm.summary}
                onChange={(e) => setNewForm({ ...newForm, summary: e.target.value })}
              />
              <Button type="submit" size="sm">Create Incident Report</Button>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="space-y-4">
        {incidents.map((inc) => (
          <Card key={inc.id}>
            <CardContent className="p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-[#ecc94b] font-semibold">
                      {inc.incidentCode}
                    </span>
                    <SeverityBadge severity={inc.severity} />
                    <StatusBadge status={inc.status} />
                    {inc.isSimulated && <Badge variant="default">SIMULATED</Badge>}
                  </div>
                  <h3 className="text-base font-bold text-white">{inc.title}</h3>
                  <p className="text-xs text-zinc-300">{inc.summary}</p>
                  <div className="text-[11px] font-mono text-zinc-500">
                    IP: {inc.sourceIp} · Target: {inc.targetAccount || "N/A"} · Created:{" "}
                    {formatTimestamp(inc.createdAt)}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-2">
                  <RiskBar score={inc.riskScore} />
                  <div className="flex gap-2">
                    {inc.status !== "ACKNOWLEDGED" && inc.status !== "RESOLVED" && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => updateIncident(inc.id, { status: "ACKNOWLEDGED" })}
                      >
                        Acknowledge
                      </Button>
                    )}
                    {inc.status !== "RESOLVED" && (
                      <Button
                        size="sm"
                        variant="success"
                        onClick={() =>
                          updateIncident(inc.id, {
                            status: "RESOLVED",
                            resolutionSummary: "Investigated and contained via Aegis SOC.",
                          })
                        }
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {/* Investigation Notes */}
              <div className="rounded-lg bg-[#0a0a0e] border border-[#22222a] p-3.5 space-y-2.5">
                <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                  Investigation Timeline ({inc.notes.length})
                </div>
                {inc.notes.map((n, idx) => (
                  <div key={idx} className="text-xs border-l-2 border-[#d4af37]/40 pl-3">
                    <span className="font-semibold text-zinc-200">{n.author}</span>{" "}
                    <span className="text-[10px] font-mono text-zinc-500">
                      ({formatTimestamp(n.timestamp)})
                    </span>
                    <p className="text-zinc-400 mt-0.5">{n.note}</p>
                  </div>
                ))}

                <div className="flex gap-2 pt-1">
                  <Input
                    placeholder="Add investigation note..."
                    value={noteDrafts[inc.id] || ""}
                    onChange={(e) => setNoteDrafts({ ...noteDrafts, [inc.id]: e.target.value })}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const note = (noteDrafts[inc.id] || "").trim();
                      if (note) updateIncident(inc.id, { note, status: "INVESTIGATING" });
                    }}
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" /> Add Note
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
