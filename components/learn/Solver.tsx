import { useState, type ReactNode } from "react";
import {
  finished,
  hearTop,
  place,
  started,
  topCoach,
  type Coach,
} from "@/lib/learn/coach";
import { centerAt, COLOR, COLOR_NAME, isSolved } from "@/lib/learn/cube";
import { caseName, explainMove } from "@/lib/learn/explain";
import type { EyeEvent } from "@/lib/learn/vision/eye";
import { Diagram } from "./Diagram";
import { Flat } from "./Flat";
import { Fly } from "./Fly";
import { Moves } from "./Moves";
import { useGuide, useLive } from "./useWatcher";

/** More cases than these are no help. */
const MOST = 6;
const seconds = (ms: number) => (ms / 1000).toFixed(2);

/**
 * The end of a solve, with the real cube: the solver does the cross and the pairs as they like, and when they
 * are done the case of the last layer comes up with its algorithm, first to orient and then to permute. Once up
 * it stays until another case is read: losing sight of the cube half way is no reason to take it away.
 */
export function Solver({ mirrored }: { mirrored: boolean }) {
  const { fresh } = useLive();
  return (
    <>
      <Now />
      {fresh && <Fly key={fresh.id} fresh={fresh} mirrored={mirrored} />}
    </>
  );
}

function Now() {
  const { cube, facing } = useLive();
  const [coach, setCoach] = useState<Coach | null>(null);
  const [time, setTime] = useState<number | null>(null);

  if (!coach && cube && !isSolved(cube)) {
    const next = topCoach(cube, facing);
    if (next) {
      setCoach(next);
      setTime(null);
    }
  }
  // Another side in front before starting: the case is drawn from there.
  if (
    coach &&
    facing &&
    !started(coach) &&
    facing !== centerAt(coach.start, "F")
  ) {
    const next = cube && topCoach(cube, facing);
    if (next) setCoach({ ...next, since: coach.since });
  }

  if (coach)
    return (
      <Followed
        coach={coach}
        onEvents={(events) => {
          const now = performance.now();
          const next = hearTop(coach, events, now, facing);
          const solved = events.some(
            (e) => e.type === "cube" && isSolved(e.cube),
          );
          if (solved || finished(next)) {
            if (next.since !== null) setTime(now - next.since);
            setCoach(null);
          } else if (events.some((e) => e.type === "open" || e.type === "lost"))
            setCoach(null);
          else setCoach(next);
        }}
      />
    );
  if (cube && isSolved(cube))
    return (
      <Big title="Resuelto">
        {time !== null && (
          <p className="font-mono text-xl">
            {seconds(time)} s en la última capa
          </p>
        )}
        <p className="text-apagado">
          Mezclalo, hacé la cruz y el F2L, y mostrámelo de nuevo.
        </p>
      </Big>
    );
  return <Alone />;
}

/** While they do the cross and the pairs; as soon as the top is seen, the cases it can be. */
function Alone() {
  const { options, facing, net } = useLive();
  const cases = options.flatMap((o) => {
    const c = topCoach(o, facing);
    const last = c?.steps.at(-1);
    return last?.case ? [{ c: last.case, start: last.start }] : [];
  });
  const list = cases.filter(
    ({ c }, i) => cases.findIndex((o) => o.c === c) === i,
  );
  if (!list.length || list.length > MOST)
    return (
      <Big title={list.length ? "Ya veo la amarilla" : "Hacé la cruz y el F2L"}>
        <p className="text-apagado">
          {list.length
            ? "Girá apenas el cubo para que vea la fila de arriba de los costados."
            : "Cuando termines, mostrame el cubo con la amarilla arriba. Con eso te digo qué caso es."}
        </p>
      </Big>
    );
  return (
    <section className="rise flex flex-1 flex-col justify-center gap-6">
      <Flat net={net} className="max-w-64 self-center" />
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-3xl lg:text-4xl">
          {list.length > 1 ? "Es uno de estos" : "Creo que es este"}
        </h1>
        <p className="text-lg text-apagado">
          Girá apenas el cubo para que vea otro costado y te digo cuál.
        </p>
      </header>
      <ul className="grid grid-cols-3 gap-x-6 gap-y-5">
        {list.map(({ c, start }) => (
          <li key={c.id} className="flex flex-col items-center gap-2">
            <Diagram
              c={c}
              cube={start}
              arrows={false}
              className="w-full max-w-[min(11rem,17dvh)]"
            />
            {caseName(c)}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One thing to say, with the cube as large as it fits. */
function Big({ title, children }: { title: string; children: ReactNode }) {
  const { cube, net, fresh } = useLive();
  return (
    <section className="rise flex min-h-0 flex-1 flex-col justify-center gap-10">
      <Flat
        net={net}
        landing={cube ? null : (fresh?.side ?? null)}
        className="mx-auto max-w-[min(100%,64dvh)]"
      />
      <div className="flex flex-col gap-2 text-lg">
        <h1 className="font-display text-3xl lg:text-4xl">{title}</h1>
        {children}
      </div>
    </section>
  );
}

/** The case and its algorithm, filling up as it is done. */
function Followed({
  coach,
  onEvents,
}: {
  coach: Coach;
  onEvents: (events: EyeEvent[]) => void;
}) {
  useGuide({
    id: coach.id,
    start: coach.start,
    plan: coach.plan,
    done: coach.done,
    onEvents,
  });
  const { net } = useLive();
  const { step: at, move } = place(coach);
  const step = coach.steps.at(-1)!;
  const before = coach.steps.length > 1 ? coach.steps[0]! : null;
  const turning = before !== null && at === 0;
  const next = turning ? undefined : step.moves[move];
  const front = centerAt(coach.start, "F");
  return (
    <section
      key={`${step.case?.id}${front}`}
      className="rise flex min-h-0 flex-1 flex-col justify-between gap-6"
    >
      <div className="grid grid-cols-2 items-center gap-6">
        {step.case && (
          <figure className="flex flex-col items-center gap-3">
            <Diagram
              c={step.case}
              cube={step.start}
              arrows={false}
              className="w-full max-w-[min(100%,36dvh)]"
            />
            <figcaption
              style={{ background: COLOR[front] }}
              className="rounded-full px-4 py-1 text-sm font-semibold text-black"
            >
              {COLOR_NAME[front]} hacia vos
            </figcaption>
          </figure>
        )}
        <Flat net={net} />
      </div>
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-3xl lg:text-4xl">
          {step.case ? caseName(step.case) : step.title}
        </h1>
        <p aria-live="polite" className="min-h-14 text-lg text-apagado">
          {turning ? (
            <>
              Primero girá{" "}
              <b className="font-mono text-texto">{before.moves.join(" ")}</b>{" "}
              para que quede como en el dibujo.
            </>
          ) : (
            next && (
              <>
                <b className="font-mono text-texto">{next}</b>:{" "}
                {explainMove(next)}
              </>
            )
          )}
        </p>
      </header>
      <div className={`transition-opacity ${turning ? "opacity-50" : ""}`}>
        <Moves
          moves={step.moves}
          done={turning ? 0 : move}
          live={!turning}
          big
        />
      </div>
    </section>
  );
}
