"use client";

import type {
  ClientSignalingMessage,
  ServerSignalingMessage,
  SignalingConnectionState,
} from "@/lib/types";
import { computeBackoffMs, sleep } from "@/lib/reconnect";

export const DEFAULT_SIGNALING_URL = "ws://localhost:8787";

export function getSignalingUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SIGNALING_URL?.trim() || DEFAULT_SIGNALING_URL
  );
}

export type SignalingHandlers = {
  onOpen?: () => void;
  onClose?: (code: number, reason: string) => void;
  onState?: (s: SignalingConnectionState) => void;
  onServerMessage?: (msg: ServerSignalingMessage) => void;
};

export function parseSignalingJson(raw: string): unknown | null {
  try {
    const v = JSON.parse(raw) as unknown;
    if (v === null || typeof v !== "object") return null;
    return v;
  } catch {
    return null;
  }
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

export function asPeerInfo(
  v: unknown,
): { peerId: string; displayName: string } | null {
  if (!isRecord(v)) return null;
  const peerId = v.peerId;
  const displayName = v.displayName;
  if (typeof peerId !== "string" || typeof displayName !== "string") return null;
  return { peerId, displayName };
}

export function parseServerSignalingMessage(
  raw: string,
): ServerSignalingMessage | null {
  const v = parseSignalingJson(raw);
  if (!isRecord(v) || typeof v.type !== "string") return null;
  switch (v.type) {
    case "welcome":
      if (typeof v.peerId === "string") return { type: "welcome", peerId: v.peerId };
      return null;
    case "room-state": {
      if (typeof v.channelId !== "string" || !Array.isArray(v.peers)) return null;
      const peers = v.peers
        .map(asPeerInfo)
        .filter((p): p is NonNullable<typeof p> => p !== null);
      return { type: "room-state", channelId: v.channelId, peers };
    }
    case "pair-ready": {
      if (typeof v.isOfferer !== "boolean") return null;
      const remote = asPeerInfo(v.remote);
      if (!remote) return null;
      return { type: "pair-ready", isOfferer: v.isOfferer, remote };
    }
    case "pair-blocked": {
      const reason = v.reason;
      if (
        reason === "waiting" ||
        reason === "room_full" ||
        reason === "left"
      ) {
        return { type: "pair-blocked", reason };
      }
      return null;
    }
    case "sdp-offer":
      if (typeof v.from === "string" && typeof v.sdp === "string") {
        return { type: "sdp-offer", from: v.from, sdp: v.sdp };
      }
      return null;
    case "sdp-answer":
      if (typeof v.from === "string" && typeof v.sdp === "string") {
        return { type: "sdp-answer", from: v.from, sdp: v.sdp };
      }
      return null;
    case "ice-candidate":
      if (typeof v.from !== "string") return null;
      return {
        type: "ice-candidate",
        from: v.from,
        candidate: (v.candidate ?? null) as RTCIceCandidateInit | null,
      };
    case "error":
      if (typeof v.message === "string") {
        return { type: "error", message: v.message };
      }
      return null;
    default:
      return null;
  }
}

export function serializeClientMessage(msg: ClientSignalingMessage): string {
  return JSON.stringify(msg);
}

export class SignalingClient {
  private ws: WebSocket | null = null;
  private reconnectAttempt = 0;
  private closedByUser = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly handlers: SignalingHandlers;

  constructor(handlers: SignalingHandlers = {}) {
    this.handlers = handlers;
  }

  connect(url = getSignalingUrl()): void {
    this.closedByUser = false;
    this.openSocket(url);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private openSocket(url: string): void {
    this.clearReconnectTimer();
    if (typeof WebSocket === "undefined") return;
    this.handlers.onState?.("connecting");
    try {
      this.ws = new WebSocket(url);
    } catch {
      this.scheduleReconnect(url);
      return;
    }
    this.ws.addEventListener("open", () => {
      this.reconnectAttempt = 0;
      this.handlers.onState?.("open");
      this.handlers.onOpen?.();
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = parseServerSignalingMessage(String(ev.data));
      if (msg) this.handlers.onServerMessage?.(msg);
    });
    this.ws.addEventListener("close", (ev) => {
      this.ws = null;
      this.handlers.onClose?.(ev.code, ev.reason);
      if (!this.closedByUser) {
        this.handlers.onState?.("reconnecting");
        this.scheduleReconnect(url);
      } else {
        this.handlers.onState?.("closed");
      }
    });
    this.ws.addEventListener("error", () => {
      /* close follows */
    });
  }

  private scheduleReconnect(url: string): void {
    if (this.closedByUser) return;
    const delay = computeBackoffMs(this.reconnectAttempt++);
    this.reconnectTimer = setTimeout(() => {
      this.openSocket(url);
    }, delay);
  }

  send(msg: ClientSignalingMessage): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(serializeClientMessage(msg));
    return true;
  }

  async close(): Promise<void> {
    this.closedByUser = true;
    this.clearReconnectTimer();
    const w = this.ws;
    this.ws = null;
    if (w && w.readyState === WebSocket.OPEN) {
      try {
        w.close(1000, "client_close");
      } catch {
        /* ignore */
      }
    }
    this.handlers.onState?.("closed");
    await sleep(0);
  }
}
