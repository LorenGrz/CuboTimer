import { isOriented, isSolved, hasF2L, run, type Cube } from "./cube";
import { solveCfop, type Step } from "./solve";
import type { FollowEvent } from "./vision/follow";

/** A list of steps being done, with or without the camera telling where it goes. */
export type Coach = {
  /** Changes with the plan, so the camera knows when to start on another one. */
  id: number;
  /** The solver does the cross and the pairs their own way: turns are followed, none is wrong. */
  free: boolean;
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
    free: false,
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
  !c.free && c.done >= c.plan.length && !c.wrong.length;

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

export function hear(c: Coach, e: FollowEvent, now: number): Coach {
  switch (e.type) {
    case "move":
    case "back":
      return advance(c, e.done, now);
    case "wrong":
      if (c.free)
        return {
          ...freeCoach(run(c.start, [e.move])),
          since: c.since ?? now,
          // Turning the whole cube is no move.
          turns: c.turns + (e.move.startsWith("y") ? 0 : 1),
        };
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
      return c;
  }
}

/** Follows a cube with no plan until the last layer is all that is left; then its case comes up. */
export const freeCoach = (cube: Cube): Coach =>
  stageOf(cube) === "f2l"
    ? { ...newCoach(cube, []), free: true }
    : newCoach(cube, solveCfop(cube));

/** Another way from where the cube is now, keeping the clock and the count. */
export function replan(c: Coach): Coach {
  const cube = cubeOf(c);
  return {
    ...newCoach(cube, solveCfop(cube)),
    since: c.since,
    turns: c.turns,
    mistakes: c.mistakes,
  };
}

/** What is left to do, for a solver who finds the cross and the pairs alone. */
export function stageOf(cube: Cube): "f2l" | "oll" | "pll" | "done" {
  if (isSolved(cube)) return "done";
  if (isOriented(cube)) return "pll";
  if (hasF2L(cube)) return "oll";
  return "f2l";
}
