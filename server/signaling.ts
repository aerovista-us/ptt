/**
 * AeroVista Frontier signaling: HTTP /health + WebSocket rooms (1:1 per channel).
 * Run: tsx server/signaling.ts  |  PORT default 8787
 */

import http from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import type { RawData } from "ws";

const PORT = Number(process.env.PORT || 8787);

type ClientJson =
  | {
      type: "join";
      channelId: string;
      peerId: string;
      displayName: string;
    }
  | { type: "leave" }
  | { type: "sdp-offer"; sdp: string }
  | { type: "sdp-answer"; sdp: string }
  | { type: "ice-candidate"; candidate: RTCIceCandidateInit | null };

type Peer = {
  peerId: string;
  displayName: string;
  ws: WebSocket;
};

const rooms = new Map<string, Map<string, Peer>>();

function safeJson(raw: RawData): unknown | null {
  try {
    const t = typeof raw === "string" ? raw : raw.toString("utf8");
    const v = JSON.parse(t) as unknown;
    return v && typeof v === "object" ? v : null;
  } catch {
    return null;
  }
}

function broadcast(
  channelId: string,
  msg: object,
  exceptPeerId?: string,
): void {
  const r = rooms.get(channelId);
  if (!r) return;
  const s = JSON.stringify(msg);
  for (const [id, p] of r) {
    if (exceptPeerId && id === exceptPeerId) continue;
    if (p.ws.readyState === WebSocket.OPEN) p.ws.send(s);
  }
}

function roomStateMessage(channelId: string) {
  const r = rooms.get(channelId);
  const peers = r
    ? [...r.values()].map((p) => ({
        peerId: p.peerId,
        displayName: p.displayName,
      }))
    : [];
  return { type: "room-state" as const, channelId, peers };
}

function emitPairing(channelId: string): void {
  const r = rooms.get(channelId);
  if (!r) return;
  const ids = [...r.keys()].sort();
  if (ids.length < 2) {
    for (const p of r.values()) {
      if (p.ws.readyState === WebSocket.OPEN) {
        p.ws.send(JSON.stringify({ type: "pair-blocked", reason: "waiting" }));
      }
    }
    return;
  }
  if (ids.length > 2) {
    for (const p of r.values()) {
      if (p.ws.readyState === WebSocket.OPEN) {
        p.ws.send(JSON.stringify({ type: "error", message: "room_full" }));
      }
    }
    return;
  }
  const [a, b] = ids;
  const offererId = a < b ? a : b;
  const pa = r.get(a)!;
  const pb = r.get(b)!;
  const msgA = {
    type: "pair-ready" as const,
    isOfferer: offererId === a,
    remote: { peerId: pb.peerId, displayName: pb.displayName },
  };
  const msgB = {
    type: "pair-ready" as const,
    isOfferer: offererId === b,
    remote: { peerId: pa.peerId, displayName: pa.displayName },
  };
  if (pa.ws.readyState === WebSocket.OPEN) pa.ws.send(JSON.stringify(msgA));
  if (pb.ws.readyState === WebSocket.OPEN) pb.ws.send(JSON.stringify(msgB));
}

function otherPeerId(channelId: string, self: string): string | null {
  const r = rooms.get(channelId);
  if (!r || r.size !== 2) return null;
  for (const id of r.keys()) {
    if (id !== self) return id;
  }
  return null;
}

function removePeer(channelId: string, peerId: string): void {
  const r = rooms.get(channelId);
  if (!r) return;
  r.delete(peerId);
  if (r.size === 0) rooms.delete(channelId);
  else {
    broadcast(channelId, roomStateMessage(channelId));
    emitPairing(channelId);
  }
}

const server = http.createServer((req, res) => {
  if (req.url === "/health" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("ok");
    return;
  }
  res.writeHead(404);
  res.end();
});

const wss = new WebSocketServer({ server });

wss.on("connection", (ws) => {
  let joinedChannel: string | null = null;
  let joinedPeerId: string | null = null;

  ws.on("message", (raw) => {
    const v = safeJson(raw);
    if (!v || typeof v !== "object" || !("type" in v)) return;
    const msg = v as ClientJson;

    if (msg.type === "join") {
      const channelId = String(msg.channelId || "").slice(0, 64);
      const peerId = String(msg.peerId || "").slice(0, 128);
      const displayName = String(msg.displayName || "Peer").slice(0, 40);
      if (!channelId || !peerId) {
        ws.send(JSON.stringify({ type: "error", message: "invalid_join" }));
        return;
      }
      if (joinedChannel && joinedPeerId) {
        removePeer(joinedChannel, joinedPeerId);
      }
      let r = rooms.get(channelId);
      if (!r) {
        r = new Map();
        rooms.set(channelId, r);
      }
      if (r.size >= 2 && !r.has(peerId)) {
        ws.send(
          JSON.stringify({ type: "error", message: "room_full" }),
        );
        return;
      }
      if (r.has(peerId)) {
        const existing = r.get(peerId)!;
        try {
          existing.ws.close();
        } catch {
          /* ignore */
        }
        r.delete(peerId);
      }
      r.set(peerId, { peerId, displayName, ws });
      joinedChannel = channelId;
      joinedPeerId = peerId;
      ws.send(JSON.stringify({ type: "welcome", peerId }));
      broadcast(channelId, roomStateMessage(channelId));
      emitPairing(channelId);
      return;
    }

    if (!joinedChannel || !joinedPeerId) return;

    if (msg.type === "leave") {
      removePeer(joinedChannel, joinedPeerId);
      joinedChannel = null;
      joinedPeerId = null;
      return;
    }

    const target = otherPeerId(joinedChannel, joinedPeerId);
    if (!target) return;
    const r = rooms.get(joinedChannel);
    const dest = r?.get(target);
    if (!dest || dest.ws.readyState !== WebSocket.OPEN) return;

    if (msg.type === "sdp-offer") {
      dest.ws.send(
        JSON.stringify({
          type: "sdp-offer",
          from: joinedPeerId,
          sdp: msg.sdp,
        }),
      );
    } else if (msg.type === "sdp-answer") {
      dest.ws.send(
        JSON.stringify({
          type: "sdp-answer",
          from: joinedPeerId,
          sdp: msg.sdp,
        }),
      );
    } else if (msg.type === "ice-candidate") {
      dest.ws.send(
        JSON.stringify({
          type: "ice-candidate",
          from: joinedPeerId,
          candidate: msg.candidate,
        }),
      );
    }
  });

  ws.on("close", () => {
    if (joinedChannel && joinedPeerId) {
      removePeer(joinedChannel, joinedPeerId);
    }
  });
});

server.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(
    `[frontier-signaling] listening ws+http on :${PORT} (health GET /health)`,
  );
});
