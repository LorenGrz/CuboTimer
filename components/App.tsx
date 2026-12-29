import Link from "next/link";
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { apply, solved } from "@/lib/cube";
import { registerServiceWorker } from "@/lib/install";
import { buzz, play } from "@/lib/sound";
import type { Penalty, Solve } from "@/lib/stats";
import {
  load,
  save,
  SIZES,
  type Saved,
  type Settings as S,
  type Size,
} from "@/lib/storage";
import { IDLE, pressed, step, type Event, type Phase } from "@/lib/timer";
import { keepAwake } from "@/lib/wake";
import { Clock } from "./Clock";
import { Hands } from "./Hands";
import { Net } from "./Net";
import { Notation } from "./Notation";
import { Settings } from "./Settings";
import { useScrambles } from "./useScrambles";
import { SolveActions, StatsSummary, StatsTable, TimesList } from "./Times";
import { arrowKeys, IconButton, Sheet } from "./ui";

type Panel = "none" | "times" | "settings" | "notation";

// The scramble gets smaller as the cube grows, so 100 moves still fit; smaller again at lg, where
// the stats and the cube columns beside it leave the narrowest middle.
const SCRAMBLE_SIZE: Record<Size, string> = {
  2: "text-2xl lg:text-3xl xl:text-4xl 2xl:text-5xl",
  3: "text-xl lg:text-2xl xl:text-3xl 2xl:text-4xl",
  4: "text-base lg:text-lg xl:text-xl 2xl:text-2xl",
  5: "text-sm lg:text-base xl:text-lg 2xl:text-xl",
  6: "text-xs lg:text-sm xl:text-lg 2xl:text-xl",
  7: "text-xs xl:text-base 2xl:text-lg",
};

