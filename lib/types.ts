/** Shared Frontier / signaling types */

export type PttBehavior = "hold" | "toggle";

export type LinkDotState = "" | "ok" | "warn" | "wait";

export type SignalingConnectionState =
  | "idle"
  | "connecting"
  | "open"
  | "reconnecting"
  | "closed"
  | "error";

export interface PeerInfo {
  peerId: string;
  displayName: string;
}

/** Messages client → server */
export type ClientSignalingMessage =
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

/** Messages server → client */
export type ServerSignalingMessage =
  | { type: "welcome"; peerId: string }
  | {
      type: "room-state";
      channelId: string;
      peers: PeerInfo[];
    }
  | { type: "pair-ready"; isOfferer: boolean; remote: PeerInfo }
  | { type: "pair-blocked"; reason: "waiting" | "room_full" | "left" }
  | { type: "sdp-offer"; from: string; sdp: string }
  | { type: "sdp-answer"; from: string; sdp: string }
  | {
      type: "ice-candidate";
      from: string;
      candidate: RTCIceCandidateInit | null;
    }
  | { type: "error"; message: string };

export type AnySignalingMessage = ClientSignalingMessage | ServerSignalingMessage;

export interface TailscaleProbeResult {
  ok: boolean;
  latencyMs?: number;
  detail: string;
}

/* end */
