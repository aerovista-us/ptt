"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChannelList } from "@/components/ChannelList";
import { DiagnosticsDrawer } from "@/components/DiagnosticsDrawer";
import { PresenceCard } from "@/components/PresenceCard";
import { PTTButton } from "@/components/PTTButton";
import { StatusBar } from "@/components/StatusBar";
import { getMicStream, setMicTransmitting } from "@/lib/audio";
import type {
  LinkDotState,
  PeerInfo,
  PttBehavior,
  ServerSignalingMessage,
  SignalingConnectionState,
} from "@/lib/types";
import { probeTailscalePath } from "@/lib/tailscale";
import {
  attachLocalAudioTracks,
  createAnswerWithAudio,
  createHostOnlyPeerConnection,
  createOfferWithAudio,
  wireIceCandidateSender,
} from "@/lib/webrtc";
import { sleep } from "@/lib/reconnect";
import { SignalingClient, getSignalingUrl } from "@/lib/signaling";
import {
  isBrowserSecureContext,
  serviceWorkerSupportedInContext,
  wakeLockSupportedInContext,
} from "@/lib/secureContext";

const LS = {
  handle: "frontier.handle",
  channel: "frontier.channel",
  behavior: "frontier.behavior",
  monitor: "frontier.monitorVolume",
};

const SHOW_MANUAL =
  process.env.NEXT_PUBLIC_FEATURE_MANUAL_PAIRING === "true";

/** Chromium `beforeinstallprompt` (not always present in TS DOM typings). */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};

/** `randomUUID` is missing on http:// non-localhost (not a secure context). */
function newPeerId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function loadPeerId(): string {
  if (typeof window === "undefined") return "";
  let id = sessionStorage.getItem("frontier.peerId");
  if (!id) {
    id = newPeerId();
    sessionStorage.setItem("frontier.peerId", id);
  }
  return id;
}

function b64(obj: unknown): string {
  return btoa(JSON.stringify(obj));
}

function unb64(text: string): RTCSessionDescriptionInit {
  return JSON.parse(atob(text.trim())) as RTCSessionDescriptionInit;
}

