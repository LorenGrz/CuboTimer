import { useState, type ReactNode } from "react";
import {
  advance,
  cubeOf,
  finished,
  freeCoach,
  hear,
  newCoach,
  place,
  replan as guided,
  type Coach,
} from "@/lib/learn/coach";
import { hasCross, type Cube } from "@/lib/learn/cube";
import { caseName, explainMove } from "@/lib/learn/explain";
import { pairsDone, type Phase, type Step } from "@/lib/learn/solve";
import type { Refs } from "@/lib/learn/vision/color";
import { undo, type FollowEvent } from "@/lib/learn/vision/follow";
import type { View } from "@/lib/learn/vision/pose";
import { Button } from "@/components/ui";
import { Cube3D } from "./Cube3D";
import { Diagram } from "./Diagram";
import { Live } from "./Live";
import { Moves } from "./Moves";

export const PHASE_NAME: Record<Phase, string> = {
  setup: "Preparar",
  cross: "Cruz",
  f2l: "F2L",
  oll: "Orientar",
  pll: "Permutar",
};

export type Result = { ms: number; turns: number; mistakes: number };

/** Seconds with two decimals. */
export const seconds = (ms: number) => (ms / 1000).toFixed(2);

/**
 * Does a list of steps with the solver: the camera (or the 3D cube) on the left, and on the right the
 * case that came up with its drawing, its algorithm filling up move by move, and why it is that one.
 */
