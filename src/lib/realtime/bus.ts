import { EventEmitter } from "node:events";

export interface RealtimeMessage {
  type: "SECURITY_EVENT" | "SECURITY_ALERT" | "IP_BLOCKED" | "IP_UNBLOCKED" | "INCIDENT_UPDATED" | "HEARTBEAT";
  payload: unknown;
  timestamp: string;
}

const globalForBus = globalThis as unknown as {
  __aegisEventBus?: EventEmitter;
};

export function getEventBus(): EventEmitter {
  if (!globalForBus.__aegisEventBus) {
    const bus = new EventEmitter();
    bus.setMaxListeners(100);
    globalForBus.__aegisEventBus = bus;
  }
  return globalForBus.__aegisEventBus;
}

export function publishRealtimeEvent(message: RealtimeMessage) {
  const bus = getEventBus();
  bus.emit("security-event", message);
}

export function subscribeRealtimeEvents(listener: (message: RealtimeMessage) => void): () => void {
  const bus = getEventBus();
  bus.on("security-event", listener);
  return () => {
    bus.off("security-event", listener);
  };
}
