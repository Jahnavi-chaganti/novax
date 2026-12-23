"use client";

import React, { useEffect, useState } from "react";
import { BarChart3 } from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/primitives";
import { useAdminRealtime } from "@/components/admin/RealtimeProvider";

interface AnalyticsData {
  timeline: Array<{ label: string; attacks: number; failedLogins: number; normalLogins: number }>;
  categories: Array<{ name: string; count: number }>;
  severities: Array<{ name: string; value: number }>;
  topTargetedAccounts: Array<{ account: string; count: number }>;
  topSourceIps: Array<{ ip: string; count: number }>;
}

const SEV_COLORS: Record<string, string> = {
  LOW: "#22c55e",
  MEDIUM: "#f59e0b",
  HIGH: "#f97316",
  CRITICAL: "#ef4444",
};

export default function AnalyticsPage() {
  const { lastEventTick } = useAdminRealtime();
  const [data, setData] = useState<AnalyticsData | null>(null);

  useEffect(() => {
    fetch("/api/admin/analytics")
      .then((r) => r.json())
      .then(setData);
  }, [lastEventTick]);

  if (!data) {
    return <div className="text-xs text-zinc-400 py-12">Loading attack analytics...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-[#d4af37]" /> Attack Analytics & Threat Intelligence
        </h1>
        <p className="text-xs text-zinc-400 mt-1">
          Database-backed interactive charts reflecting live authentication and IDS/IPS telemetry.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Attacks & Failed Logins Over Time</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.timeline}>
                <CartesianGrid stroke="#22222a" strokeDasharray="3 3" />
                <XAxis dataKey="label" tick={{ fill: "#71717a", fontSize: 10 }} />
                <YAxis tick={{ fill: "#71717a", fontSize: 10 }} />
                <Tooltip contentStyle={{ background: "#111115", border: "1px solid #2c2c36", fontSize: 12 }} />
                <Area type="monotone" dataKey="attacks" stroke="#ef4444" fill="#ef4444" fillOpacity={0.2} name="Suspicious Events" />
                <Area type="monotone" dataKey="failedLogins" stroke="#d4af37" fill="#d4af37" fillOpacity={0.18} name="Failed Logins" />
                <Area type="monotone" dataKey="normalLogins" stroke="#22c55e" fill="#22c55e" fillOpacity={0.12} name="Normal Logins" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Threat Severity Distribution</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.severities}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={95}
                  paddingAngle={3}
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {data.severities.map((entry) => (
                    <Cell key={entry.name} fill={SEV_COLORS[entry.name] || "#d4af37"} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ background: "#111115", border: "1px solid #2c2c36", fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Attack Categories</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.categories} layout="vertical" margin={{ left: 30 }}>
                <CartesianGrid stroke="#22222a" strokeDasharray="3 3" />
                <XAxis type="number" tick={{ fill: "#71717a", fontSize: 10 }} />
                <YAxis type="category" dataKey="name" width={120} tick={{ fill: "#a1a1aa", fontSize: 10 }} />
                <Tooltip contentStyle={{ background: "#111115", border: "1px solid #2c2c36", fontSize: 12 }} />
                <Bar dataKey="count" fill="#d4af37" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top Source IPs</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.topSourceIps}>
                <CartesianGrid stroke="#22222a" strokeDasharray="3 3" />
                <XAxis dataKey="ip" tick={{ fill: "#a1a1aa", fontSize: 10 }} />
                <YAxis tick={{ fill: "#71717a", fontSize: 10 }} />
                <Tooltip contentStyle={{ background: "#111115", border: "1px solid #2c2c36", fontSize: 12 }} />
                <Bar dataKey="count" fill="#ef4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Most Frequently Targeted Accounts</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.topTargetedAccounts.map((t) => (
            <div
              key={t.account}
              className="rounded-lg bg-[#0a0a0e] border border-[#22222a] px-4 py-3 flex items-center justify-between"
            >
              <span className="font-mono text-xs text-zinc-200 truncate">{t.account}</span>
              <span className="font-mono text-sm font-bold text-[#ecc94b]">{t.count}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