export function Run({
  start,
  steps,
  view,
  camera,
  onCamera,
  refs,
  canReplan = false,
  free = false,
  hide = false,
  onEnd,
  children,
}: {
  start: Cube;
  steps: readonly Step[];
  view: View;
  camera: boolean;
  onCamera: (on: boolean) => void;
  refs?: Refs | undefined;
  /** Whether another way can be worked out after a wrong turn (a solve), or it must be undone (an exercise). */
  canReplan?: boolean;
  /** The solver does the cross and F2L alone; the cases of the last layer come up by themselves. */
  free?: boolean;
  /** Exercise from memory: the algorithm of a case stays covered until asked for. */
  hide?: boolean;
  onEnd?: (r: Result, peeked: boolean) => void;
  /** What to show when it is over. */
  children?: ReactNode;
}) {
  const begin = (): Coach => {
    const mix = steps[0]?.phase === "setup" ? steps[0] : null;
    if (!free) return newCoach(start, steps);
    // The mix is guided; the rest is up to the solver until the last layer.
    return mix ? newCoach(start, [mix]) : freeCoach(start);
  };
  const [coach, setCoach] = useState<Coach>(begin);
  const [peeked, setPeeked] = useState(false);
  const [error, setError] = useState("");
  const [last, setLast] = useState<string>();
  // Another list of steps: start over without closing the camera.
  const [shown, setShown] = useState(steps);
  if (shown !== steps) {
    setShown(steps);
    setCoach(begin());
    setPeeked(false);
    setLast(undefined);
  }

  const settle = (to: Coach, move?: string) => {
    const mixed = free && finished(to) && to.steps[0]?.phase === "setup";
    const next = mixed ? freeCoach(cubeOf(to)) : to;
    setLast(move);
    setCoach(next);
    if (finished(next) && !finished(coach) && next.since !== null)
      onEnd?.(
        {
          // The clock of an exercise starts when its setup is done.
          ms:
            performance.now() -
            (steps[0]?.phase === "setup"
              ? (next.ends[0] ?? next.since)
              : next.since),
          turns: next.turns,
          mistakes: next.mistakes,
        },
        peeked,
      );
  };

  const go = (done: number) => {
    const to = Math.max(0, Math.min(coach.plan.length, done));
    settle(
      advance(coach, to, performance.now()),
      to === coach.done + 1 ? coach.plan[coach.done] : undefined,
    );
  };

  const onEvents = (events: FollowEvent[]) => {
    let next = coach;
    for (const e of events) next = hear(next, e, performance.now());
    const e = events.length === 1 ? events[0] : undefined;
    settle(
      next,
      e && (e.type === "move" || e.type === "wrong") ? e.move : undefined,
    );
  };

  const { step: at, move } = place(coach);
  const step = coach.steps[at];
  const over = finished(coach);
  const fix = undo(coach.wrong);
  const nextMove = over ? undefined : (fix[0] ?? step?.moves[move]);
  const covered = hide && !peeked && step?.phase !== "setup" && !over;
  const cube = cubeOf(coach);

  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start lg:gap-10">
      <div className="flex flex-col gap-3">
        {camera && !error ? (
          <Live
            track={{
              id: coach.id,
              start: coach.start,
              plan: coach.plan,
              done: coach.done,
            }}
            next={covered ? undefined : nextMove}
            view={view}
            refs={refs}
            onEvents={onEvents}
            onError={setError}
          />
        ) : (
          <div className="mx-auto w-full max-w-md">
            <Cube3D
              cube={cube}
              last={last}
              next={covered ? undefined : nextMove}
              label="El cubo ahora"
            />
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-hold">
            {error}
          </p>
        )}
        <Button
          variant="quiet"
          onClick={() => {
            setError("");
            onCamera(error ? true : !camera);
          }}
        >
          {camera && !error ? "Seguir sin cámara" : "Usar la cámara"}
        </Button>
      </div>

      <div className="flex flex-col gap-5">
        {!coach.free && <Timeline coach={coach} at={at} />}
        {over ? (
          children
        ) : coach.free ? (
          <Alone coach={coach} onHelp={() => setCoach(guided(coach))} />
        ) : (
          <section
            key={`${coach.id}-${at}`}
            className="rise flex flex-col gap-5"
          >
            <header className="flex items-center gap-5">
              {step?.case && <Diagram c={step.case} className="w-28 sm:w-36" />}
              <div>
                <p className="text-sm text-apagado">
                  {step && PHASE_NAME[step.phase]}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl">
                  {step?.case ? caseName(step.case) : step?.title}
                </h2>
              </div>
            </header>

            {coach.wrong.length > 0 ? (
              <div
                role="alert"
                className="flex flex-col gap-3 rounded-2xl border border-hold p-4"
              >
                <p>
                  Hiciste <b className="font-mono">{coach.wrong.join(" ")}</b>{" "}
                  {step?.moves[move] && !covered && (
                    <>
                      y tocaba <b className="font-mono">{step.moves[move]}</b>
                    </>
                  )}
                  . Para volver:
                </p>
                <Moves moves={fix} live />
                {canReplan && (
                  <Button
                    variant="quiet"
                    onClick={() => {
                      setLast(undefined);
                      setCoach(guided(coach));
                    }}
                  >
                    Seguir desde acá
                  </Button>
                )}
              </div>
            ) : covered ? (
              <Button variant="quiet" onClick={() => setPeeked(true)}>
                No me acuerdo, mostralo
              </Button>
            ) : (
              step && (
                <>
                  <Moves
                    moves={step.moves}
                    done={move}
                    live
                    onJump={(n) => go(coach.done - move + n)}
                  />
                  {nextMove && (
                    <p aria-live="polite" className="text-lg">
                      <b className="font-mono">{nextMove}</b>:{" "}
                      {explainMove(nextMove)}
                    </p>
                  )}
                </>
              )
            )}

            {!covered && step && step.why.length > 0 && (
              <ul className="flex flex-col gap-2 leading-relaxed text-apagado">
                {step.why.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}

            <div className="flex gap-3">
              <Button
                variant="quiet"
                disabled={coach.done === 0}
                onClick={() => go(coach.done - 1)}
                className="disabled:opacity-40"
              >
                Atrás
              </Button>
              <Button className="flex-1" onClick={() => go(coach.done + 1)}>
                Ya lo hice
              </Button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

/** While the solver does the cross and the pairs: how it is going, and a way to ask for help. */
function Alone({ coach, onHelp }: { coach: Coach; onHelp: () => void }) {
  const cube = cubeOf(coach);
  const cross = hasCross(cube);
  const pairs = cross ? pairsDone(cube) : 0;
  return (
    <section className="flex flex-col gap-5">
      <h2 className="font-display text-3xl">
        {cross ? "Ahora las parejas" : "Hacé la cruz blanca abajo"}
      </h2>
      <div
        role="img"
        aria-label={`${cross ? "Cruz lista" : "Falta la cruz"}, ${pairs} parejas de 4`}
        className="flex gap-2"
      >
        {[cross, pairs > 0, pairs > 1, pairs > 2, pairs > 3].map((on, i) => (
          <span
            key={i}
            className={`h-3 flex-1 rounded-full transition-colors ${on ? "bg-go" : "bg-veta"}`}
          />
        ))}
      </div>
      <p className="text-apagado">
        Te sigo mientras resolvés. Cuando termines el F2L, acá aparece el caso
        con su algoritmo.
      </p>
      <Button variant="quiet" onClick={onHelp}>
        Mostrame cómo seguir
      </Button>
    </section>
  );
}

/** One bar per step, filling up; the times of the phases already done under them. */
function Timeline({ coach, at }: { coach: Coach; at: number }) {
  const { move } = place(coach);
  const all = coach.plan.length;
  return (
    <div>
      <div
        role="progressbar"
        aria-label="Progreso"
        aria-valuemin={0}
        aria-valuemax={all}
        aria-valuenow={coach.done}
        className="flex gap-1"
      >
        {coach.steps.map((s, i) => (
          <span
            key={i}
            title={s.case ? caseName(s.case) : s.title}
            style={{ flexGrow: s.moves.length }}
            className="h-2 overflow-hidden rounded-full bg-veta"
          >
            <span
              className="block h-full rounded-full bg-go transition-[width] duration-200"
              style={{
                width: `${i < at ? 100 : i === at ? (100 * move) / s.moves.length : 0}%`,
              }}
            />
          </span>
        ))}
      </div>
      <p className="mt-2 text-sm text-apagado">
        {coach.done} de {all} movimientos
      </p>
    </div>
  );
}
