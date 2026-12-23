import React from "react";
import Link from "next/link";
import { TerminalSquare, Shield, Activity, GraduationCap, ArrowLeft } from "lucide-react";

export default function SimulatorLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#070709] soc-grid-bg flex flex-col">
      <header className="sticky top-0 z-30 h-16 border-b border-red-500/25 bg-[#0a0809]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-red-500/15 border border-red-500/40 flex items-center justify-center">
              <TerminalSquare className="w-5 h-5 text-red-400" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-wider text-white">
                AEGIS<span className="text-red-400">RED</span>{" "}
                <span className="text-[10px] font-mono text-zinc-400 ml-1 px-1.5 py-0.5 rounded bg-red-500/10 border border-red-500/25">
                  ISOLATED TEST SANDBOX
                </span>
              </div>
              <div className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                Controlled Attack Simulation Console
              </div>
            </div>
          </div>

          <nav className="flex items-center gap-2 text-xs">
            <Link
              href="/"
              className="px-3 py-1.5 rounded-md text-zinc-400 hover:text-white flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Hub
            </Link>
            <Link
              href="/student"
              className="px-3 py-1.5 rounded-md text-zinc-300 hover:text-emerald-400 flex items-center gap-1.5"
            >
              <GraduationCap className="w-3.5 h-3.5" /> Student Portal
            </Link>
            <Link
              href="/admin"
              className="px-3 py-1.5 rounded-md bg-[#d4af37]/15 border border-[#d4af37]/35 text-[#ecc94b] hover:bg-[#d4af37]/25 flex items-center gap-1.5 font-medium"
            >
              <Activity className="w-3.5 h-3.5" /> Watch in Admin SOC
            </Link>
          </nav>
        </div>
      </header>

      <div className="bg-red-500/10 border-b border-red-500/25 px-6 py-2">
        <div className="max-w-7xl mx-auto text-[11px] text-red-300 flex items-center gap-2">
          <Shield className="w-3.5 h-3.5 shrink-0" />
          <span>
            <strong>Safety Notice:</strong> This isolated testing harness executes ONLY against local synthetic test accounts and this app&apos;s backend IDS/IPS engine. No external targets are contacted and SQLi payloads are never executed.
          </span>
        </div>
      </div>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8">{children}</main>
    </div>
  );
}
