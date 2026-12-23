"use client";

import React, { useEffect, useState } from "react";
import { UserCheck, Shield, CheckCircle2, AlertTriangle } from "lucide-react";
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

export default function StudentProfilePage() {
  const [user, setUser] = useState<{
    email: string;
    status: string;
    role: string;
    studentProfile?: {
      studentId: string;
      fullName: string;
      department: string;
      academicYear: string;
      phone: string | null;
      securityScore: number;
      remoteAccessEnabled: boolean;
    } | null;
  } | null>(null);
  const [form, setForm] = useState({
    fullName: "",
    department: "",
    academicYear: "",
    phone: "",
    currentPassword: "",
    newPassword: "",
  });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/student/profile")
      .then((r) => r.json())
      .then((d) => {
        setUser(d.user);
        if (d.user?.studentProfile) {
          setForm((prev) => ({
            ...prev,
            fullName: d.user.studentProfile.fullName,
            department: d.user.studentProfile.department,
            academicYear: d.user.studentProfile.academicYear,
            phone: d.user.studentProfile.phone || "",
          }));
        }
      });
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const payload: Record<string, string> = {
      fullName: form.fullName,
      department: form.department,
      academicYear: form.academicYear,
      phone: form.phone,
    };
    if (form.newPassword) {
      payload.currentPassword = form.currentPassword;
      payload.newPassword = form.newPassword;
    }
    const res = await fetch("/api/student/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg({ ok: false, text: data.error || "Update failed" });
    } else {
      setUser(data.user);
      setForm((p) => ({ ...p, currentPassword: "", newPassword: "" }));
      setMsg({ ok: true, text: "Profile & security settings updated." });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Profile & Account Security</h1>
        <p className="text-xs text-zinc-400 mt-1">
          Manage your institutional identity details and password credentials.
        </p>
      </div>

      {msg && (
        <div
          className={`rounded-lg border p-3 text-xs flex items-center gap-2 ${
            msg.ok
              ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-300"
              : "bg-red-500/10 border-red-500/35 text-red-300"
          }`}
        >
          {msg.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#d4af37]" /> Profile Details
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-300 mb-1">Full Name</label>
                  <Input
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-300 mb-1">Phone</label>
                  <Input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+1-555-0100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-300 mb-1">Department</label>
                  <Input
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-300 mb-1">Academic Year</label>
                  <Input
                    value={form.academicYear}
                    onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-[#22222a]">
                <h4 className="text-xs font-semibold text-zinc-200 mb-3">Change Password (Optional)</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    type="password"
                    placeholder="Current password"
                    value={form.currentPassword}
                    onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
                  />
                  <Input
                    type="password"
                    placeholder="New strong password"
                    value={form.newPassword}
                    onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                  />
                </div>
              </div>

              <Button type="submit">Save Changes</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-400" /> Security Posture
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-zinc-400">Account Status</span>
              <StatusBadge status={user?.status || "ACTIVE"} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-400">Student ID</span>
              <span className="font-mono text-zinc-200">{user?.studentProfile?.studentId || "—"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-400">Password Hashing</span>
              <Badge variant="green">bcrypt (cost 12)</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-400">Session Cookie</span>
              <Badge variant="gold">HttpOnly + SameSite</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-400">Security Score</span>
              <span className="font-mono font-bold text-emerald-400">
                {user?.studentProfile?.securityScore ?? 100}/100
              </span>
            </div>
            <div className="rounded-lg bg-[#0a0a0e] border border-[#22222a] p-3 text-[11px] text-zinc-400 leading-relaxed">
              Your account is continuously monitored by the institutional IDS/IPS engine.
              Never share passwords or session cookies.
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