export function App() {
  const [saved, setSaved] = useState<Saved>(load);
  const { settings } = saved;
  const cube = settings.cube;
  const solves = saved.solves[cube];
  const { scramble: scr, next: nextScramble } = useScrambles(cube);
  const [phase, setPhase] = useState<Phase>(IDLE);
  const [panel, setPanel] = useState<Panel>("none");
  // The last solve's +2/DNF chips show only right after it was timed.
  const [fresh, setFresh] = useState(false);

  // Key and pointer events can arrive twice before a render: the machine reads the phase from here.
  const phaseRef = useRef<Phase>(IDLE);
  const holdTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const warnTimers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const update = (f: (s: Saved) => Saved) =>
    setSaved((prev) => {
      const next = f(prev);
      save(next);
      return next;
    });

  const setSolves = (f: (list: Solve[]) => Solve[]) =>
    update((s) => ({
      ...s,
      solves: { ...s.solves, [s.settings.cube]: f(s.solves[s.settings.cube]) },
    }));

  const changeSettings = (patch: Partial<S>) =>
    update((s) => ({ ...s, settings: { ...s.settings, ...patch } }));

  const cue = (sound: "warn" | "start" | "stop", vibration: number) => {
    if (settings.sound) play(sound);
    if (settings.vibrate) buzz(vibration);
  };

  const clearWarns = () => {
    warnTimers.current.forEach(clearTimeout);
    warnTimers.current = [];
  };

  function dispatch(type: Event["type"]) {
    const prev = phaseRef.current;
    // No solve starts until its scramble is there.
    if (prev.k === "idle" && scr === null) return;
    const t = performance.now();
    const out = step(prev, { type, t }, settings);
    if (out.phase === prev) {
      // A timer can fire a hair early against performance.now(): try again for what is left.
      if (type === "tick" && prev.k === "hold")
        holdTimer.current = setTimeout(
          () => dispatch("tick"),
          Math.max(1, settings.hold - (t - prev.since)),
        );
      return;
    }
    phaseRef.current = out.phase;
    setPhase(out.phase);
    clearTimeout(holdTimer.current);
    const next = out.phase;
    if (next.k === "hold")
      holdTimer.current = setTimeout(() => dispatch("tick"), settings.hold);
    if (next.k === "inspect" && prev.k === "armed")
      warnTimers.current = [8000, 12000].map((ms) =>
        setTimeout(() => cue("warn", 40), ms),
      );
    if (next.k === "run") {
      clearWarns();
      cue("start", 15);
    }
    if (next.k === "idle") clearWarns();
    if (out.done) {
      const { ms, penalty } = out.done;
      setSolves((list) => [
        ...list,
        { ms, penalty, at: Date.now(), scramble: scr ?? "" },
      ]);
      nextScramble(cube);
      setFresh(true);
      cue("stop", 30);
    }
  }

  const idle = phase.k === "idle";

  const chooseCube = (size: Size) => {
    if (size === cube) return;
    changeSettings({ cube: size });
    nextScramble(size);
    setFresh(false);
  };

  const setPenalty = (index: number, penalty: Penalty) =>
    setSolves((list) =>
      list.map((s, i) => (i === index ? { ...s, penalty } : s)),
    );
  const remove = (index: number) => {
    setSolves((list) => list.filter((_, i) => i !== index));
    if (index === solves.length - 1) setFresh(false);
  };

  // A tap on the screen holds the pad; buttons keep their own taps while the timer is at rest.
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || panel !== "none") return;
    const target = e.target as Element;
    if (idle && target.closest("button, a, [data-no-pad]")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dispatch("press");
  };

  const onKey = useEffectEvent((e: KeyboardEvent, down: boolean) => {
    if (document.querySelector("dialog[open]")) return;
    const k = phaseRef.current.k;
    if (down && e.key === "Escape" && k !== "run") return dispatch("cancel");
    // Any key stops a running timer; its release then counts as the stopping key's.
    const mine = e.code === "Space" || k === "run" || k === "done";
    if (!mine || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    if (down && e.repeat) return;
    dispatch(down ? "press" : "release");
  });

  // Alt-tab with the key down never brings its keyup: let go of a held pad, but keep a running solve
  // and an inspection going.
  const onBlur = useEffectEvent(() => {
    if (pressed(phaseRef.current)) dispatch("cancel");
  });

  // Outside systems: the keyboard and window focus, the offline worker, the page theme and the
  // screen wake lock.
  useEffect(() => {
    const down = (e: KeyboardEvent) => onKey(e, true);
    const up = (e: KeyboardEvent) => onKey(e, false);
    const blur = () => onBlur();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);
  useEffect(() => {
    if (process.env.NODE_ENV === "production") registerServiceWorker();
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);
  useEffect(() => keepAwake(!idle), [idle]);

  // A dialog's close event arrives after the next panel opened: only close the panel it belongs to.
  const closeIf = (p: Panel) => () =>
    setPanel((cur) => (cur === p ? "none" : cur));

  const last = solves.at(-1);
  const net = apply(solved(cube), scr ?? "");
  const list = (
    <TimesList
      key={cube}
      solves={solves}
      decimals={settings.decimals}
      onPenalty={setPenalty}
      onDelete={remove}
      onClear={() => {
        setSolves(() => []);
        setFresh(false);
      }}
    />
  );

  return (
    <div
      data-phase={phase.k}
      onPointerDown={onPointerDown}
      onPointerUp={() => dispatch("release")}
      // A cancelled touch steps back (to rest, or to the inspection), but never throws away a running solve.
      onPointerCancel={() => {
        if (phaseRef.current.k !== "run") dispatch("cancel");
      }}
      onContextMenu={(e) => e.preventDefault()}
      className="relative h-dvh touch-none overflow-hidden select-none [-webkit-touch-callout:none]"
    >
      {/* Desktop: the stats on the left and the cube on the right, in two tracks of the same --side width,
          keep the clock in the middle of the screen. */}
      <div className="mx-auto flex h-full max-w-app gap-(--gap) px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] [--gap:1.5rem] [--hands:3.5rem] [--stack:1.25rem] [--chips:2.75rem] [--side:clamp(14rem,20vw,21rem)] max-lg:[@media(max-height:700px)]:[--hands:1.75rem] lg:grid lg:grid-cols-[var(--side)_minmax(0,1fr)_var(--side)] lg:grid-rows-1 lg:px-8 lg:[--chips:clamp(2.75rem,6dvh,3.5rem)] lg:[--hands-max:7rem] lg:[--hands:clamp(3.5rem,30dvh-7rem,var(--hands-max))] lg:[--stack:clamp(1.25rem,5dvh-1rem,2rem)] xl:[--gap:2.5rem] xl:[--hands-max:8rem] 2xl:[--hands-max:10rem]">
        {/* The stats scroll on the left edge (rtl puts the scrollbar there; the children go back to ltr),
            out in the page padding and a gap away from the table; pr-1.5 keeps the focus ring of a row in view. */}
        <aside
          data-no-pad
          className="chrome hidden flex-col gap-6 overflow-y-auto py-6 pr-1.5 pl-4 select-text [direction:rtl] [scrollbar-gutter:stable] *:[direction:ltr] lg:-ml-4 lg:flex"
        >
          <StatsTable solves={solves} decimals={settings.decimals} />
          {list}
        </aside>

        <main className="@container flex min-w-0 flex-1 flex-col">
          <header className="chrome chrome-up flex h-12 shrink-0 items-center justify-between lg:grid lg:grid-cols-[1fr_auto_1fr]">
            <div className="flex">
              <IconButton
                label="Cómo leer el scramble"
                onClick={() => setPanel("notation")}
                className="-ml-2"
              >
                <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5m0-15v15m0 0A1.5 1.5 0 0 0 6.5 21H19" />
              </IconButton>
              {/* On a phone the cube sizes fill the row: the way in is at the bottom. */}
              <Link
                href="/aprender"
                className="hidden h-11 place-items-center rounded-full px-3 text-sm text-apagado transition hover:text-texto lg:grid"
              >
                Aprender
              </Link>
            </div>
            <div
              role="radiogroup"
              aria-label="Cubo"
              className="flex font-mono text-xs xl:text-sm"
            >
              {SIZES.map((size, i) => (
                <button
                  key={size}
                  type="button"
                  role="radio"
                  aria-checked={size === cube}
                  tabIndex={size === cube ? 0 : -1}
                  onClick={() => chooseCube(size)}
                  onKeyDown={(e) =>
                    arrowKeys(e, i, SIZES.length, (j) => chooseCube(SIZES[j]!))
                  }
                  className="h-10 rounded-full px-2.5 text-apagado transition-colors hover:text-texto aria-checked:bg-mesa aria-checked:text-texto sm:px-3"
                >
                  {size}x{size}
                </button>
              ))}
            </div>
            <IconButton
              label="Configuración"
              onClick={() => setPanel("settings")}
              className="-mr-2 lg:justify-self-end"
            >
              <path d="M4 7h10m4 0h2M4 17h4m4 0h8" />
              <circle cx="16" cy="7" r="2" />
              <circle cx="10" cy="17" r="2" />
            </IconButton>
          </header>

          <section className="chrome chrome-up mx-auto mt-6 max-w-3xl lg:mt-10 2xl:max-w-4xl">
            {/* Tapping the scramble draws another one. */}
            <button
              type="button"
              onClick={() => nextScramble(cube)}
              className="block w-full rounded-2xl px-2 py-1 transition-opacity hover:opacity-80 active:opacity-60"
            >
              <span className="sr-only">Otro scramble: </span>
              <span
                key={scr}
                className={`rise block text-center font-mono leading-relaxed text-balance ${SCRAMBLE_SIZE[cube]}`}
              >
                {scr}
              </span>
            </button>
          </section>

          <div className="relative grid flex-1 place-items-center">
            {/* Desktop: the cube sits in the right track (one --gap past main), level with the number:
                lifted by half of what sits under it (--hands, two --stack gaps and the --chips row). Tall (3 faces
                wide) to fill the track, at most 80% of the screen height.
                shortcut: the cap reads the screen, not the number's level; under about 600px tall a 7x7 pushes
                the number low enough for the cross to leave the bottom, where the middle column already
                overflows. Upgrade if desktop windows that short matter. */}
            <Net
              net={net}
              tall
              className="chrome absolute max-h-[80dvh] top-[calc(50%-(var(--hands)+2*var(--stack)+var(--chips))/2)] left-full ml-(--gap) hidden w-(--side) -translate-y-1/2 lg:block"
            />
            <div className="flex flex-col items-center gap-(--stack)">
              <Clock
                phase={phase}
                last={last}
                decimals={settings.decimals}
                showRunning={settings.showRunning}
              >
                <Hands />
              </Clock>
              <div className="chrome h-(--chips)">
                {fresh && last && idle && (
                  <SolveActions
                    solve={last}
                    onPenalty={(p) => setPenalty(solves.length - 1, p)}
                    onDelete={() => remove(solves.length - 1)}
                    big
                  />
                )}
              </div>
            </div>
          </div>

          <footer className="chrome chrome-down flex shrink-0 items-end justify-between gap-4 lg:hidden">
            <Net net={net} className="w-40 sm:w-48" />
            <StatsSummary
              solves={solves}
              decimals={settings.decimals}
              onOpen={() => setPanel("times")}
            />
          </footer>
          {/* Bottom right of the screen: last line on a phone, the screen corner on desktop (its bottom matches
          the container's bottom padding). */}
          <div className="chrome flex items-end justify-between lg:absolute lg:right-8 lg:bottom-[max(0.5rem,env(safe-area-inset-bottom))]">
            <Link
              href="/aprender"
              className="-ml-2 grid h-11 place-items-center px-2 text-sm text-apagado lg:hidden"
            >
              Aprender Fridrich
            </Link>
            <p className="pt-3 text-right text-[10px] tracking-wide text-apagado lg:pt-0">
              by LorenGrz
            </p>
          </div>
        </main>
      </div>

      <Sheet
        open={panel === "times"}
        onClose={closeIf("times")}
        title="Tiempos"
      >
        <div className="flex flex-col gap-6">
          <StatsTable solves={solves} decimals={settings.decimals} />
          {list}
        </div>
      </Sheet>
      <Sheet
        open={panel === "notation"}
        onClose={closeIf("notation")}
        title="Notación"
      >
        <Notation />
      </Sheet>
      <Sheet
        open={panel === "settings"}
        onClose={closeIf("settings")}
        title="Configuración"
      >
        <Settings settings={settings} onChange={changeSettings} />
      </Sheet>
    </div>
  );
}
