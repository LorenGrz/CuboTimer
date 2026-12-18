import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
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

/** The big number: the last result at rest, the inspection countdown, or the running time; with what sits
 * under it (the hands) in one pad that moves and grows as one while the pad is held. */
export function Clock({
  phase,
  last,
  decimals,
  showRunning,
  children,
}: {
  phase: Phase;
  last: Solve | undefined;
  decimals: 2 | 3;
  showRunning: boolean;
  children?: ReactNode;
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
  const padRef = useRef<HTMLDivElement>(null);
  // Held (hold, ready): the number and the hands, centred together, the number at 65% of the width. Timing
  // (inspection, run): the number alone, centred at 75%. Arming the inspection and stopping stay in place.
  // Read by globals.css through data-focus.
  const mode =
    phase.k === "hold" || phase.k === "ready"
      ? "hold"
      : phase.k === "inspect" || phase.k === "run"
        ? "time"
        : undefined;
  const focus = mode !== undefined;
  const hidden = phase.k === "run" && !showRunning;
  const chars = hidden ? 0 : text.length;
  // Outside system: the layout box and the viewport. Both targets are measured at once (a hold during the
  // inspection goes from one to the other), again when the number of characters changes; the pad scales
  // round the number's centre, so the hands keep their place under it. The hidden-time dot keeps the last
  // values.
  // shortcut: a resize mid-solve keeps the old values, fine until someone resizes while timing.
  useLayoutEffect(() => {
    const el = ref.current;
    const pad = padRef.current;
    if (!focus || !el || !pad || chars === 0) return;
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
    // How far the pad's centre sits under the number's (the gap and the hands).
    const below = (pad.offsetHeight - h) / 2;
    const dx = `${innerWidth / 2 - x - w / 2}px`;
    const dy = innerHeight / 2 - y - h / 2;
    const time = Math.min((0.75 * innerWidth) / w, (0.55 * innerHeight) / h);
    const hold = Math.min(
      (0.65 * innerWidth) / w,
      (0.85 * innerHeight) / pad.offsetHeight,
    );
    const set = (k: string, v: string) => pad.style.setProperty(k, v);
    set("--focus-o", `${h / 2}px`);
    set("--focus-x", dx);
    set("--focus-y", `${dy}px`);
    set("--focus-k", String(time));
    set("--hold-x", dx);
    set("--hold-y", `${dy - hold * below}px`);
    set("--hold-k", String(hold));
  }, [focus, chars]);

  return (
    <div
      ref={padRef}
      data-focus={mode}
      className="pad flex flex-col items-center gap-(--stack)"
    >
      {hidden ? (
        <p
          ref={ref}
          className={`clock grid h-[1em] place-items-center font-mono leading-none ${BIG}`}
        >
          <span className="pulse block size-[0.22em] rounded-full bg-texto" />
        </p>
      ) : (
        <p
          ref={ref}
          className={`clock font-mono leading-none font-medium tracking-tight ${warn} ${size(text.length)}`}
          aria-live={phase.k === "idle" ? "polite" : "off"}
        >
          {text}
        </p>
      )}
      {children}
    </div>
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
