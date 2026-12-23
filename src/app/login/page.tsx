"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shield, Lock, AlertTriangle, ArrowLeft, KeyRound } from "lucide-react";
import { Button, Card, CardContent, Input } from "@/components/ui/primitives";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [canRecover, setCanRecover] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState("");
  const [recoveryMsg, setRecoveryMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setWarning(null);
    setCanRecover(false);
    setRecoveryMsg(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed");
        if (data.riskWarning) setWarning(data.riskWarning);
        if (data.canRecover) setCanRecover(true);
        return;
      }

      if (data.user?.role === "ADMIN") {
        router.push("/admin");
      } else {
        router.push("/student");
      }
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleRecover(e: React.FormEvent) {
    e.preventDefault();
    setRecoveryMsg(null);
    const res = await fetch("/api/auth/recover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, recoveryCode }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Recovery failed");
    } else {
      setError(null);
      setCanRecover(false);
      setRecoveryMsg(data.message);
    }
  }

  return (
    <div className="min-h-screen bg-[#070709] soc-grid-bg flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-[#d4af37] mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Portal Hub
        </Link>

        <Card className="gold-glow">
          <CardContent className="p-7">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-11 h-11 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center">
                <Shield className="w-6 h-6 text-[#d4af37]" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-white">AegisAccess Sign In</h1>
                <p className="text-xs text-zinc-400">
                  All authentication attempts are monitored by IDS/IPS
                </p>
              </div>
            </div>

            {error && (
              <div className="mb-4 rounded-lg bg-red-500/10 border border-red-500/35 p-3 text-xs text-red-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                <div>
                  <p>{error}</p>
                  {warning && <p className="mt-1 text-amber-300">{warning}</p>}
                </div>
              </div>
            )}

            {recoveryMsg && (
              <div className="mb-4 rounded-lg bg-emerald-500/10 border border-emerald-500/35 p-3 text-xs text-emerald-300">
                {recoveryMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Institutional Email
                </label>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@institution.test"
                  autoComplete="email"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Password
                </label>
                <Input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  autoComplete="current-password"
                />
              </div>

              <Button type="submit" disabled={loading} className="w-full" size="lg">
                <Lock className="w-4 h-4" />
                {loading ? "Authenticating & Evaluating Risk..." : "Sign In Securely"}
              </Button>
            </form>

            {canRecover && (
              <form
                onSubmit={handleRecover}
                className="mt-5 pt-4 border-t border-[#27272f] space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <KeyRound className="w-3.5 h-3.5" /> Lockout Verification Recovery
                </div>
                <Input
                  placeholder="Enter recovery code (demo: AEGIS-RECOVER-2026)"
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  required
                />
                <Button type="submit" variant="outline" size="sm" className="w-full">
                  Verify & Unlock Account
                </Button>
              </form>
            )}

            <div className="mt-6 pt-5 border-t border-[#22222a]">
              <p className="text-[11px] uppercase tracking-wider text-zinc-500 mb-2.5">
                Quick-Fill Demo Accounts (Local Only)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEmail("admin@institution.test");
                    setPassword("Admin@12345");
                  }}
                  className="rounded-lg bg-[#0a0a0e] hover:bg-[#191922] border border-[#d4af37]/30 p-2.5 text-left transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-[#ecc94b]">Admin SOC</div>
                  <div className="text-[10px] text-zinc-400 truncate">admin@institution.test</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmail("student@institution.test");
                    setPassword("Student@12345");
                  }}
                  className="rounded-lg bg-[#0a0a0e] hover:bg-[#191922] border border-emerald-500/30 p-2.5 text-left transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-emerald-400">Student Portal</div>
                  <div className="text-[10px] text-zinc-400 truncate">student@institution.test</div>
                </button>
              </div>
            </div>

            <div className="mt-5 text-center text-xs text-zinc-400">
              New student?{" "}
              <Link href="/register" className="text-[#d4af37] hover:underline font-medium">
                Create an account
              </Link>
              {" · "}
              <Link href="/simulator" className="text-red-400 hover:underline font-medium">
                Attack Simulator
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
