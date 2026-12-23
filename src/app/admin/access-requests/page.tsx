"use client";

import React, { useEffect, useState } from "react";
import { KeyRound, CheckCircle2, XCircle } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  StatusBadge,
} from "@/components/ui/primitives";
import { formatTimestamp } from "@/lib/utils";

interface AccessRequestRow {
  id: string;
  purpose: string;
  durationHours: number;
  status: string;
  requestedIp: string | null;
  createdAt: string;
  labResource: { code: string; name: string; accessLevel: string };
  student: {
    email: string;
    studentProfile: { fullName: string; studentId: string; department: string } | null;
  };
}

export default function AdminAccessRequestsPage() {
  const [requests, setRequests] = useState<AccessRequestRow[]>([]);

  async function load() {
    const res = await fetch("/api/admin/access-requests");
    if (res.ok) {
      const data = await res.json();
      setRequests(data.requests || []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function decide(id: string, status: "APPROVED" | "DENIED") {
    await fetch(`/api/admin/access-requests/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status,
        reviewNote: status === "APPROVED" ? "Authorized by SOC Admin" : "Denied by policy",
      }),
    });
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <KeyRound className="w-5 h-5 text-[#d4af37]" /> Remote Lab Access Requests
        </h1>
        <p className="text-xs text-zinc-400 mt-1">
          Approve or deny student requests for restricted institutional computing resources.
        </p>
      </div>

      <div className="space-y-3">
        {requests.map((r) => (
          <Card key={r.id}>
            <CardContent className="p-5 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-white">
                    {r.student.studentProfile?.fullName || r.student.email}
                  </span>
                  <span className="font-mono text-xs text-zinc-400">
                    {r.student.studentProfile?.studentId}
                  </span>
                  <StatusBadge status={r.status} />
                </div>
                <div className="text-xs text-[#ecc94b]">
                  Requested: {r.labResource.name} ({r.labResource.code}) · {r.durationHours}h
                </div>
                <p className="text-xs text-zinc-300">{r.purpose}</p>
                <div className="text-[11px] font-mono text-zinc-500">
                  From IP: {r.requestedIp || "—"} · {formatTimestamp(r.createdAt)}
                </div>
              </div>

              {r.status === "PENDING" && (
                <div className="flex gap-2">
                  <Button size="sm" variant="success" onClick={() => decide(r.id, "APPROVED")}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => decide(r.id, "DENIED")}>
                    <XCircle className="w-3.5 h-3.5" /> Deny
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
