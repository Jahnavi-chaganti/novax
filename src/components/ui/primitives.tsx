import React from "react";
import { cn } from "@/lib/utils";

export function Button({
  className,
  variant = "primary",
  size = "md",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "outline" | "danger" | "ghost" | "success";
  size?: "sm" | "md" | "lg";
}) {
  const variants = {
    primary:
      "bg-[#d4af37] text-[#070709] hover:bg-[#e5c14d] font-semibold border border-[#d4af37]/80 shadow-sm",
    secondary:
      "bg-[#1c1c24] text-zinc-100 hover:bg-[#262632] border border-[#2f2f3b]",
    outline:
      "bg-transparent text-[#d4af37] hover:bg-[#d4af37]/10 border border-[#d4af37]/40",
    danger:
      "bg-red-500/15 text-red-400 hover:bg-red-500/25 border border-red-500/40",
    success:
      "bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 border border-emerald-500/40",
    ghost:
      "bg-transparent text-zinc-300 hover:text-white hover:bg-white/5 border border-transparent",
  };
  const sizes = {
    sm: "px-2.5 py-1.5 text-xs rounded-md",
    md: "px-4 py-2 text-sm rounded-lg",
    lg: "px-5 py-2.5 text-sm rounded-lg",
  };

  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
}

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-xl bg-[#111115] border border-[#27272f] shadow-lg shadow-black/40",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("px-5 py-4 border-b border-[#22222a] flex items-center justify-between gap-3", className)}>
      {children}
    </div>
  );
}

export function CardTitle({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <h3 className={cn("text-sm font-semibold tracking-wide text-zinc-100", className)}>
      {children}
    </h3>
  );
}

export function CardContent({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={cn("p-5", className)}>{children}</div>;
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "w-full rounded-lg bg-[#0a0a0e] border border-[#2c2c36] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#d4af37]/70 focus:ring-1 focus:ring-[#d4af37]/40 transition-colors",
        className
      )}
      {...props}
    />
  );
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full rounded-lg bg-[#0a0a0e] border border-[#2c2c36] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#d4af37]/70 focus:ring-1 focus:ring-[#d4af37]/40 transition-colors",
        className
      )}
      {...props}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "w-full rounded-lg bg-[#0a0a0e] border border-[#2c2c36] px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-[#d4af37]/70 focus:ring-1 focus:ring-[#d4af37]/40 transition-colors",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Badge({
  className,
  variant = "default",
  children,
}: {
  className?: string;
  variant?: "default" | "gold" | "green" | "yellow" | "red" | "blue" | "orange";
  children: React.ReactNode;
}) {
  const styles = {
    default: "bg-zinc-800/80 text-zinc-300 border-zinc-700/80",
    gold: "bg-[#d4af37]/15 text-[#ecc94b] border-[#d4af37]/35",
    green: "bg-emerald-500/15 text-emerald-400 border-emerald-500/35",
    yellow: "bg-amber-500/15 text-amber-300 border-amber-500/35",
    orange: "bg-orange-500/15 text-orange-400 border-orange-500/35",
    red: "bg-red-500/15 text-red-400 border-red-500/40",
    blue: "bg-sky-500/15 text-sky-300 border-sky-500/35",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md border tracking-wide uppercase whitespace-nowrap",
        styles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: string }) {
  const map: Record<string, "green" | "yellow" | "orange" | "red"> = {
    LOW: "green",
    MEDIUM: "yellow",
    HIGH: "orange",
    CRITICAL: "red",
  };
  return <Badge variant={map[severity] || "default"}>{severity}</Badge>;
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, "green" | "yellow" | "red" | "blue" | "gold" | "default"> = {
    ACTIVE: "green",
    ONLINE: "green",
    ALLOWED: "green",
    APPROVED: "green",
    RESOLVED: "green",
    OPEN: "red",
    BLOCKED: "red",
    CRITICAL: "red",
    SUSPENDED: "red",
    DENIED: "red",
    REJECTED: "red",
    LOCKED: "yellow",
    PENDING: "yellow",
    DETECTED: "yellow",
    MITIGATED: "gold",
    INVESTIGATING: "blue",
    ACKNOWLEDGED: "blue",
    RESTRICTED: "gold",
    REVOKED: "default",
    DISMISSED: "default",
  };
  return <Badge variant={map[status] || "default"}>{status.replace(/_/g, " ")}</Badge>;
}

export function EmptyState({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      <div className="w-11 h-11 rounded-xl bg-[#181820] border border-[#2c2c36] flex items-center justify-center text-[#d4af37] mb-3">
        {icon}
      </div>
      <p className="text-sm font-medium text-zinc-200">{title}</p>
      <p className="text-xs text-zinc-500 mt-1 max-w-sm">{description}</p>
    </div>
  );
}

export function RiskBar({ score }: { score: number }) {
  const color =
    score >= 70
      ? "bg-red-500"
      : score >= 40
        ? "bg-orange-400"
        : score >= 20
          ? "bg-amber-400"
          : "bg-emerald-400";
  return (
    <div className="flex items-center gap-2 min-w-[92px]">
      <div className="h-1.5 w-14 bg-zinc-800 rounded-full overflow-hidden">
        <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${Math.min(100, Math.max(4, score))}%` }} />
      </div>
      <span className="font-mono text-xs text-zinc-200">{score}</span>
    </div>
  );
}
