"use client";

import React, { useEffect, useState } from "react";
import { Server, Lock, CheckCircle2, Send, ShieldAlert, Terminal } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  StatusBadge,
  Textarea,
} from "@/components/ui/primitives";
import { formatTimestamp } from "@/lib/utils";

interface Lab {
  id: string;
  code: string;
  name: string;
  category: string;
  description: string;
  hostname: string;
  protocol: string;
  port: number;
  accessLevel: string;
  status: string;
  activeSessions: number;
  maxSessions: number;
  authorized: boolean;
}

interface AccessReq {
  id: string;
  purpose: string;
  durationHours: number;
  status: string;
  reviewNote: string | null;
  createdAt: string;
  labResource: { code: string; name: string };
}

export default function StudentLabsPage() {
  const [labs, setLabs] = useState<Lab[]>([]);
  const [requests, setRequests] = useState<AccessReq[]>([]);
  const [selectedLabId, setSelectedLabId] = useState("");
  const [purpose, setPurpose] = useState("");
  const [durationHours, setDurationHours] = useState(2);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function loadAll() {
    const [labsRes, reqRes] = await Promise.all([
      fetch("/api/student/labs").then((r) => r.json()),
      fetch("/api/student/access-requests").then((r) => r.json()),
    ]);
    setLabs(labsRes.labs || []);
    setRequests(reqRes.requests || []);
    if (!selectedLabId && labsRes.labs?.length) {
      const restricted = labsRes.labs.find((l: Lab) => !l.authorized);
      setSelectedLabId(restricted?.id || labsRes.labs[0].id);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleConnect(lab: Lab) {
    setBanner(null);
    const res = await fetch(`/api/student/labs/${lab.code}/access`, {
      method: "POST",
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({
        type: "err",
        text: `${data.error} ${data.alertCode ? `(IDS Alert ${data.alertCode} · Risk ${data.riskScore})` : ""}`,
      });
    } else {
      setBanner({
        type: "ok",
        text: `Encrypted session handoff ready for ${data.lab.hostname}:${data.lab.port} · Token: ${data.tunnelTokenPreview}`,
      });
    }
  }

  async function handleRequest(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    const res = await fetch("/api/student/access-requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ labResourceId: selectedLabId, purpose, durationHours }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({ type: "err", text: data.error || "Could not submit request" });
    } else {
      setBanner({ type: "ok", text: "Remote access request submitted for administrator review." });
      setPurpose("");
      loadAll();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Institutional Lab Resources</h1>
        <p className="text-xs text-zinc-400 mt-1">
          Connecting to unauthorized resources triggers backend RBAC rejection and an IDS alert.
        </p>
      </div>

      {banner && (
        <div
          className={`rounded-xl border p-4 text-xs flex items-center gap-2.5 ${
            banner.type === "ok"
              ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-300"
              : "bg-red-500/10 border-red-500/40 text-red-300"
          }`}
        >
          {banner.type === "ok" ? (
            <Terminal className="w-4 h-4 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 shrink-0" />
          )}
          <span className="font-mono">{banner.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {labs.map((lab) => (
          <Card key={lab.id} className={lab.authorized ? "border-emerald-500/25" : "border-[#27272f]"}>
            <CardContent className="p-5 flex flex-col justify-between h-full">
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Server className="w-4 h-4 text-[#d4af37]" />
                      <h3 className="text-sm font-bold text-white">{lab.name}</h3>
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500 mt-0.5">
                      {lab.code} · {lab.hostname}:{lab.port} ({lab.protocol})
                    </div>
                  </div>
                  <StatusBadge status={lab.status} />
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed mt-3">{lab.description}</p>
              </div>

              <div className="mt-5 pt-4 border-t border-[#22222a] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {lab.authorized ? (
                    <Badge variant="green">
                      <CheckCircle2 className="w-3 h-3" /> Authorized
                    </Badge>
                  ) : (
                    <Badge variant="gold">
                      <Lock className="w-3 h-3" /> Restricted ({lab.accessLevel})
                    </Badge>
                  )}
                  <span className="text-[11px] text-zinc-500">
                    {lab.activeSessions}/{lab.maxSessions} active
                  </span>
                </div>
                <Button
                  size="sm"
                  variant={lab.authorized ? "primary" : "danger"}
                  onClick={() => handleConnect(lab)}
                >
                  {lab.authorized ? "Connect" : "Test Access"}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Request Remote Access</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRequest} className="space-y-4">
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Target Laboratory</label>
                <select
                  value={selectedLabId}
                  onChange={(e) => setSelectedLabId(e.target.value)}
                  className="w-full rounded-lg bg-[#0a0a0e] border border-[#2c2c36] px-3 py-2 text-sm text-zinc-100"
                >
                  {labs.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} — {l.name} ({l.accessLevel})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Duration (hours)</label>
                <Input
                  type="number"
                  min={1}
                  max={12}
                  value={durationHours}
                  onChange={(e) => setDurationHours(Number(e.target.value))}
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Academic Justification</label>
                <Textarea
                  rows={3}
                  required
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="Describe coursework or research purpose for accessing this lab..."
                />
              </div>
              <Button type="submit" className="w-full">
                <Send className="w-3.5 h-3.5" /> Submit Access Request
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>My Remote Access Requests</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-[#22222a]">
              {requests.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-500">
                  No remote-access requests submitted yet.
                </div>
              ) : (
                requests.map((req) => (
                  <div key={req.id} className="px-5 py-3.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-200">
                        {req.labResource.name} ({req.labResource.code})
                      </span>
                      <StatusBadge status={req.status} />
                    </div>
                    <p className="text-xs text-zinc-400">{req.purpose}</p>
                    <div className="text-[11px] text-zinc-500">
                      {req.durationHours}h · {formatTimestamp(req.createdAt)}
                      {req.reviewNote && ` · Admin note: ${req.reviewNote}`}
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
