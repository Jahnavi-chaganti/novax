"use client";

import React, { useEffect, useState } from "react";
import { Users, Search, Ban, CheckCircle2, LogOut } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  StatusBadge,
} from "@/components/ui/primitives";
import { formatTimestamp } from "@/lib/utils";

interface StudentRow {
  id: string;
  email: string;
  status: string;
  isSyntheticTest: boolean;
  failedLoginCount: number;
  lastLoginAt: string | null;
  lastLoginIp: string | null;
  openAlertsCount: number;
  studentProfile: {
    studentId: string;
    fullName: string;
    department: string;
    academicYear: string;
    remoteAccessEnabled: boolean;
    securityScore: number;
  } | null;
  activeSessions: Array<{ id: string; ipAddress: string; deviceLabel: string }>;
  recentLogins: Array<{ id: string; ipAddress: string; success: boolean; createdAt: string }>;
}

export default function AdminStudentsPage() {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  async function load() {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    const res = await fetch(`/api/admin/students?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setStudents(data.students || []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function act(id: string, action: string, extra?: Record<string, unknown>) {
    setMessage(null);
    const res = await fetch(`/api/admin/students/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...extra }),
    });
    const d = await res.json();
    if (res.ok) {
      setMessage(d.message);
      load();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-[#d4af37]" /> Student Account Management
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Review login histories, suspend compromised accounts, reactivate locked users, and terminate active sessions.
          </p>
        </div>
      </div>

      {message && (
        <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/35 p-3 text-xs text-emerald-300">
          {message}
        </div>
      )}

      <Card>
        <CardContent className="p-4 flex gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
            <Input
              className="pl-9"
              placeholder="Search by name, student ID, email, or department..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && load()}
            />
          </div>
          <Button variant="secondary" onClick={load}>Search</Button>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {students.map((s) => (
          <Card key={s.id}>
            <CardContent className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-white">
                      {s.studentProfile?.fullName || s.email}
                    </h3>
                    <span className="font-mono text-xs text-zinc-400">
                      {s.studentProfile?.studentId}
                    </span>
                    <StatusBadge status={s.status} />
                    {s.isSyntheticTest && <Badge variant="gold">Synthetic Test</Badge>}
                    {s.openAlertsCount > 0 && (
                      <Badge variant="red">{s.openAlertsCount} Open Alert(s)</Badge>
                    )}
                  </div>
                  <div className="text-xs text-zinc-400">
                    {s.email} · {s.studentProfile?.department} · {s.studentProfile?.academicYear}
                  </div>
                  <div className="text-[11px] font-mono text-zinc-500 pt-1">
                    Last login: {formatTimestamp(s.lastLoginAt)} from {s.lastLoginIp || "—"} ·
                    Active Sessions: {s.activeSessions.length} · Security Score:{" "}
                    <span className="text-emerald-400">{s.studentProfile?.securityScore ?? 100}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {s.activeSessions.length > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => act(s.id, "TERMINATE_SESSIONS")}
                    >
                      <LogOut className="w-3.5 h-3.5" /> Kill Sessions ({s.activeSessions.length})
                    </Button>
                  )}
                  {s.status === "ACTIVE" ? (
                    <Button size="sm" variant="danger" onClick={() => act(s.id, "SUSPEND")}>
                      <Ban className="w-3.5 h-3.5" /> Suspend
                    </Button>
                  ) : (
                    <Button size="sm" variant="success" onClick={() => act(s.id, "REACTIVATE")}>
                      <CheckCircle2 className="w-3.5 h-3.5" /> Reactivate
                    </Button>
                  )}
                </div>
              </div>

              {s.recentLogins.length > 0 && (
                <div className="mt-4 pt-3 border-t border-[#22222a]">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-2">
                    Recent Login History
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {s.recentLogins.slice(0, 6).map((l) => (
                      <div
                        key={l.id}
                        className="rounded-md bg-[#0a0a0e] border border-[#22222a] px-2.5 py-1 text-[11px] font-mono flex items-center gap-2"
                      >
                        <span className={l.success ? "text-emerald-400" : "text-red-400"}>
                          {l.success ? "OK" : "FAIL"}
                        </span>
                        <span className="text-zinc-300">{l.ipAddress}</span>
                        <span className="text-zinc-500">{formatTimestamp(l.createdAt)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
