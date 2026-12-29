import { useState, type ReactNode } from "react";
import type { Case } from "@/lib/learn/cases";
import {
  finished,
  hearTop,
  place,
  stageOf,
  topCoach,
  type Coach,
} from "@/lib/learn/coach";
import {
  centerAt,
  COLOR,
  COLOR_NAME,
  isSolved,
  tokens,
  type Letter,
} from "@/lib/learn/cube";
import { caseName, explainMove } from "@/lib/learn/explain";
import { guessTop } from "@/lib/learn/lastlayer";
import type { EyeEvent } from "@/lib/learn/vision/eye";
import { undo } from "@/lib/learn/vision/follow";
import { Diagram } from "./Diagram";
import { Moves } from "./Moves";
import { useGuide, useLive } from "./useWatcher";

const seconds = (ms: number) => (ms / 1000).toFixed(2);
const AROUND = ["F", "R", "B", "L"] as const;

/**
 * The end of a solve, with the real cube: the solver does the cross and the pairs as they like, and when they
 * are done the case of the last layer comes up with its algorithm, first to orient and then to permute. Once up
 * it stays: losing sight of the cube half way is no reason to take the algorithm away.
 */
export function Solver() {
  const { cube, lately } = useLive();
  const [coach, setCoach] = useState<Coach | null>(null);
  /** The cube the coach was made for or left at, to know when the camera brings another. */
  const [known, setKnown] = useState(cube);
  const [blind, setBlind] = useState(false);
  const [time, setTime] = useState<number | null>(null);

  if (cube && (blind || !coach) && cube !== known) {
    // Seen again, or for the first time.
    const next = topCoach(cube);
    setKnown(cube);
    if (next || isSolved(cube) || !coach) {
      setCoach(next);
      setBlind(false);
    }
    if (next && !coach) setTime(null);
  }
  // Three sides without their pairs is a cube mixed again, not an algorithm half done.
  const mixed = lately.filter((l) => !l.pairs).length > 2;
  if (coach && blind && mixed) {
    setCoach(null);
    setBlind(false);
  }

  if (coach && blind) return <Top coach={coach} />;
  if (coach)
    return (
      <Followed
        coach={coach}
        onEvents={(events) => {
          const now = performance.now();
          const next = hearTop(coach, events, now);
          if (!next) {
            setBlind(true);
            return;
          }
          const over = finished(next);
          if (over && next.since !== null) setTime(now - next.since);
          setCoach(over ? null : next);
        }}
      />
    );
  if (cube && isSolved(cube))
    return (
      <section className="rise flex flex-col gap-3">
        <h1 className="font-display text-3xl">Resuelto</h1>
        {time !== null && (
          <p className="font-mono text-xl">
            {seconds(time)} s en la última capa
          </p>
        )}
        <p className="text-apagado">
          Mezclalo, hacé la cruz y el F2L, y mostrámelo de nuevo.
        </p>
      </section>
    );
  return <Alone />;
}

