"use client";

import type { SignalingConnectionState, TailscaleProbeResult } from "@/lib/types";
import { getSignalingUrl } from "@/lib/signaling";

type Props = {
  open: boolean;
  onClose: () => void;
  signalingState: SignalingConnectionState;
  iceGathering: string;
  pcState: string;
  onProbe: () => Promise<TailscaleProbeResult>;
};

export function DiagnosticsDrawer({
  open,
  onClose,
  signalingState,
  iceGathering,
  pcState,
  onProbe,
}: Props) {
  return (
    <>
      {open ? (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px]"
          aria-label="Close diagnostics"
          onClick={onClose}
        />
      ) : null}
      <aside
        className={`fixed bottom-0 right-0 z-50 max-h-[85vh] w-full max-w-md transform rounded-t-frontier border border-frontier-line border-b-0 bg-frontier-panel shadow-frontier transition-transform duration-200 ${
          open ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-frontier-line px-4 py-3">
          <div className="text-sm font-bold uppercase tracking-wide text-frontier-muted">
            Diagnostics
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-frontier-line bg-[#0a111b] px-3 py-1.5 text-sm font-semibold text-frontier-text"
          >
            Close
          </button>
        </div>
        <div className="space-y-3 overflow-y-auto p-4 text-sm text-frontier-muted">
          <div>
            <div className="text-xs font-bold uppercase text-frontier-muted">
              Signaling URL
            </div>
            <div className="mt-1 break-all font-mono text-xs text-frontier-text">
              {getSignalingUrl()}
            </div>
          </div>
          <div>
            <div className="text-xs font-bold uppercase">Socket</div>
            <div className="mt-1 text-frontier-text">{signalingState}</div>
          </div>
          <div>
            <div className="text-xs font-bold uppercase">Peer connection</div>
            <div className="mt-1 text-frontier-text">{pcState}</div>
          </div>
          <div>
            <div className="text-xs font-bold uppercase">ICE gathering</div>
            <div className="mt-1 text-frontier-text">{iceGathering}</div>
          </div>
          <ProbeSection onProbe={onProbe} />
        </div>
      </aside>
    </>
  );
}

function ProbeSection({
  onProbe,
}: {
  onProbe: () => Promise<TailscaleProbeResult>;
}) {
  return (
    <div className="rounded-2xl border border-frontier-line bg-[#09101a] p-3">
      <div className="text-xs font-bold uppercase text-frontier-muted">
        Path probe
      </div>
      <p className="mt-1 text-xs">
        Best-effort GET to the signaling host <code className="text-frontier-accent">/health</code>.
      </p>
      <button
        type="button"
        className="mt-2 w-full rounded-2xl bg-[#0a111b] px-3 py-2 text-sm font-semibold text-frontier-text ring-1 ring-frontier-line"
        onClick={async () => {
          const r = await onProbe();
          alert(
            `${r.ok ? "OK" : "Fail"} — ${r.detail}${r.latencyMs != null ? ` (${r.latencyMs}ms)` : ""}`,
          );
        }}
      >
        Run probe
      </button>
    </div>
  );
}
