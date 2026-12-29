import {
  centerAt,
  hasCross,
  hasF2L,
  heldLike,
  isOriented,
  isSolved,
  run,
  type Cube,
  type Letter,
} from "./cube";
import { SLOTS, slotSolved, solveCfop, type Step } from "./solve";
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
