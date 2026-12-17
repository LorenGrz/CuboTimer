import { useEffect, useState } from "react";
import { effective, format, type Solve } from "@/lib/stats";
import type { Phase } from "@/lib/timer";

/** The big number: the last result at rest, the inspection countdown, or the running time. */
export function Clock({
  phase,
  last,
  decimals,
  showRunning,
}: {
  phase: Phase;
  last: Solve | undefined;
  decimals: 2 | 3;
  showRunning: boolean;
}) {
  const inspectFrom =
    phase.k === "inspect"
      ? phase.start
      : phase.k === "hold" || phase.k === "ready"
        ? phase.inspect
        : null;
  const from = phase.k === "run" ? phase.start : inspectFrom;
  const now = useNow(from !== null);

  let text: string;
  let warn = "";
  if (phase.k === "run") {
    text = format(Math.max(0, now - phase.start), decimals);
  } else if (inspectFrom !== null) {
    const left = Math.min(15, 15 - Math.floor((now - inspectFrom) / 1000));
    text = left > 0 ? String(left) : left > -2 ? "+2" : "DNF";
    // The 8 and 12 s warnings, without sound: orange, then red.
    if (left <= 3) warn = "text-[var(--c-R)]";
    else if (left <= 7) warn = "text-[var(--c-L)]";
  } else if (phase.k === "hold" || phase.k === "ready") {
    text = format(0, decimals);
  } else if (last) {
    text = format(effective(last), decimals);
    if (last.penalty === "+2") text += "+";
  } else {
    text = format(0, decimals);
  }

  if (phase.k === "run" && !showRunning)
    return (
      <div className="clock grid h-[1em] place-items-center font-mono text-[clamp(4rem,min(17vw,28cqi),10rem)] leading-none">
        <span className="pulse block size-[0.22em] rounded-full bg-texto" />
      </div>
    );

  return (
    <p
      // Minutes or three decimals: smaller, so the grown number still fits a phone. cqi: the middle
      // column (App's main), so the widest time also fits between the stats and the empty column.
      className={`clock font-mono leading-none font-medium tracking-tight ${warn} ${text.length > 5 ? "text-[clamp(3rem,min(11vw,18cqi),8rem)]" : "text-[clamp(4rem,min(17vw,28cqi),10rem)]"}`}
      aria-live={phase.k === "idle" ? "polite" : "off"}
    >
      {text}
    </p>
  );
}

/** performance.now() on every frame while `on`. */
function useNow(on: boolean): number {
  const [now, setNow] = useState(() => performance.now());
  // Outside system: the browser's animation frames.
  useEffect(() => {
    if (!on) return;
    let id = requestAnimationFrame(function frame(t) {
      setNow(t);
      id = requestAnimationFrame(frame);
    });
    return () => cancelAnimationFrame(id);
  }, [on]);
  return now;
}
