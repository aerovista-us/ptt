"use client";

import type { PeerInfo } from "@/lib/types";

type Props = {
  peers: PeerInfo[];
  selfId: string | null;
};

export function PresenceCard({ peers, selfId }: Props) {
  return (
    <div className="rounded-frontier border border-frontier-line bg-gradient-to-b from-[rgba(16,24,38,0.95)] to-[rgba(10,15,23,0.98)] p-4 shadow-frontier">
      <div className="mb-2 text-[0.78rem] font-medium uppercase tracking-widest text-frontier-muted">
        Room presence
      </div>
      {peers.length === 0 ? (
        <p className="text-sm text-frontier-muted">No peers in this channel yet.</p>
      ) : (
        <ul className="space-y-2">
          {peers.map((p) => (
            <li
              key={p.peerId}
              className="flex items-center justify-between rounded-2xl border border-frontier-line/80 bg-[#09101a] px-3 py-2 text-sm"
            >
              <span className="font-semibold text-frontier-text">
                {p.displayName || "Peer"}
              </span>
              <span className="text-xs text-frontier-muted">
                {p.peerId === selfId ? "You" : "Remote"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
