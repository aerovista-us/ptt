/** Exponential backoff with jitter for reconnect loops */

export function computeBackoffMs(
  attempt: number,
  baseMs = 800,
  maxMs = 30_000,
): number {
  const exp = Math.min(maxMs, baseMs * 2 ** Math.max(0, attempt));
  const jitter = 0.85 + Math.random() * 0.3;
  return Math.round(Math.min(maxMs, exp * jitter));
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
