"use client";

type Props = {
  disabled: boolean;
  active: boolean;
  talking: boolean;
  main: string;
  sub: string;
  onPointerDown: (e: React.PointerEvent) => void;
  onPointerUp: (e: React.PointerEvent) => void;
  onPointerLeave: (e: React.PointerEvent) => void;
};

export function PTTButton({
  disabled,
  active,
  talking,
  main,
  sub,
  onPointerDown,
  onPointerUp,
  onPointerLeave,
}: Props) {
  return (
    <div
      className={`relative flex flex-col items-center gap-4 overflow-hidden rounded-frontier border border-frontier-line bg-gradient-to-b from-[rgba(16,24,38,0.95)] to-[rgba(10,15,23,0.98)] p-[18px] shadow-frontier ${
        talking ? "ptt-talking" : ""
      }`}
    >
      <div
        className="pointer-events-none absolute bottom-1/2 left-1/2 h-[280px] w-[280px] -translate-x-1/2 translate-y-1/2 rounded-full opacity-45 transition-all duration-150 ease-out"
        style={{
          background:
            "radial-gradient(circle, rgba(76,229,186,.18) 0%, rgba(76,229,186,.08) 38%, transparent 68%)",
        }}
        aria-hidden
      />
      <button
        type="button"
        disabled={disabled}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerLeave}
        onPointerCancel={onPointerUp}
        className={`relative flex aspect-square w-[min(68vw,310px)] select-none flex-col items-center justify-center rounded-full border border-[rgba(123,168,255,0.24)] p-[18px] text-center text-frontier-text shadow-[0_28px_70px_rgba(0,0,0,0.45)] transition-colors touch-manipulation ${
          active
            ? "bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.18),transparent_28%),linear-gradient(180deg,rgba(255,92,116,0.86),rgba(255,120,78,0.84))] shadow-[0_20px_70px_rgba(255,92,116,0.38)]"
            : "bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.12),transparent_28%),linear-gradient(180deg,rgba(76,229,186,0.22),rgba(123,168,255,0.18))]"
        } ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
        style={{
          boxShadow: active
            ? undefined
            : "0 28px 70px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.18), inset 0 -12px 30px rgba(0,0,0,.18)",
        }}
        aria-label="Push to talk"
      >
        <div>
          <div className="mb-2 text-[0.82rem] text-[#d6e7ff] opacity-85">
            Hold to transmit
          </div>
          <div className="text-[1.55rem] font-extrabold tracking-wide">{main}</div>
          <div className="mt-2 text-[0.92rem] text-[#d0ddf0]">{sub}</div>
        </div>
      </button>
    </div>
  );
}
