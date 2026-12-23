"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shield, ArrowLeft, CheckCircle2, AlertTriangle } from "lucide-react";
import { Button, Card, CardContent, Input, Select } from "@/components/ui/primitives";

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    fullName: "",
    studentId: "",
    email: "",
    department: "Cybersecurity Engineering",
    academicYear: "Year 3",
    phone: "",
    password: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed");
        return;
      }
      setRecoveryCode(data.recoveryCode);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#070709] soc-grid-bg flex items-center justify-center p-6">
      <div className="w-full max-w-lg">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-[#d4af37] mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
        </Link>

        <Card className="gold-glow">
          <CardContent className="p-7">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center">
                <Shield className="w-6 h-6 text-emerald-400" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-white">Student Registration</h1>
                <p className="text-xs text-zinc-400">
                  Request access to institutional remote computer labs
                </p>
              </div>
            </div>

            {recoveryCode ? (
              <div className="space-y-4">
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 p-4 text-center">
                  <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto mb-2" />
                  <h2 className="text-sm font-bold text-white">Account Created Successfully</h2>
                  <p className="text-xs text-zinc-300 mt-1">
                    Save this one-time lockout recovery code securely:
                  </p>
                  <div className="mt-3 px-4 py-2 rounded-lg bg-[#070709] border border-[#d4af37]/40 font-mono text-base font-bold text-[#ecc94b]">
                    {recoveryCode}
                  </div>
                </div>
                <Button className="w-full" onClick={() => router.push("/student")}>
                  Proceed to Student Dashboard
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3.5">
                {error && (
                  <div className="rounded-lg bg-red-500/10 border border-red-500/35 p-3 text-xs text-red-300 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs text-zinc-300 mb-1">Full Name</label>
                    <Input
                      required
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      placeholder="Jordan Taylor"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-300 mb-1">Student ID</label>
                    <Input
                      required
                      value={form.studentId}
                      onChange={(e) => setForm({ ...form, studentId: e.target.value })}
                      placeholder="STU-2026-2050"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-zinc-300 mb-1">Institutional Email</label>
                  <Input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="jordan.taylor@institution.test"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs text-zinc-300 mb-1">Department</label>
                    <Select
                      value={form.department}
                      onChange={(e) => setForm({ ...form, department: e.target.value })}
                    >
                      <option>Cybersecurity Engineering</option>
                      <option>Computer Science</option>
                      <option>Network Engineering</option>
                      <option>Data Science</option>
                      <option>Information Technology</option>
                    </Select>
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-300 mb-1">Academic Year</label>
                    <Select
                      value={form.academicYear}
                      onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                    >
                      <option>Year 1</option>
                      <option>Year 2</option>
                      <option>Year 3</option>
                      <option>Year 4</option>
                      <option>Graduate</option>
                    </Select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-zinc-300 mb-1">
                    Password (min 8 chars, uppercase, lowercase, number)
                  </label>
                  <Input
                    type="password"
                    required
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="StrongPass@123"
                  />
                </div>

                <Button type="submit" disabled={loading} className="w-full mt-2" size="lg">
                  {loading ? "Creating Protected Account..." : "Register Student Account"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
