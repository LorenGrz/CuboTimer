import { useState, type ReactNode } from "react";
import {
  advance,
  finished,
  hear,
  newCoach,
  place,
  replan,
  type Coach,
} from "@/lib/learn/coach";
import type { Cube } from "@/lib/learn/cube";
import { caseName, explainMove } from "@/lib/learn/explain";
import type { Phase, Step } from "@/lib/learn/solve";
import type { EyeEvent } from "@/lib/learn/vision/eye";
import { undo } from "@/lib/learn/vision/follow";
import { Button } from "@/components/ui";
import { Diagram } from "./Diagram";
import { Moves } from "./Moves";
import { useGuide } from "./useWatcher";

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
 * Does a list of steps with the solver, as the camera sees them: the case that came up with its drawing, its
 * algorithm filling up move by move, and why it is that one.
 */
export function Run({
  start,
  steps,
  canReplan = false,
  hide = false,
  onLost,
  onEnd,
  children,
}: {
  start: Cube;
  steps: readonly Step[];
  /** Whether another way can be worked out after a wrong turn (a solve), or it must be undone (an exercise). */
  canReplan?: boolean;
  /** Exercise from memory: the algorithm of a case stays covered until asked for. */
  hide?: boolean;
  /** An exercise whose cube turned out to be another. */
  onLost?: () => void;
  onEnd?: (r: Result, peeked: boolean) => void;
  /** What to show when it is over. */
  children?: ReactNode;
}) {
  const begin = (): Coach => newCoach(start, steps);
  const [coach, setCoach] = useState<Coach>(begin);
  const [peeked, setPeeked] = useState(false);
  // Another list of steps: start over without closing the camera.
  const [shown, setShown] = useState(steps);
  if (shown !== steps) {
    setShown(steps);
    setCoach(begin());
    setPeeked(false);
  }

  const settle = (next: Coach) => {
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

  // By hand, tapping a move: for when there is no camera.
  const go = (done: number) =>
    settle(
      advance(
        coach,
        Math.max(0, Math.min(coach.plan.length, done)),
        performance.now(),
      ),
    );

  const onEvents = (events: EyeEvent[]) => {
    if (!canReplan && events.some((e) => e.type === "cube")) {
      onLost?.();
      return;
    }
    let next = coach;
    // It was over: whatever comes now is another solve.
    if (canReplan && finished(coach) && events.length)
      next = { ...next, since: null, turns: 0, mistakes: 0 };
    for (const e of events) next = hear(next, e, performance.now());
    // Their own way is as good: the steps go on from wherever the cube is. In the algorithm of a case a
    // slip is undone, since the cross and the pairs are on their way back.
    const learning = coach.steps[place(coach).step]?.case;
    if (canReplan && next.wrong.length > (learning && !finished(coach) ? 3 : 0))
      next = replan(next);
    settle(next);
  };

  const { step: at, move } = place(coach);
  const step = coach.steps[at];
  const over = finished(coach);
  const fix = undo(coach.wrong);
  const nextMove = over ? undefined : (fix[0] ?? step?.moves[move]);
  const covered = hide && !peeked && step?.phase !== "setup" && !over;
  useGuide({
    id: coach.id,
    start: coach.start,
    plan: coach.plan,
    done: coach.done,
    next: covered ? undefined : nextMove,
    strict: !canReplan,
    onEvents,
  });

  return (
    <div className="flex flex-col gap-5">
      {over ? (
        children
      ) : (
        <section key={`${coach.id}-${at}`} className="rise flex flex-col gap-5">
          <header className="flex items-center gap-5">
            {step?.case && <Diagram c={step.case} className="w-28 sm:w-36" />}
            <div>
              <p className="text-sm text-apagado">
                {step && PHASE_NAME[step.phase]}
                {step?.phase === "f2l" &&
                  `, pareja ${pairsLeft(coach, at)} de 4`}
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
                    setCoach(replan(coach));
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
        </section>
      )}
    </div>
  );
}

/** Which of the four pairs a step is: the ones already in count. */
const pairsLeft = (coach: Coach, at: number): number =>
  5 - coach.steps.slice(at).filter((s) => s.phase === "f2l").length;
