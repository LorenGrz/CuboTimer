import {
  centerAt,
  hasCross,
  hasF2L,
  heldLike,
  isOriented,
  isSolved,
  run,
  turn,
  upright,
  type Cube,
  type Letter,
} from "./cube";
import { SLOTS, slotSolved, solveCfop, topCases, type Step } from "./solve";
import type { EyeEvent } from "./vision/eye";

/** A list of steps being done, with or without the camera telling where it goes. */
export type Coach = {
  /** Changes with the plan, so the camera knows when to start on another one. */
  id: number;
  steps: readonly Step[];
  plan: readonly string[];
  start: Cube;
  done: number;
  wrong: readonly string[];
  /** When it started and when each step ended, in ms. */
  since: number | null;
  ends: readonly number[];
  /** Turns made in all, the wrong ones too. */
  turns: number;
  mistakes: number;
};

let last = 0;

export function newCoach(start: Cube, steps: readonly Step[]): Coach {
  return {
    id: ++last,
    steps,
    plan: steps.flatMap((s) => s.moves),
    start,
    done: 0,
    wrong: [],
    since: null,
    ends: [],
    turns: 0,
    mistakes: 0,
  };
}

/** The step in progress and how far into it: { step: 2, move: 3 } is the fourth move of the third step. */
export function place(c: Coach): { step: number; move: number } {
  let left = c.done;
  for (let i = 0; i < c.steps.length; i++) {
    const n = c.steps[i]!.moves.length;
    if (left < n) return { step: i, move: left };
    left -= n;
  }
  return { step: c.steps.length, move: 0 };
}

export const finished = (c: Coach) =>
  c.done >= c.plan.length && !c.wrong.length;

export const cubeOf = (c: Coach): Cube =>
  run(run(c.start, c.plan.slice(0, c.done)), c.wrong);

/** Moves the plan to `done` moves, noting when each step ended. */
export function advance(c: Coach, done: number, now: number): Coach {
  const to = Math.max(0, Math.min(c.plan.length, done));
  const ends = c.ends.slice(0, place({ ...c, done: to }).step);
  while (ends.length < place({ ...c, done: to }).step) ends.push(now);
  return {
    ...c,
    done: to,
    wrong: [],
    since: c.since ?? now,
    ends,
    turns: c.turns + Math.max(0, to - c.done),
  };
}

export function hear(c: Coach, e: EyeEvent, now: number): Coach {
  switch (e.type) {
    case "cube":
      // Turned out of sight, or another cube: what is left to do from there, with the clock running.
      return onFrom(c, heldLike(e.cube, cubeOf(c)));
    case "move":
    case "back":
      return advance(c, e.done, now);
    case "wrong":
      return {
        ...c,
        since: c.since ?? now,
        wrong: [...c.wrong, e.move],
        turns: c.turns + 1,
        mistakes: c.mistakes + 1,
      };
    case "undone":
      return { ...c, wrong: [] };
    case "end":
    case "lost":
      return c;
  }
}

const onFrom = (c: Coach, cube: Cube): Coach => ({
  ...newCoach(cube, solveCfop(cube)),
  since: c.since,
  turns: c.turns,
  mistakes: c.mistakes,
});

/** What is left from where the cube is now, whatever was done to get there; the clock and the count go on. */
export const replan = (c: Coach): Coach => onFrom(c, cubeOf(c));

/** The first thing left to do. */
export function stageOf(cube: Cube): "f2l" | "oll" | "pll" | "done" {
  if (isSolved(cube)) return "done";
  if (isOriented(cube)) return "pll";
  if (hasF2L(cube)) return "oll";
  return "f2l";
}

export type Pair = { colors: readonly [Letter, Letter]; done: boolean };
export const PHASES = ["cross", "f2l", "oll", "pll", "done"] as const;
export type PhaseName = (typeof PHASES)[number];
/** How far a cube is, phase by phase, whoever solved it and however. */
export type Phases = {
  /** The one being done now. */
  now: PhaseName;
  pairs: Pair[];
};

export function phasesOf(cube: Cube): Phases {
  const stage = stageOf(cube);
  const pairs = SLOTS.map((s) => ({
    colors: [centerAt(cube, s[0]), centerAt(cube, s[1])] as const,
    done: slotSolved(cube, s),
  }));
  return {
    now: stage === "f2l" && !hasCross(cube) ? "cross" : stage,
    pairs,
  };
}

/** The case of the last layer of a cube, or null if the cross and the pairs are not done or it is solved. */
export function topCoach(cube: Cube): Coach | null {
  const [first] = topCases(cube);
  return first ? newCoach(first.start, [first.step]) : null;
}

/** Slips in an algorithm that can still be undone; after more it is better to look at the cube again. */
const SLIPS = 3;

/**
 * What the camera heard while the case of a last layer is done, starting from the drawing. The next case comes
 * by itself when one ends. Null when the cube is no longer in its last layer.
 */
export function hearTop(
  c: Coach,
  events: readonly EyeEvent[],
  now: number,
): Coach | null {
  let next = c;
  for (const e of events) {
    if (e.type === "lost") return null;
    if (e.type === "cube") {
      const other = topCoach(e.cube);
      return other && keep(next, other);
    }
    next = hear(next, e, now);
  }
  const cube = cubeOf(next);
  if (finished(next)) {
    const after = topCoach(cube);
    return after ? keep(next, after) : next;
  }
  if (!next.wrong.length) return next;
  // The same case may be started from another side of the cube, where it looks the same.
  const is = upright(cube).join();
  for (const { start, step } of topCases(c.start)) {
    let at = start;
    for (const [i, move] of step.moves.entries()) {
      at = turn(at, move);
      if (upright(at).join() === is)
        return keep(next, advance(newCoach(start, [step]), i + 1, now));
    }
  }
  // Only the top was turned: the case is the same, seen from another side.
  const again = c.done === 0 ? topCoach(cube) : null;
  if (again) return keep(next, again);
  return next.wrong.length > SLIPS ? null : next;
}

const keep = (from: Coach, to: Coach): Coach => ({
  ...to,
  since: from.since,
  turns: from.turns,
  mistakes: from.mistakes,
});
