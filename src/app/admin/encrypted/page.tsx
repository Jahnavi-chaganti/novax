"use client";

import React, { useEffect, useState } from "react";
import { Lock, ShieldCheck, Radio, EyeOff, BookOpen } from "lucide-react";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/primitives";
import { formatTimestamp } from "@/lib/utils";

interface TelemetryData {
  mode: string;
  isSimulatedFallback: boolean;
  suricataAvailable: boolean;
  zeekAvailable: boolean;
  statusMessage: string;
  encryptedTrafficPolicy: string[];
  recentFlows: Array<{
    id: string;
    source: string;
    isSimulated: boolean;
    timestamp: string;
    srcIp: string;
    destHost: string;
    destPort: number;
    protocol: string;
    tlsVersion: string;
    ja3Fingerprint: string;
    packetRate: number;
    signature?: string;
    anomalyFlag: boolean;
    note: string;
  }>;
  rules: Array<{
    id: string;
    name: string;
    basePoints: number;
    description: string;
  }>;
}

export default function EncryptedTrafficPage() {
  const [data, setData] = useState<TelemetryData | null>(null);

  useEffect(() => {
    fetch("/api/admin/network-telemetry")
      .then((r) => r.json())
      .then(setData);
  }, []);

  if (!data) {
    return <div className="text-xs text-zinc-400 py-12">Loading encrypted traffic telemetry...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Lock className="w-5 h-5 text-[#d4af37]" /> Encrypted Traffic Security & IDS Rules
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Metadata-based TLS monitoring and optional Suricata/Zeek integration architecture.
          </p>
        </div>
        <Badge variant={data.isSimulatedFallback ? "yellow" : "green"}>
          <Radio className="w-3 h-3" /> {data.mode} {data.isSimulatedFallback ? "(Simulated Adapter)" : "(Live)"}
        </Badge>
      </div>

      {/* Honest Policy Box */}
      <Card className="border-sky-500/30 bg-[#0d1218]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sky-300">
            <EyeOff className="w-4 h-4" /> Encrypted-Traffic Visibility Boundary
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs text-zinc-300">
          <p className="font-medium text-white">{data.statusMessage}</p>
          <ul className="space-y-1.5 list-disc list-inside text-zinc-300 pt-1">
            {data.encryptedTrafficPolicy.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
          <div className="pt-3 flex flex-wrap gap-2">
            <Badge variant={data.suricataAvailable ? "green" : "default"}>
              Suricata EVE Log: {data.suricataAvailable ? "Connected" : "Not Present (Fallback Active)"}
            </Badge>
            <Badge variant={data.zeekAvailable ? "green" : "default"}>
              Zeek Logs: {data.zeekAvailable ? "Connected" : "Not Present (Fallback Active)"}
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* Network Metadata Flows */}
      <Card>
        <CardHeader>
          <CardTitle>Encrypted Flow Metadata Stream</CardTitle>
          {data.isSimulatedFallback && (
            <Badge variant="gold">Simulated Local Metadata</Badge>
          )}
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#0d0d11] text-zinc-400 border-b border-[#22222a]">
              <tr>
                <th className="text-left px-4 py-3">Source</th>
                <th className="text-left px-3 py-3">Src IP → Destination</th>
                <th className="text-left px-3 py-3">TLS / Proto</th>
                <th className="text-left px-3 py-3">JA3-Style Fingerprint</th>
                <th className="text-left px-3 py-3">Pkt Rate</th>
                <th className="text-left px-3 py-3">Assessment</th>
                <th className="text-right px-4 py-3">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e1e26]">
              {data.recentFlows.map((f) => (
                <tr key={f.id}>
                  <td className="px-4 py-3">
                    <Badge variant={f.isSimulated ? "default" : "green"}>{f.source}</Badge>
                  </td>
                  <td className="px-3 py-3 font-mono text-zinc-200">
                    {f.srcIp} → {f.destHost}:{f.destPort}
                  </td>
                  <td className="px-3 py-3 font-mono text-zinc-300">
                    {f.tlsVersion} ({f.protocol})
                  </td>
                  <td className="px-3 py-3 font-mono text-[10px] text-zinc-400 max-w-[180px] truncate">
                    {f.ja3Fingerprint}
                  </td>
                  <td className="px-3 py-3 font-mono text-zinc-200">{f.packetRate}/s</td>
                  <td className="px-3 py-3">
                    {f.anomalyFlag ? (
                      <Badge variant="red">{f.signature || "Anomaly"}</Badge>
                    ) : (
                      <Badge variant="green">Normal</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-zinc-500 whitespace-nowrap">
                    {formatTimestamp(f.timestamp)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* 10 IDS Rule Catalog */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#d4af37]" /> Active 10-Rule IDS Catalog & Dynamic Weights
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {data.rules.map((r) => (
            <div
              key={r.id}
              className="rounded-lg bg-[#0a0a0e] border border-[#22222a] p-3.5 flex items-start justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-[#ecc94b]">{r.id}</span>
                  <span className="text-xs font-semibold text-white">{r.name}</span>
                </div>
                <p className="text-[11px] text-zinc-400 mt-1">{r.description}</p>
              </div>
              <Badge variant="gold">+{r.basePoints} pts</Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* TLS Hardening Guide */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-emerald-400" /> Production HTTPS/TLS Hardening Checklist
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-zinc-300 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            "Terminate TLS 1.3 at Nginx/Caddy reverse proxy using Let's Encrypt or institutional CA certificates.",
            "Set COOKIE_SECURE=true in production so session cookies transmit strictly over HTTPS.",
            "Enable HSTS (Strict-Transport-Security) — pre-configured in next.config.ts.",
            "Forward X-Forwarded-For & X-Real-IP from trusted reverse proxy for accurate IDS IP correlation.",
          ].map((item, idx) => (
            <div key={idx} className="rounded-lg bg-[#0a0a0e] border border-[#22222a] p-3">
              {item}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
