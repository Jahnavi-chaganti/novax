"use client";

import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { playAlertSound } from "@/lib/realtime/sound";

export interface LiveEventPayload {
  id: string;
  eventType: string;
  sourceIp: string;
  targetEmail: string | null;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  riskScore: number;
  detectionReason: string;
  automatedAction: string;
  status: string;
  isSimulated: boolean;
  telemetrySource: string;
  createdAt: string;
}

export interface LiveAlertToast {
  id: string;
  alertCode: string;
  title: string;
  description: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  sourceIp: string;
  riskScore: number;
  createdAt: string;
}

interface RealtimeContextValue {
  connected: boolean;
  unreadCount: number;
  setUnreadCount: React.Dispatch<React.SetStateAction<number>>;
  soundEnabled: boolean;
  setSoundEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  liveEvents: LiveEventPayload[];
  toasts: LiveAlertToast[];
  dismissToast: (id: string) => void;
  lastEventTick: number;
}

const RealtimeContext = createContext<RealtimeContextValue>({
  connected: false,
  unreadCount: 0,
  setUnreadCount: () => {},
  soundEnabled: true,
  setSoundEnabled: () => {},
  liveEvents: [],
  toasts: [],
  dismissToast: () => {},
  lastEventTick: 0,
});

export function useAdminRealtime() {
  return useContext(RealtimeContext);
}

export function AdminRealtimeProvider({ children }: { children: React.ReactNode }) {
  const [connected, setConnected] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [liveEvents, setLiveEvents] = useState<LiveEventPayload[]>([]);
  const [toasts, setToasts] = useState<LiveAlertToast[]>([]);
  const [lastEventTick, setLastEventTick] = useState(0);
  const soundRef = useRef(soundEnabled);

  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    // Load initial unread count
    fetch("/api/admin/overview")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.metrics?.unreadAlerts !== undefined) {
          setUnreadCount(d.metrics.unreadAlerts);
        }
        if (d?.recentEvents) {
          setLiveEvents(d.recentEvents);
        }
      })
      .catch(() => {});

    const source = new EventSource("/api/events/stream");

    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);

    source.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === "HEARTBEAT") {
          setConnected(true);
          return;
        }

        setLastEventTick(Date.now());

        if (msg.payload?.event) {
          const event = msg.payload.event as LiveEventPayload;
          setLiveEvents((prev) => [event, ...prev].slice(0, 60));
        }

        if (msg.type === "SECURITY_ALERT" && msg.payload?.alert) {
          const alert = msg.payload.alert as LiveAlertToast;
          setUnreadCount((c) => c + 1);
          setToasts((prev) => [alert, ...prev].slice(0, 4));
          if (soundRef.current && (alert.severity === "HIGH" || alert.severity === "CRITICAL")) {
            playAlertSound(alert.severity);
          }
          setTimeout(() => {
            setToasts((prev) => prev.filter((t) => t.id !== alert.id));
          }, 9000);
        }
      } catch {
        // Ignore malformed messages
      }
    };

    return () => {
      source.close();
      setConnected(false);
    };
  }, []);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <RealtimeContext.Provider
      value={{
        connected,
        unreadCount,
        setUnreadCount,
        soundEnabled,
        setSoundEnabled,
        liveEvents,
        toasts,
        dismissToast,
        lastEventTick,
      }}
    >
      {children}
    </RealtimeContext.Provider>
  );
}