/** While they do the cross and the pairs; as soon as the yellow side is seen, the cases it can be. */
function Alone() {
  const { cube, lately } = useLive();
  const seen = new Map(lately.map((l) => [l.side, l.letters]));
  const undone =
    lately.some((l) => !l.pairs) || (cube !== null && stageOf(cube) === "f2l");
  const guesses = undone ? [] : guessTop(seen);
  const [first] = guesses;
  if (first && guesses.length === 1)
    return (
      <Shown c={first.c} front={first.front}>
        <Moves moves={tokens(first.c.alg)} />
        <p className="text-apagado">
          Mostrame otro costado y te sigo giro por giro.
        </p>
      </Shown>
    );
  if (guesses.length)
    return (
      <section className="rise flex flex-col gap-5">
        <h1 className="font-display text-3xl">Es uno de estos</h1>
        <p className="text-apagado">Mostrame un costado y te digo cuál.</p>
        <ul className="flex flex-wrap gap-3">
          {guesses.map(({ c }) => (
            <li
              key={c.id}
              className="flex flex-col items-center gap-1 rounded-2xl bg-mesa p-3 text-sm"
            >
              <Diagram c={c} className="w-20" />
              {caseName(c)}
            </li>
          ))}
        </ul>
      </section>
    );

  const around = AROUND.filter((f) => seen.has(f));
  const list: { name: string; color: string; on: boolean }[] = [
    { name: "La amarilla", color: COLOR.U, on: seen.has("U") },
    ...[0, 1].map((k) => ({
      name: around[k] ? `La ${COLOR_NAME[around[k]]}` : "Un costado",
      color: around[k] ? COLOR[around[k]] : "var(--veta)",
      on: k < around.length,
    })),
  ];
  return (
    <section className="flex flex-col gap-5">
      <h1 className="font-display text-3xl">Hacé la cruz y el F2L</h1>
      <p className="text-apagado">
        Cuando termines, mostrame la cara amarilla y dos costados. Con eso te
        digo qué caso es.
      </p>
      <ul className="flex flex-wrap gap-3">
        {list.map(({ name, color, on }, i) => (
          <li
            key={i}
            className={`flex items-center gap-3 rounded-2xl bg-mesa py-2 pr-4 pl-2 transition duration-300 ${on ? "" : "opacity-45"}`}
          >
            <span
              style={{ background: color }}
              className="grid size-9 place-items-center rounded-xl font-bold text-black"
            >
              {on && "✓"}
            </span>
            {name}
          </li>
        ))}
      </ul>
      {undone && (
        <p aria-live="polite">Por lo que veo, todavía falta parte del F2L.</p>
      )}
    </section>
  );
}

function Followed({
  coach,
  onEvents,
}: {
  coach: Coach;
  onEvents: (events: EyeEvent[]) => void;
}) {
  const { move } = place(coach);
  const [back] = undo(coach.wrong);
  useGuide({
    id: coach.id,
    start: coach.start,
    plan: coach.plan,
    done: coach.done,
    next: back ?? coach.plan[move],
    strict: true,
    onEvents,
  });
  return <Top coach={coach} />;
}

/** The case and its algorithm, filling up as it is done. */
function Top({ coach }: { coach: Coach }) {
  const { move } = place(coach);
  const step = coach.steps[0]!;
  const fix = undo(coach.wrong);
  const next = step.moves[move];
  const moves = (
    <>
      <Moves moves={step.moves} done={move} live />
      <p aria-live="polite" className="min-h-7 text-lg">
        {fix.length ? (
          <>
            Ese giro no iba. Volvé con{" "}
            <b className="font-mono">{fix.join(" ")}</b> y seguí.
          </>
        ) : (
          next && (
            <>
              <b className="font-mono">{next}</b>: {explainMove(next)}
            </>
          )
        )}
      </p>
    </>
  );
  if (!step.case)
    return (
      <section className="rise flex flex-col gap-5">
        <h1 className="font-display text-3xl">{step.title}</h1>
        {moves}
      </section>
    );
  return (
    <Shown key={coach.id} c={step.case} front={centerAt(coach.start, "F")}>
      {moves}
      <p className="leading-relaxed text-apagado">{step.why.join(" ")}</p>
    </Shown>
  );
}

/** A case, its drawing and how to hold the cube so that it looks like it. */
function Shown({
  c,
  front,
  children,
}: {
  c: Case;
  front: Letter | null;
  children: ReactNode;
}) {
  return (
    <section className="rise flex flex-col gap-5">
      <header className="flex items-center gap-6">
        <div className="flex shrink-0 flex-col items-center gap-2">
          <Diagram c={c} className="w-36 sm:w-44" />
          {front && (
            <span
              style={{ background: COLOR[front] }}
              className="rounded-full px-3 py-0.5 text-sm font-semibold text-black"
            >
              adelante
            </span>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-sm text-apagado">
            {c.set === "oll" ? "Orientar" : "Permutar"}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl">{caseName(c)}</h1>
          <p>
            {front ? (
              <>
                Amarillo arriba y el <b>{COLOR_NAME[front]}</b> de frente a vos:
                así queda como en el dibujo.
              </>
            ) : (
              "Amarillo arriba, y giralo hasta que quede como en el dibujo."
            )}
          </p>
        </div>
      </header>
      {children}
    </section>
  );
}
