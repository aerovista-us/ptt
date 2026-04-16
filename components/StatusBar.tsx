"use client";

import type { LinkDotState } from "@/lib/types";

type Cell = { label: string; value: string; dot: LinkDotState };

type Props = {
  link: Cell;
  mic: Cell;
  tx: Cell;
};

function Dot({ state }: { state: LinkDotState }) {
  const cls =
    state === "ok"
      ? "bg-frontier-ok shadow-[0_0_0_6px_rgba(59,225,141,0.12)]"
      : state === "warn"
        ? "bg-frontier-danger shadow-[0_0_0_6px_rgba(255,92,116,0.12)]"
        : state === "wait"
          ? "bg-frontier-warn shadow-[0_0_0_6px_rgba(255,201,95,0.12)]"
          : "bg-[#5f728a] shadow-[0_0_0_6px_rgba(95,114,138,0.12)]";
  return (
    <div
      className={`h-[11px] w-[11px] shrink-0 rounded-full ${cls}`}
      aria-hidden
    />
  );
}

export function StatusBar({ link, mic, tx }: Props) {
  const cells = [link, mic, tx];
  return (
    <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
      {cells.map((c) => (
        <div
          key={c.label}
          className="flex items-center gap-2.5 rounded-[18px] border border-frontier-line bg-[#09101a] px-3 py-3"
        >
          <Dot state={c.dot} />
          <div>
            <div className="mb-[7px] text-[0.78rem] font-medium uppercase tracking-widest text-frontier-muted">
              {c.label}
            </div>
            <div className="font-bold text-frontier-text">{c.value}</div>
          </div>
        </div>
      ))}
    </section>
  );
}
