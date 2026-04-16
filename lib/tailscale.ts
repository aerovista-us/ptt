import { getSignalingUrl } from "@/lib/signaling";
import type { TailscaleProbeResult } from "@/lib/types";

/** Convert ws(s)://host:port to http(s)://host:port for lightweight GET /health */
export function signalingWsToHttpHealthUrl(wsUrl: string): string | null {
  try {
    const u = new URL(wsUrl);
    const proto = u.protocol === "wss:" ? "https:" : "http:";
    return `${proto}//${u.host}/health`;
  } catch {
    return null;
  }
}

/**
 * Best-effort connectivity: hits signaling server HTTP /health when derivable.
 * Falls back to navigator.onLine hint only.
 */
export async function probeTailscalePath(
  overrideUrl?: string,
): Promise<TailscaleProbeResult> {
  const ws = overrideUrl?.trim() || getSignalingUrl();
  const health = signalingWsToHttpHealthUrl(ws);
  if (!health) {
    return {
      ok: typeof navigator !== "undefined" && navigator.onLine,
      detail: "Could not derive health URL from signaling URL",
    };
  }
  const t0 =
    typeof performance !== "undefined" ? performance.now() : Date.now();
  try {
    const res = await fetch(health, { method: "GET", cache: "no-store" });
    const t1 =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    const latencyMs = Math.round(t1 - t0);
    if (!res.ok) {
      return { ok: false, latencyMs, detail: `HTTP ${res.status}` };
    }
    return { ok: true, latencyMs, detail: "Signaling health reachable" };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "fetch failed";
    return {
      ok: false,
      detail: msg,
    };
  }
}
