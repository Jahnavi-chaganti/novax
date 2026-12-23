"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Shield,
  LayoutDashboard,
  Server,
  MonitorSmartphone,
  UserCheck,
  LogOut,
  TerminalSquare,
  Activity,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/student", label: "Dashboard", icon: LayoutDashboard },
  { href: "/student/labs", label: "Lab Resources", icon: Server },
  { href: "/student/sessions", label: "Sessions & History", icon: MonitorSmartphone },
  { href: "/student/profile", label: "Profile & Security", icon: UserCheck },
];

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<{
    email: string;
    role: string;
    studentProfile?: { fullName: string; studentId: string } | null;
  } | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    fetch("/api/auth/me")
      .then(async (res) => {
        if (!res.ok) {
          router.replace("/login");
          return;
        }
        const data = await res.json();
        setUser(data.user);
      })
      .catch(() => router.replace("/login"))
      .finally(() => setChecking(false));
  }, [router]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  if (checking) {
    return (
      <div className="min-h-screen bg-[#070709] flex items-center justify-center text-xs text-zinc-400">
        Verifying secure session...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070709] flex">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 bg-[#0d0d11] border-r border-[#22222a] flex flex-col">
        <div className="h-16 px-5 border-b border-[#22222a] flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center">
            <Shield className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <div className="text-sm font-bold text-white tracking-wide">
              AEGIS<span className="text-[#d4af37]">STUDENT</span>
            </div>
            <div className="text-[10px] text-zinc-500 uppercase tracking-wider">
              Remote Access Portal
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors",
                  active
                    ? "bg-[#d4af37]/15 text-[#ecc94b] border border-[#d4af37]/30"
                    : "text-zinc-400 hover:text-zinc-100 hover:bg-white/5 border border-transparent"
                )}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </Link>
            );
          })}

          <div className="pt-4 mt-4 border-t border-[#22222a] space-y-1">
            <div className="px-3 text-[10px] uppercase tracking-wider text-zinc-600 mb-1">
              Connected Portals
            </div>
            {user?.role === "ADMIN" && (
              <Link
                href="/admin"
                className="flex items-center gap-3 px-3 py-2 rounded-lg text-xs text-zinc-400 hover:text-[#d4af37] hover:bg-white/5"
              >
                <Activity className="w-4 h-4" /> Admin SOC Dashboard
              </Link>
            )}
            <Link
              href="/simulator"
              className="flex items-center gap-3 px-3 py-2 rounded-lg text-xs text-red-400/80 hover:text-red-300 hover:bg-red-500/5"
            >
              <TerminalSquare className="w-4 h-4" /> Attack Simulator
            </Link>
          </div>
        </nav>

        <div className="p-4 border-t border-[#22222a]">
          <div className="mb-3">
            <div className="text-xs font-semibold text-zinc-200 truncate">
              {user?.studentProfile?.fullName || user?.email}
            </div>
            <div className="text-[11px] font-mono text-zinc-500 truncate">
              {user?.studentProfile?.studentId || user?.role}
            </div>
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
      <main className="flex-1 min-w-0 overflow-y-auto">
        <div className="max-w-6xl mx-auto p-6 sm:p-8">{children}</div>
      </main>
    </div>
  );
}
