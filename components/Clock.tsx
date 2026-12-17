import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { effective, format, type Solve } from "@/lib/stats";
import type { Phase } from "@/lib/timer";

// The number's size. cqi: the middle column (App's main), so the widest time fits between the side
// columns (with some air at xl and up); dvh and the bigger rem cap only on desktop.
const BIG =
  "text-[clamp(4rem,min(17vw,28cqi),10rem)] lg:text-[clamp(4rem,min(17vw,28cqi,30dvh),20rem)] xl:text-[clamp(4rem,min(17vw,26cqi,30dvh),20rem)]";
// Minutes or three decimals: one size on phones, and on desktop as wide as each length allows, so a
// longer time fills the narrower middle as before, with the grid gap as air.
const LONG = "text-[clamp(3rem,min(11vw,18cqi),8rem)]";
const LONG_6 = `${LONG} lg:text-[clamp(3rem,min(23cqi,30dvh),20rem)]`;
const LONG_7 = `${LONG} lg:text-[clamp(3rem,min(20cqi,30dvh),20rem)]`;
const LONG_8 = `${LONG} lg:text-[clamp(3rem,min(17cqi,30dvh),20rem)]`;

function size(chars: number) {
  if (chars <= 5) return BIG;
  if (chars === 6) return LONG_6;
  return chars === 7 ? LONG_7 : LONG_8;
}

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

  const ref = useRef<HTMLParagraphElement>(null);
  // Timing (inspection, hold, run): big and centred (data-focus, read by globals.css). Arming the
  // inspection and stopping are not.
  const focus =
    phase.k === "inspect" ||
    phase.k === "hold" ||
    phase.k === "ready" ||
    phase.k === "run";
  const hidden = phase.k === "run" && !showRunning;
  const chars = hidden ? 0 : text.length;
  // Outside system: the layout box and the viewport. While timing the number flies to the middle of the
  // screen and grows to 75% of its width (55% of its height at most), measured again when the number of
  // characters changes; globals.css reads the variables. The hidden-time dot keeps the last values.
  // shortcut: a resize mid-solve keeps the old values, fine until someone resizes while timing.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!focus || !el || chars === 0) return;
    let x = 0;
    let y = 0;
    // Layout offsets ignore transforms, so this is where the number sits at rest.
    for (
      let n: HTMLElement | null = el;
      n;
      n = n.offsetParent as HTMLElement | null
    ) {
      x += n.offsetLeft;
      y += n.offsetTop;
    }
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    el.style.setProperty("--focus-x", `${innerWidth / 2 - x - w / 2}px`);
    el.style.setProperty("--focus-y", `${innerHeight / 2 - y - h / 2}px`);
    el.style.setProperty(
      "--focus-k",
      String(Math.min((0.75 * innerWidth) / w, (0.55 * innerHeight) / h)),
    );
  }, [focus, chars]);

  if (hidden)
    return (
      <p
        ref={ref}
        data-focus={focus || undefined}
        className={`clock grid h-[1em] place-items-center font-mono leading-none ${BIG}`}
      >
        <span className="pulse block size-[0.22em] rounded-full bg-texto" />
      </p>
    );

  return (
    <p
      ref={ref}
      data-focus={focus || undefined}
      className={`clock font-mono leading-none font-medium tracking-tight ${warn} ${size(text.length)}`}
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
