"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Shield,
  LayoutDashboard,
  Radio,
  Bell,
  Globe,
  Users,
  BarChart3,
  FileWarning,
  Lock,
  KeyRound,
  LogOut,
  Volume2,
  VolumeX,
  TerminalSquare,
  GraduationCap,
  X,
  AlertTriangle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AdminRealtimeProvider, useAdminRealtime } from "@/components/admin/RealtimeProvider";
import { SeverityBadge } from "@/components/ui/primitives";

const NAV_ITEMS = [
  { href: "/admin", label: "Security Overview", icon: LayoutDashboard },
  { href: "/admin/live", label: "Live Attack Monitor", icon: Radio },
  { href: "/admin/alerts", label: "Alert Center", icon: Bell, badgeKey: "alerts" },
  { href: "/admin/ips", label: "IP Monitoring & Blocks", icon: Globe },
  { href: "/admin/students", label: "Student Accounts", icon: Users },
  { href: "/admin/analytics", label: "Attack Analytics", icon: BarChart3 },
  { href: "/admin/incidents", label: "Incident Management", icon: FileWarning },
  { href: "/admin/access-requests", label: "Access Requests", icon: KeyRound },
  { href: "/admin/encrypted", label: "Encrypted Traffic & IDS", icon: Lock },
];

function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { connected, unreadCount, soundEnabled, setSoundEnabled, toasts, dismissToast } =
    useAdminRealtime();
  const [analyst, setAnalyst] = useState<{ email: string; fullName?: string } | null>(null);

  useEffect(() => {
    fetch("/api/auth/me").then(async (res) => {
      if (res.ok) {
        const d = await res.json();
        setAnalyst({
          email: d.user.email,
          fullName: d.user.adminProfile?.fullName,
        });
      }
    });
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  return (
    <div className="min-h-screen bg-[#070709] flex">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 bg-[#0c0c10] border-r border-[#22222a] flex flex-col">
        <div className="h-16 px-5 border-b border-[#22222a] flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center">
            <Shield className="w-4 h-4 text-[#d4af37]" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-wider text-white">
              AEGIS<span className="text-[#d4af37]">SOC</span>
            </div>
            <div className="text-[10px] text-zinc-500 uppercase tracking-wider">
              Admin Defense Center
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors",
                  active
                    ? "bg-[#d4af37]/15 text-[#ecc94b] border border-[#d4af37]/30"
                    : "text-zinc-400 hover:text-zinc-100 hover:bg-white/5 border border-transparent"
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
                {item.badgeKey === "alerts" && unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold">
                    {unreadCount}
                  </span>
                )}
              </Link>
            );
          })}

          <div className="pt-4 mt-4 border-t border-[#22222a] space-y-0.5">
            <div className="px-3 text-[10px] uppercase tracking-wider text-zinc-600 mb-1">
              Connected Portals
            </div>
            <Link
              href="/student"
              className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-zinc-400 hover:text-emerald-400 hover:bg-white/5"
            >
              <GraduationCap className="w-4 h-4" /> Student Portal
            </Link>
            <Link
              href="/simulator"
              className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-red-400/90 hover:text-red-300 hover:bg-red-500/5"
            >
              <TerminalSquare className="w-4 h-4" /> Attack Simulator
            </Link>
          </div>
        </nav>

        <div className="p-4 border-t border-[#22222a] space-y-3">
          <div className="flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1.5 text-zinc-400">
              <span
                className={cn(
                  "w-2 h-2 rounded-full",
                  connected ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
                )}
              />
              {connected ? "SSE Stream Live" : "Reconnecting..."}
            </span>
            <button
              onClick={() => setSoundEnabled((s) => !s)}
              className="text-zinc-400 hover:text-[#d4af37] cursor-pointer"
              title={soundEnabled ? "Mute alert tones" : "Enable alert tones"}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>

          <div className="text-xs">
            <div className="font-semibold text-zinc-200 truncate">
              {analyst?.fullName || "SOC Analyst"}
            </div>
            <div className="text-[11px] font-mono text-zinc-500 truncate">{analyst?.email}</div>
          </div>

          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#181820] hover:bg-red-500/15 hover:text-red-400 border border-[#2c2c36] text-xs text-zinc-300 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 overflow-y-auto relative">
        <div className="max-w-7xl mx-auto p-6 sm:p-8">{children}</div>

        {/* Real-time Alert Toasts */}
        {toasts.length > 0 && (
          <div className="fixed bottom-5 right-5 z-50 w-96 max-w-[calc(100vw-2rem)] space-y-2.5">
            {toasts.map((toast) => (
              <div
                key={toast.id}
                className={cn(
                  "rounded-xl bg-[#14141a] border p-4 shadow-2xl shadow-black/70 backdrop-blur-md",
                  toast.severity === "CRITICAL"
                    ? "border-red-500/70"
                    : toast.severity === "HIGH"
                      ? "border-orange-500/60"
                      : "border-[#d4af37]/50"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle
                      className={cn(
                        "w-4 h-4 shrink-0",
                        toast.severity === "CRITICAL" ? "text-red-400" : "text-orange-400"
                      )}
                    />
                    <SeverityBadge severity={toast.severity} />
                    <span className="font-mono text-[10px] text-zinc-400">{toast.alertCode}</span>
                  </div>
                  <button
                    onClick={() => dismissToast(toast.id)}
                    className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs font-semibold text-white mt-2">{toast.title}</p>
                <p className="text-[11px] text-zinc-400 mt-1 line-clamp-2">{toast.description}</p>
                <div className="mt-2 flex items-center justify-between text-[10px] font-mono text-zinc-500">
                  <span>IP: {toast.sourceIp}</span>
                  <Link
                    href="/admin/alerts"
                    className="text-[#d4af37] hover:underline font-sans font-semibold"
                  >
                    Investigate →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then(async (res) => {
        if (!res.ok) {
          router.replace("/login");
          return;
        }
        const d = await res.json();
        if (d.user?.role !== "ADMIN") {
          router.replace("/student");
          return;
        }
        setAuthorized(true);
      })
      .catch(() => router.replace("/login"));
  }, [router]);

  if (!authorized) {
    return (
      <div className="min-h-screen bg-[#070709] flex items-center justify-center text-xs text-zinc-400">
        Verifying administrator SOC privileges...
      </div>
    );
  }

  return (
    <AdminRealtimeProvider>
      <AdminShell>{children}</AdminShell>
    </AdminRealtimeProvider>
  );
}
