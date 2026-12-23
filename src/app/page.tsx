import Link from "next/link";
import {
  Shield,
  GraduationCap,
  Activity,
  TerminalSquare,
  Lock,
  Radio,
  Cpu,
  ArrowRight,
  CheckCircle2,
  EyeOff,
} from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#070709] soc-grid-bg text-zinc-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#22222a] bg-[#070709]/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center">
              <Shield className="w-5 h-5 text-[#d4af37]" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-wider text-zinc-100">
                AEGIS<span className="text-[#d4af37]">ACCESS</span>
              </div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                IDS/IPS Remote Security Framework
              </div>
            </div>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/student"
              className="px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-[#d4af37] transition-colors"
            >
              Student Portal
            </Link>
            <Link
              href="/admin"
              className="px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-[#d4af37] transition-colors"
            >
              Admin SOC
            </Link>
            <Link
              href="/simulator"
              className="px-3 py-1.5 text-xs font-medium text-red-400 hover:text-red-300 transition-colors"
            >
              Attack Simulator
            </Link>
            <Link
              href="/login"
              className="ml-2 px-4 py-1.5 rounded-lg bg-[#d4af37] text-[#070709] text-xs font-semibold hover:bg-[#e5c14d] transition-colors"
            >
              Sign In
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <main className="max-w-7xl mx-auto px-6 py-16">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#d4af37]/10 border border-[#d4af37]/30 text-[#ecc94b] text-xs font-medium mb-6">
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            Real-Time Intrusion Detection & Prevention Platform
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
            Secure Remote Access Using{" "}
            <span className="text-[#d4af37]">IDS / IPS</span>
          </h1>
          <p className="mt-5 text-base text-zinc-400 leading-relaxed">
            An institutional zero-trust remote-access framework protecting computer
            laboratories and student portals against credential misuse, brute-force
            attacks, suspicious IPs, unauthorized access, and anomalous encrypted-session
            metadata in real time.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#d4af37] text-[#070709] font-semibold text-sm hover:bg-[#e5c14d] transition-colors"
            >
              Launch Portal Hub <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/simulator"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#14141a] text-red-400 border border-red-500/35 font-semibold text-sm hover:bg-red-500/10 transition-colors"
            >
              <TerminalSquare className="w-4 h-4" /> Open Attack Simulator
            </Link>
          </div>
        </div>

        {/* Three Interconnected Portals */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-16">
          <Link
            href="/student"
            className="group rounded-2xl bg-[#111115] border border-[#27272f] hover:border-[#d4af37]/50 p-6 transition-all gold-glow flex flex-col justify-between"
          >
            <div>
              <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center mb-5">
                <GraduationCap className="w-6 h-6 text-emerald-400" />
              </div>
              <div className="text-[11px] uppercase tracking-[0.18em] text-emerald-400 font-semibold mb-1">
                Portal 01
              </div>
              <h2 className="text-xl font-bold text-white mb-2">Student Portal</h2>
              <p className="text-sm text-zinc-400 leading-relaxed mb-5">
                Protected remote-access workspace for authorized students with session
                control, laboratory access requests, login history, and account security status.
              </p>
              <ul className="space-y-2 text-xs text-zinc-300">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Secure bcrypt authentication & HTTP-only sessions
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> RBAC lab access & approval workflow
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Active session revocation & recovery codes
                </li>
              </ul>
            </div>
            <div className="mt-6 pt-4 border-t border-[#22222a] flex items-center justify-between text-xs font-semibold text-[#d4af37]">
              <span>Enter Student Portal</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          <Link
            href="/admin"
            className="group rounded-2xl bg-[#111115] border border-[#d4af37]/35 hover:border-[#d4af37]/70 p-6 transition-all gold-glow flex flex-col justify-between"
          >
            <div>
              <div className="w-12 h-12 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center mb-5">
                <Activity className="w-6 h-6 text-[#d4af37]" />
              </div>
              <div className="text-[11px] uppercase tracking-[0.18em] text-[#d4af37] font-semibold mb-1">
                Portal 02 · Primary
              </div>
              <h2 className="text-xl font-bold text-white mb-2">Admin SOC Dashboard</h2>
              <p className="text-sm text-zinc-400 leading-relaxed mb-5">
                Real-time Security Operations Center displaying live attack streams via SSE,
                severity-graded alerts, IP blocking, student management, analytics, and incident response.
              </p>
              <ul className="space-y-2 text-xs text-zinc-300">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#d4af37]" /> Live SSE feed + HIGH/CRITICAL audio alerts
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#d4af37]" /> Interactive Recharts threat analytics
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#d4af37]" /> Incident investigation & CSV/JSON export
                </li>
              </ul>
            </div>
            <div className="mt-6 pt-4 border-t border-[#22222a] flex items-center justify-between text-xs font-semibold text-[#d4af37]">
              <span>Open Security Center</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          <Link
            href="/simulator"
            className="group rounded-2xl bg-[#111115] border border-red-500/25 hover:border-red-500/55 p-6 transition-all flex flex-col justify-between"
          >
            <div>
              <div className="w-12 h-12 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-center mb-5">
                <TerminalSquare className="w-6 h-6 text-red-400" />
              </div>
              <div className="text-[11px] uppercase tracking-[0.18em] text-red-400 font-semibold mb-1">
                Portal 03 · Isolated Sandbox
              </div>
              <h2 className="text-xl font-bold text-white mb-2">Attack Simulator</h2>
              <p className="text-sm text-zinc-400 leading-relaxed mb-5">
                Controlled cybersecurity testing console targeting only local synthetic test
                accounts. Every simulation traverses the real backend IDS/IPS detection pipeline.
              </p>
              <ul className="space-y-2 text-xs text-zinc-300">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-red-400" /> Credential misuse & brute-force scenarios
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-red-400" /> Non-executing SQLi pattern probes
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-red-400" /> Session token & unauthorized lab tests
                </li>
              </ul>
            </div>
            <div className="mt-6 pt-4 border-t border-[#22222a] flex items-center justify-between text-xs font-semibold text-red-400">
              <span>Launch Testing Console</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>
        </section>

        {/* Architecture & Demo Credentials Strip */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-2xl bg-[#111115] border border-[#27272f] p-6">
            <h3 className="text-sm font-semibold text-zinc-100 uppercase tracking-wider mb-4 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#d4af37]" /> Core Defensive Architecture
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="rounded-xl bg-[#0a0a0e] border border-[#22222a] p-4">
                <Lock className="w-4 h-4 text-[#d4af37] mb-2" />
                <div className="font-semibold text-zinc-100 mb-1">10-Rule IDS Engine</div>
                <p className="text-zinc-400 leading-relaxed">
                  Dynamic risk scoring (0–100) correlating failed attempts, IP reputation, credential reuse, RBAC violations, and SQLi regexes.
                </p>
              </div>
              <div className="rounded-xl bg-[#0a0a0e] border border-[#22222a] p-4">
                <Shield className="w-4 h-4 text-emerald-400 mb-2" />
                <div className="font-semibold text-zinc-100 mb-1">Backend IPS Prevention</div>
                <p className="text-zinc-400 leading-relaxed">
                  Enforces temporary IP blocking, account lockouts, rate limiting, session revocation, and step-up verification server-side.
                </p>
              </div>
              <div className="rounded-xl bg-[#0a0a0e] border border-[#22222a] p-4">
                <EyeOff className="w-4 h-4 text-sky-400 mb-2" />
                <div className="font-semibold text-zinc-100 mb-1">Encrypted Traffic Honest Design</div>
                <p className="text-zinc-400 leading-relaxed">
                  Uses post-TLS application logs & TLS metadata (JA3, SNI, burst rate). Optional Suricata/Zeek adapter with labeled local fallback.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-[#111115] border border-[#d4af37]/30 p-6">
            <h3 className="text-sm font-semibold text-[#ecc94b] uppercase tracking-wider mb-3">
              Demo Test Credentials
            </h3>
            <div className="space-y-3 text-xs font-mono">
              <div className="rounded-lg bg-[#0a0a0e] border border-[#22222a] p-3">
                <div className="text-zinc-400 font-sans text-[11px] mb-1">Admin SOC Analyst</div>
                <div className="text-zinc-100">admin@institution.test</div>
                <div className="text-[#d4af37]">Admin@12345</div>
              </div>
              <div className="rounded-lg bg-[#0a0a0e] border border-[#22222a] p-3">
                <div className="text-zinc-400 font-sans text-[11px] mb-1">Demo Student (Synthetic)</div>
                <div className="text-zinc-100">student@institution.test</div>
                <div className="text-emerald-400">Student@12345</div>
              </div>
            </div>
            <p className="text-[11px] text-zinc-500 mt-3">
              For local hackathon demonstration only. Change defaults before real deployment.
              Lockout recovery code: <span className="font-mono text-zinc-300">AEGIS-RECOVER-2026</span>
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
