"use client";

const PRESETS = ["Frontier Main", "Ops", "Yard", "Dispatch"];

type Props = {
  channel: string;
  onSelect: (c: string) => void;
};

export function ChannelList({ channel, onSelect }: Props) {
  return (
    <div className="flex flex-wrap gap-2">
      {PRESETS.map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => onSelect(p)}
          className={`rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${
            p === channel
              ? "border-frontier-accent-2/40 bg-frontier-accent/15 text-frontier-text"
              : "border-frontier-line bg-[#0b121d] text-[#bfd0e3] hover:border-frontier-accent-2/30"
          }`}
        >
          {p}
        </button>
      ))}
    </div>
  );
}
