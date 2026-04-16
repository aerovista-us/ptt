/**
 * Browsers treat plain `http://` to a hostname/IP (not localhost) as a non-secure context.
 * Several APIs are restricted or missing there (Chromium: mic, clipboard, wake lock, SW, randomUUID).
 */

export function isBrowserSecureContext(): boolean {
  if (typeof window === "undefined") return true;
  return window.isSecureContext === true;
}

/** If set, `getUserMedia` is expected to fail — show before calling the API. */
export function getUserMediaBlockedReason(): string | null {
  if (typeof window === "undefined") return null;
  if (window.isSecureContext) return null;
  return (
    "Microphone requires a secure context. Use HTTPS for this host on your tailnet, or " +
    "http://localhost for development. Plain http:// to an IP blocks the mic in Chromium-based browsers."
  );
}

export function serviceWorkerSupportedInContext(): boolean {
  if (typeof window === "undefined") return false;
  if (!("serviceWorker" in navigator)) return false;
  return window.isSecureContext;
}

export function wakeLockSupportedInContext(): boolean {
  if (typeof window === "undefined") return false;
  if (!("wakeLock" in navigator)) return false;
  return window.isSecureContext;
}