export function FrontierApp() {
  const peerId = useRef<string>("");
  const [peerIdReady, setPeerIdReady] = useState(false);

  const [handle, setHandle] = useState("Ranger");
  const [channel, setChannel] = useState("Frontier Main");
  const [behavior, setBehavior] = useState<PttBehavior>("hold");
  const [monitorVol, setMonitorVol] = useState(100);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  const [peers, setPeers] = useState<PeerInfo[]>([]);
  const [signalingState, setSignalingState] =
    useState<SignalingConnectionState>("idle");
  const [iceGathering, setIceGathering] = useState("new");
  const [pcState, setPcState] = useState("none");

  const [link, setLink] = useState({ label: "Link", value: "Idle", dot: "" as LinkDotState });
  const [mic, setMic] = useState({ label: "Mic", value: "Not armed", dot: "" as LinkDotState });
  const [tx, setTx] = useState({ label: "Transmit", value: "Muted", dot: "" as LinkDotState });

  const [isTalking, setIsTalking] = useState(false);
  const [isLatched, setIsLatched] = useState(false);

  const [pttMain, setPttMain] = useState("Pair First");
  const [pttSub, setPttSub] = useState("Private PTT ready after connection");

  const [events, setEvents] = useState<string[]>([]);
  const [diagOpen, setDiagOpen] = useState(false);
  const [pairingOpen, setPairingOpen] = useState(false);
  const [showInsecureBanner, setShowInsecureBanner] = useState(false);
  const [dismissInsecureBanner, setDismissInsecureBanner] = useState(false);

  const [offerOut, setOfferOut] = useState("");
  const [offerIn, setOfferIn] = useState("");
  const [answerOut, setAnswerOut] = useState("");
  const [answerIn, setAnswerIn] = useState("");

  const [installable, setInstallable] = useState(false);
  const deferredPrompt = useRef<InstallPromptEvent | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const wakeLabelRef = useRef("Keep Awake");
  const [wakeLabel, setWakeLabel] = useState("Keep Awake");

  const signalingRef = useRef<SignalingClient | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const iceOffRef = useRef<(() => void) | null>(null);
  const pendingPairRef = useRef<{ isOfferer: boolean; remote: PeerInfo } | null>(null);
  const manualPcRef = useRef<RTCPeerConnection | null>(null);

  const log = useCallback((msg: string) => {
    const stamp = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    setEvents((prev) => [`[${stamp}] ${msg}`, ...prev].slice(0, 10));
  }, []);

  useEffect(() => {
    setShowInsecureBanner(typeof window !== "undefined" && !window.isSecureContext);
    peerId.current = loadPeerId();
    setPeerIdReady(true);
    setHandle(localStorage.getItem(LS.handle) || "Ranger");
    setChannel(localStorage.getItem(LS.channel) || "Frontier Main");
    setBehavior((localStorage.getItem(LS.behavior) as PttBehavior) || "hold");
    setMonitorVol(Number(localStorage.getItem(LS.monitor) || "100"));
  }, []);

  useEffect(() => {
    localStorage.setItem(LS.handle, handle);
    localStorage.setItem(LS.channel, channel);
    localStorage.setItem(LS.behavior, behavior);
    localStorage.setItem(LS.monitor, String(monitorVol));
  }, [handle, channel, behavior, monitorVol]);

  useEffect(() => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.volume = monitorVol / 100;
    }
  }, [monitorVol]);

  const disconnectPc = useCallback(() => {
    setIsTalking(false);
    setIsLatched(false);
    if (localStreamRef.current) setMicTransmitting(localStreamRef.current, false);
    iceOffRef.current?.();
    iceOffRef.current = null;
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {
        /* ignore */
      }
    }
    pcRef.current = null;
    if (remoteAudioRef.current) {
      remoteAudioRef.current.pause();
      remoteAudioRef.current.srcObject = null;
    }
    setPcState("none");
    setIceGathering("new");
    pendingPairRef.current = null;
  }, []);

  const attachRemoteAudio = useCallback(
    (stream: MediaStream) => {
      let a = remoteAudioRef.current;
      if (!a) {
        a = new Audio();
        a.autoplay = true;
        // @ts-expect-error iOS
        a.playsInline = true;
        remoteAudioRef.current = a;
      }
      a.srcObject = stream;
      a.volume = monitorVol / 100;
    },
    [monitorVol],
  );

  const wirePc = useCallback((pc: RTCPeerConnection) => {
      iceOffRef.current?.();
      iceOffRef.current = wireIceCandidateSender(pc, (c) => {
        signalingRef.current?.send({ type: "ice-candidate", candidate: c });
      });

      pc.ontrack = (ev) => {
        if (ev.streams[0]) attachRemoteAudio(ev.streams[0]);
        log("Remote audio stream attached.");
      };

      pc.onconnectionstatechange = () => {
        const s = pc.connectionState;
        setPcState(s);
        if (s === "connected") {
          setLink({ label: "Link", value: "Connected", dot: "ok" });
          log("Peer link connected. Push-to-talk is live.");
        } else if (s === "connecting") {
          setLink({ label: "Link", value: "Connecting", dot: "wait" });
        } else if (s === "failed" || s === "disconnected" || s === "closed") {
          setLink({
            label: "Link",
            value: "Disconnected",
            dot: "warn",
          });
          log(`Peer link ${s}.`);
        }
      };

      pc.onicegatheringstatechange = () => {
        setIceGathering(pc.iceGatheringState);
        if (pc.iceGatheringState === "gathering") {
          setLink({ label: "Link", value: "Gathering route", dot: "wait" });
        }
        if (pc.iceGatheringState === "complete") {
          setLink({
            label: "Link",
            value: pc.connectionState === "connected" ? "Connected" : "Route ready",
            dot: "ok",
          });
        }
      };
  }, [attachRemoteAudio, log]);

  const beginOfferer = useCallback(async () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    disconnectPc();
    const pc = createHostOnlyPeerConnection();
    pcRef.current = pc;
    wirePc(pc);
    attachLocalAudioTracks(pc, stream);
    setLink({ label: "Link", value: "Gathering route", dot: "wait" });
    const offer = await createOfferWithAudio(pc);
    signalingRef.current?.send({
      type: "sdp-offer",
      sdp: offer.sdp ?? "",
    });
  }, [disconnectPc, wirePc]);

  const beginAnswererFromOffer = useCallback(
    async (sdp: string) => {
      const stream = localStreamRef.current;
      if (!stream) return;
      disconnectPc();
      const pc = createHostOnlyPeerConnection();
      pcRef.current = pc;
      wirePc(pc);
      await pc.setRemoteDescription({ type: "offer", sdp });
      attachLocalAudioTracks(pc, stream);
      const answer = await createAnswerWithAudio(pc);
      signalingRef.current?.send({
        type: "sdp-answer",
        sdp: answer.sdp ?? "",
      });
    },
    [disconnectPc, wirePc],
  );

  const applyAnswer = useCallback(
    async (sdp: string) => {
      const pc = pcRef.current;
      if (!pc) return;
      await pc.setRemoteDescription({ type: "answer", sdp });
    },
    [],
  );

  const onServerMessage = useCallback(
    (msg: ServerSignalingMessage) => {
      if (msg.type === "room-state") {
        setPeers(msg.peers);
        if (msg.peers.length < 2) {
          disconnectPc();
          setLink({
            label: "Link",
            value: localStreamRef.current ? "Ready to pair" : "Idle",
            dot: localStreamRef.current ? "ok" : ("" as LinkDotState),
          });
        }
      }
      if (msg.type === "pair-ready") {
        pendingPairRef.current = {
          isOfferer: msg.isOfferer,
          remote: msg.remote,
        };
        if (!localStreamRef.current) {
          log("Peer joined — arm the microphone to negotiate.");
          return;
        }
        if (msg.isOfferer) void beginOfferer();
        pendingPairRef.current = null;
      }
      if (msg.type === "pair-blocked") {
        pendingPairRef.current = null;
      }
      if (msg.type === "sdp-offer") {
        void beginAnswererFromOffer(msg.sdp);
      }
      if (msg.type === "sdp-answer") {
        void applyAnswer(msg.sdp);
      }
      if (msg.type === "ice-candidate") {
        const pc = pcRef.current;
        if (!pc || !msg.candidate) return;
        void pc.addIceCandidate(msg.candidate).catch(() => {
          /* ignore */
        });
      }
      if (msg.type === "error") {
        log(`Signaling: ${msg.message}`);
      }
    },
    [applyAnswer, beginAnswererFromOffer, beginOfferer, disconnectPc, log],
  );

  useEffect(() => {
    if (!peerIdReady) return;
    const client = new SignalingClient({
      onState: (s) => setSignalingState(s),
      onOpen: () => {
        const cid = channel.trim() || "Frontier Main";
        client.send({
          type: "join",
          channelId: cid,
          peerId: peerId.current,
          displayName: handle.trim() || "Peer",
        });
      },
      onServerMessage: onServerMessage,
    });
    signalingRef.current = client;
    client.connect(getSignalingUrl());
    return () => {
      void client.close();
      signalingRef.current = null;
    };
  }, [peerIdReady, channel, handle, onServerMessage]);

  useEffect(() => {
    const stream = localStreamRef.current;
    const pending = pendingPairRef.current;
    if (!stream || !pending) return;
    if (pending.isOfferer) void beginOfferer();
    pendingPairRef.current = null;
  }, [localStream, beginOfferer]);

  const updatePttVisual = useCallback(() => {
    const pc = pcRef.current;
    const stream = localStreamRef.current;
    if (isTalking) {
      setPttMain("TRANSMITTING");
      setPttSub("Release to mute");
      setTx({ label: "Transmit", value: "Live", dot: "warn" });
    } else if (pc && pc.connectionState === "connected") {
      setPttMain("READY");
      setPttSub(
        behavior === "toggle"
          ? "Tap to talk / tap again to mute"
          : "Hold to talk",
      );
      setTx({ label: "Transmit", value: "Muted", dot: "ok" });
    } else {
      setPttMain(stream ? "Awaiting Pair" : "Pair First");
      setPttSub(
        stream
          ? "Finish pairing to enable PTT"
          : "Private PTT ready after connection",
      );
      setTx({ label: "Transmit", value: "Muted", dot: "" });
    }
  }, [behavior, isTalking]);

  useEffect(() => {
    updatePttVisual();
  }, [updatePttVisual, pcState, localStream]);

  const armMic = async () => {
    try {
      const s = await getMicStream();
      localStreamRef.current = s;
      setLocalStream(s);
      setMic({ label: "Mic", value: "Armed", dot: "ok" });
      log("Microphone armed.");
      if (peers.length >= 2 || pendingPairRef.current) {
        setLink({ label: "Link", value: "Ready to pair", dot: "ok" });
      }
    } catch (e) {
      setMic({ label: "Mic", value: "Mic blocked", dot: "warn" });
      log(`Microphone error: ${e instanceof Error ? e.message : "unknown"}`);
    }
  };

  const disconnectSession = () => {
    disconnectPc();
    signalingRef.current?.send({ type: "leave" });
    const cid = channel.trim() || "Frontier Main";
    const name = handle.trim() || "Peer";
    signalingRef.current?.send({
      type: "join",
      channelId: cid,
      peerId: peerId.current,
      displayName: name,
    });
    setLink({
      label: "Link",
      value: localStreamRef.current ? "Ready to pair" : "Idle",
      dot: localStreamRef.current ? "ok" : ("" as LinkDotState),
    });
    log("Disconnected current session. Re-joined channel lobby.");
  };

  const onPttDown = (e: React.PointerEvent) => {
    e.preventDefault();
    if (!pcRef.current || pcRef.current.connectionState !== "connected") return;
    if (behavior === "toggle") {
      const next = !isLatched;
      setIsLatched(next);
      setIsTalking(next);
      setMicTransmitting(localStreamRef.current, next);
      updatePttVisual();
      return;
    }
    setIsTalking(true);
    setMicTransmitting(localStreamRef.current, true);
    updatePttVisual();
  };

  const onPttUp = (e: React.PointerEvent) => {
    e.preventDefault();
    if (behavior === "toggle") return;
    setIsTalking(false);
    setMicTransmitting(localStreamRef.current, false);
    updatePttVisual();
  };

  const registerSw = useCallback(async () => {
    if (!serviceWorkerSupportedInContext()) {
      log(
        "Service worker skipped (needs HTTPS or http://localhost — not available on plain http:// to this host).",
      );
      return;
    }
    try {
      await navigator.serviceWorker.register("/sw.js");
    } catch (err) {
      log(
        `Service worker unavailable: ${err instanceof Error ? err.message : "error"}`,
      );
    }
  }, [log]);

  useEffect(() => {
    void registerSw();
    if (!isBrowserSecureContext()) return;
    const bi = (ev: Event) => {
      ev.preventDefault();
      deferredPrompt.current = ev as InstallPromptEvent;
      setInstallable(true);
    };
    window.addEventListener("beforeinstallprompt", bi);
    return () => window.removeEventListener("beforeinstallprompt", bi);
  }, [registerSw]);

  useEffect(() => {
    wakeLabelRef.current = wakeLabel;
  }, [wakeLabel]);

  useEffect(() => {
    const onVis = async () => {
      if (document.visibilityState !== "visible") return;
      if (wakeLabelRef.current !== "Awake Locked") return;
      if (wakeLockRef.current) return;
      if (!wakeLockSupportedInContext()) return;
      try {
        wakeLockRef.current = await navigator.wakeLock.request("screen");
        wakeLockRef.current.addEventListener("release", () => {
          wakeLockRef.current = null;
        });
      } catch {
        /* ignore */
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const toggleWake = async () => {
    try {
      if (!wakeLockSupportedInContext()) {
        throw new Error(
          "Wake lock needs HTTPS on this origin (or http://localhost). Plain http:// to an IP is blocked by the browser.",
        );
      }
      if (!("wakeLock" in navigator)) throw new Error("Wake Lock unsupported on this browser.");
      if (wakeLockRef.current) {
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
        setWakeLabel("Keep Awake");
        log("Screen wake lock released.");
      } else {
        wakeLockRef.current = await navigator.wakeLock.request("screen");
        setWakeLabel("Awake Locked");
        log("Screen wake lock enabled.");
        wakeLockRef.current.addEventListener("release", () => {
          wakeLockRef.current = null;
          setWakeLabel("Keep Awake");
        });
      }
    } catch (err) {
      log(err instanceof Error ? err.message : "Wake lock error");
    }
  };

  const copyText = async (value: string) => {
    if (!value.trim()) return;
    const legacyCopy = () => {
      const ta = document.createElement("textarea");
      ta.value = value;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    };
    if (
      typeof window !== "undefined" &&
      window.isSecureContext &&
      navigator.clipboard?.writeText
    ) {
      try {
        await navigator.clipboard.writeText(value);
        return;
      } catch {
        legacyCopy();
        return;
      }
    }
    legacyCopy();
  };

  const manualCreatePeer = () => {
    if (manualPcRef.current) {
      try {
        manualPcRef.current.close();
      } catch {
        /* ignore */
      }
    }
    const pc = createHostOnlyPeerConnection();
    manualPcRef.current = pc;
    return pc;
  };

  const manualAttach = (pc: RTCPeerConnection) => {
    const s = localStreamRef.current;
    if (!s) return;
    attachLocalAudioTracks(pc, s);
  };

  const manualCreateOffer = async () => {
    const s = await getMicStream();
    localStreamRef.current = s;
    setLocalStream(s);
    setMic({ label: "Mic", value: "Armed", dot: "ok" });
    const pc = manualCreatePeer();
    manualAttach(pc);
    await createOfferWithAudio(pc);
    while (pc.iceGatheringState !== "complete") await sleep(50);
    const out = b64(pc.localDescription);
    setOfferOut(out);
    await copyText(out);
    log("Offer created and copied. Send it to the other device.");
  };

  const manualAnswerOffer = async () => {
    const raw = offerIn.trim();
    if (!raw) throw new Error("Paste an offer first.");
    const s = await getMicStream();
    localStreamRef.current = s;
    setLocalStream(s);
    setMic({ label: "Mic", value: "Armed", dot: "ok" });
    const pc = manualCreatePeer();
    await pc.setRemoteDescription(unb64(raw));
    manualAttach(pc);
    await createAnswerWithAudio(pc);
    while (pc.iceGatheringState !== "complete") await sleep(50);
    const out = b64(pc.localDescription);
    setAnswerOut(out);
    await copyText(out);
    log("Answer created and copied. Send it back to the first device.");
  };

  const manualAcceptAnswer = async () => {
    const raw = answerIn.trim();
    if (!raw) throw new Error("Paste an answer first.");
    const pc = manualPcRef.current ?? manualCreatePeer();
    manualPcRef.current = pc;
    await pc.setRemoteDescription(unb64(raw));
    pcRef.current = pc;
    wirePc(pc);
    log("Answer accepted. Finishing connection.");
  };

  const pttDisabled = !localStream || pcState !== "connected";

  return (
    <main className="app-shell mx-auto flex min-h-dvh max-w-[860px] flex-col gap-[14px] px-[14px] pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-[calc(14px+env(safe-area-inset-top,0px))]">
      {showInsecureBanner && !dismissInsecureBanner ? (
        <div
          className="rounded-frontier border border-frontier-warn/60 bg-[#1a1208] px-4 py-3 text-sm text-[#ffe8c8] shadow-frontier"
          role="status"
        >
          <div className="font-semibold text-frontier-warn">Limited on plain HTTP</div>
          <p className="mt-1 text-[#e6d6c4]">
            This URL is not a secure context. The mic, wake lock, PWA install, service worker, and
            clipboard may be blocked or downgraded.{" "}
            <strong className="text-frontier-text">Prefer HTTPS</strong> on your tailnet (e.g.
            reverse proxy) for full Frontier behavior.
          </p>
          <button
            type="button"
            className="mt-2 rounded-xl border border-frontier-line bg-[#0a111b] px-3 py-2 text-xs font-semibold text-frontier-text"
            onClick={() => setDismissInsecureBanner(true)}
          >
            Dismiss
          </button>
        </div>
      ) : null}
      <section className="rounded-frontier border border-frontier-line bg-gradient-to-b from-[rgba(16,24,38,0.95)] to-[rgba(10,15,23,0.98)] p-[18px] shadow-frontier">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div>
            <div className="flex items-center gap-3">
              <div
                className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl border border-[rgba(123,168,255,0.2)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(76,229,186,.14), rgba(123,168,255,.12))",
                }}
                aria-hidden
              >
                <svg viewBox="0 0 64 64" width={30} height={30} fill="none">
                  <path
                    d="M32 8 52 50H41l-9-18-9 18H12L32 8Z"
                    fill="url(#g)"
                  />
                  <path
                    d="M32 19 44 44h-6l-6-12-6 12h-6l12-25Z"
                    fill="rgba(255,255,255,.18)"
                  />
                  <defs>
                    <linearGradient
                      id="g"
                      x1={32}
                      y1={8}
                      x2={32}
                      y2={50}
                      gradientUnits="userSpaceOnUse"
                    >
                      <stop stopColor="#4CE5BA" />
                      <stop offset={1} stopColor="#7BA8FF" />
                    </linearGradient>
                  </defs>
                </svg>
              </div>
              <div>
                <h1 className="text-[1.3rem] font-semibold tracking-wide text-frontier-text">
                  AeroVista | Frontier
                </h1>
                <p className="mt-1 text-[0.95rem] text-frontier-muted">
                  Mobile-first private push-to-talk over your tailnet
                </p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {(showInsecureBanner
                ? ["HTTPS for mic / PWA / wake lock", "No TURN / no STUN", "Tailnet / LAN friendly", "WebSocket signaling"]
                : ["PWA installable", "No TURN / no STUN", "Tailnet / LAN friendly", "WebSocket signaling"]
              ).map((t) => (
                <span
                  key={t}
                  className="rounded-full border border-frontier-line bg-[#0a111b] px-2.5 py-1.5 text-[0.78rem] text-[#b8cae0]"
                >
                  {t}
                </span>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            {installable ? (
              <button
                type="button"
                className="rounded-2xl border border-frontier-line bg-[#0a111b] px-3 py-3 text-sm font-semibold text-frontier-text shadow-none"
                onClick={async () => {
                  const d = deferredPrompt.current;
                  if (!d) return;
                  await d.prompt();
                  deferredPrompt.current = null;
                  setInstallable(false);
                }}
              >
                Install
              </button>
            ) : null}
            <button
              type="button"
              className="rounded-2xl border border-frontier-line bg-[#0a111b] px-3 py-3 text-sm font-semibold text-frontier-text"
              onClick={() => void toggleWake()}
            >
              {wakeLabel}
            </button>
            <button
              type="button"
              className="rounded-2xl border border-frontier-line bg-[#0a111b] px-3 py-3 text-sm font-semibold text-frontier-text"
              onClick={() => setDiagOpen(true)}
            >
              Diagnostics
            </button>
          </div>
        </div>
      </section>

      <StatusBar link={link} mic={mic} tx={tx} />

      <PTTButton
        disabled={pttDisabled}
        active={isTalking}
        talking={isTalking}
        main={pttMain}
        sub={pttSub}
        onPointerDown={onPttDown}
        onPointerUp={onPttUp}
        onPointerLeave={onPttUp}
      />

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          className="rounded-2xl bg-gradient-to-b from-frontier-accent to-frontier-accent-2 px-3 py-3 text-sm font-bold text-[#041018] shadow-[0_12px_24px_rgba(76,229,186,0.18)]"
          onClick={() => void armMic()}
        >
          Arm Microphone
        </button>
        <button
          type="button"
          className="rounded-2xl bg-gradient-to-b from-[#ffc6cf] to-frontier-danger px-3 py-3 text-sm font-bold text-[#24050a] shadow-[0_12px_24px_rgba(255,92,116,0.18)]"
          onClick={disconnectSession}
        >
          Disconnect
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 text-center text-sm text-frontier-muted">
        <span className="rounded-full border border-frontier-line bg-[#0b121d] px-3 py-1.5 text-[#bfd0e3]">
          Channel <span className="font-semibold text-frontier-text">{channel.trim() || "Frontier Main"}</span>
        </span>
        <span className="rounded-full border border-frontier-line bg-[#0b121d] px-3 py-1.5 text-[#bfd0e3]">
          Handle <span className="font-semibold text-frontier-text">{handle.trim() || "Ranger"}</span>
        </span>
      </div>

      <section className="rounded-frontier border border-frontier-line bg-gradient-to-b from-[rgba(16,24,38,0.95)] to-[rgba(10,15,23,0.98)] p-4 shadow-frontier">
        <div className="mb-2 text-[0.78rem] font-medium uppercase tracking-widest text-frontier-muted">
          Quick channels
        </div>
        <ChannelList channel={channel} onSelect={setChannel} />
      </section>

      <PresenceCard peers={peers} selfId={peerId.current} />

      <section className="rounded-frontier border border-frontier-line bg-gradient-to-b from-[rgba(16,24,38,0.95)] to-[rgba(10,15,23,0.98)] p-4 shadow-frontier">
        <div className="mb-2 text-[0.78rem] font-medium uppercase tracking-widest text-frontier-muted">
          Identity & audio
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <label className="flex flex-col gap-2 text-sm text-frontier-text">
            Handle
            <input
              className="rounded-2xl border border-frontier-line bg-[#09101a] px-3 py-3 text-frontier-text outline-none"
              maxLength={28}
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-2 text-sm text-frontier-text">
            Channel
            <input
              className="rounded-2xl border border-frontier-line bg-[#09101a] px-3 py-3 text-frontier-text outline-none"
              maxLength={28}
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-2 text-sm text-frontier-text">
            Remote monitor volume
            <input
              type="range"
              min={0}
              max={100}
              value={monitorVol}
              onChange={(e) => setMonitorVol(Number(e.target.value))}
            />
          </label>
          <label className="flex flex-col gap-2 text-sm text-frontier-text">
            PTT behavior
            <select
              className="rounded-2xl border border-frontier-line bg-[#09101a] px-3 py-3 text-frontier-text"
              value={behavior}
              onChange={(e) => {
                setBehavior(e.target.value as PttBehavior);
                setIsLatched(false);
                setIsTalking(false);
                setMicTransmitting(localStreamRef.current, false);
              }}
            >
              <option value="hold">Hold to talk</option>
              <option value="toggle">Tap to latch</option>
            </select>
          </label>
        </div>
      </section>

      {SHOW_MANUAL ? (
        <section className="rounded-frontier border border-frontier-line bg-gradient-to-b from-[rgba(16,24,38,0.95)] to-[rgba(10,15,23,0.98)] p-4 shadow-frontier">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[0.78rem] font-medium uppercase tracking-widest text-frontier-muted">
                Legacy manual SDP
              </div>
              <p className="text-sm text-frontier-muted">
                Optional paste-based pairing when{" "}
                <code className="text-frontier-accent">NEXT_PUBLIC_FEATURE_MANUAL_PAIRING</code> is true.
              </p>
            </div>
            <button
              type="button"
              className="rounded-2xl border border-frontier-line bg-[#0a111b] px-3 py-2 text-sm font-semibold text-frontier-text"
              onClick={() => setPairingOpen((v) => !v)}
            >
              {pairingOpen ? "Hide" : "Show"} pairing
            </button>
          </div>
          {pairingOpen ? (
            <div className="mt-3 space-y-4 text-sm">
              <div className="flex flex-col gap-2">
                <span className="text-frontier-muted">Create session offer</span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="rounded-2xl bg-gradient-to-b from-frontier-accent to-frontier-accent-2 px-3 py-2 font-bold text-[#041018]"
                    onClick={() => void manualCreateOffer().catch((e) => log(String(e.message)))}
                  >
                    Create Offer
                  </button>
                  <button
                    type="button"
                    className="rounded-2xl border border-frontier-line bg-[#0a111b] px-3 py-2 font-semibold text-frontier-text"
                    onClick={() => void copyText(offerOut)}
                  >
                    Copy Offer
                  </button>
                  <button
                    type="button"
                    className="rounded-2xl border border-frontier-line bg-[#0a111b] px-3 py-2 font-semibold text-frontier-text"
                    onClick={() => setOfferOut("")}
                  >
                    Clear
                  </button>
                </div>
                <textarea
                  className="min-h-[110px] rounded-2xl border border-frontier-line bg-[#09101a] p-3 font-mono text-xs text-frontier-text"
                  placeholder="Base64 offer appears here"
                  value={offerOut}
                  onChange={(e) => setOfferOut(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-frontier-muted">Paste remote offer to answer</span>
                <textarea
                  className="min-h-[110px] rounded-2xl border border-frontier-line bg-[#09101a] p-3 font-mono text-xs text-frontier-text"
                  placeholder="Paste remote base64 offer"
                  value={offerIn}
                  onChange={(e) => setOfferIn(e.target.value)}
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="rounded-2xl bg-gradient-to-b from-frontier-accent to-frontier-accent-2 px-3 py-2 font-bold text-[#041018]"
                    onClick={() => void manualAnswerOffer().catch((e) => log(String(e.message)))}
                  >
                    Answer Offer
                  </button>
                  <button
                    type="button"
                    className="rounded-2xl border border-frontier-line bg-[#0a111b] px-3 py-2 font-semibold text-frontier-text"
                    onClick={() => void copyText(answerOut)}
                  >
                    Copy Answer
                  </button>
                  <button
                    type="button"
                    className="rounded-2xl border border-frontier-line bg-[#0a111b] px-3 py-2 font-semibold text-frontier-text"
                    onClick={() => setAnswerOut("")}
                  >
                    Clear
                  </button>
                </div>
                <textarea
                  className="min-h-[110px] rounded-2xl border border-frontier-line bg-[#09101a] p-3 font-mono text-xs text-frontier-text"
                  placeholder="Base64 answer appears here"
                  value={answerOut}
                  onChange={(e) => setAnswerOut(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-frontier-muted">Paste remote answer to finish pairing</span>
                <textarea
                  className="min-h-[110px] rounded-2xl border border-frontier-line bg-[#09101a] p-3 font-mono text-xs text-frontier-text"
                  value={answerIn}
                  onChange={(e) => setAnswerIn(e.target.value)}
                />
                <button
                  type="button"
                  className="rounded-2xl bg-gradient-to-b from-frontier-accent to-frontier-accent-2 px-3 py-2 font-bold text-[#041018]"
                  onClick={() => void manualAcceptAnswer().catch((e) => log(String(e.message)))}
                >
                  Accept Answer
                </button>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="rounded-frontier border border-frontier-line bg-gradient-to-b from-[rgba(16,24,38,0.95)] to-[rgba(10,15,23,0.98)] p-4 shadow-frontier">
        <div className="text-[0.78rem] font-medium uppercase tracking-widest text-frontier-muted">
          Field notes
        </div>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-[#c8d7e8]">
          {events.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      </section>

      <p className="pb-2 text-center text-[0.78rem] text-[#8497ae]">
        Frontier • WebSocket signaling + host-only WebRTC • {getSignalingUrl()}
      </p>

      <DiagnosticsDrawer
        open={diagOpen}
        onClose={() => setDiagOpen(false)}
        signalingState={signalingState}
        iceGathering={iceGathering}
        pcState={pcState}
        onProbe={() => probeTailscalePath()}
      />
    </main>
  );
}
