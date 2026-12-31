import {
  amount,
  centerAt,
  invert,
  hasCross,
  hasF2L,
  heldLike,
  isOriented,
  isSolved,
  run,
  upright,
  type Cube,
  type Letter,
} from "./cube";
import {
  nextPair,
  SLOTS,
  slotSolved,
  solveCfop,
  topCases,
  type Step,
  type TopCase,
} from "./solve";
import { nextEdge } from "./cross";
import type { EyeEvent } from "./vision/eye";

/** A list of steps being done, with or without the camera telling where it goes. */
export type Coach = {
  /** Changes with the plan, so the camera knows when to start on another one. */
  id: number;
  steps: readonly Step[];
  plan: readonly string[];
  start: Cube;
  done: number;
  /** When it started and when each step ended, in ms. */
  since: number | null;
  ends: readonly number[];
  /** Turns made in all, the ones taken back too. */
  turns: number;
  /** The pair being done, by its colours. */
  pair?: readonly [Letter, Letter];
  /** The edge of the cross being done, by its other colour. */
  edge?: Letter;
  /** Times it went back. */
  mistakes: number;
};

/** The side in front, in the drawings and in the moves: green, as on the timer. */
export const FRONT: Letter = "B";

let last = 0;

export function newCoach(start: Cube, steps: readonly Step[]): Coach {
  return {
    id: ++last,
    steps,
    plan: steps.flatMap((s) => s.moves),
    start,
    done: 0,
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

export const finished = (c: Coach) => c.done >= c.plan.length;

export const cubeOf = (c: Coach): Cube => run(c.start, c.plan.slice(0, c.done));

/** Moves the plan to `done` moves, noting when each step ended. */
export function advance(c: Coach, done: number, now: number): Coach {
  const to = Math.max(0, Math.min(c.plan.length, done));
  const ends = c.ends.slice(0, place({ ...c, done: to }).step);
  while (ends.length < place({ ...c, done: to }).step) ends.push(now);
  return {
    ...c,
    done: to,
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
      return advance(c, e.done, now);
    case "back":
      return { ...advance(c, e.done, now), mistakes: c.mistakes + 1 };
    case "open":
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

/**
 * The case of the last layer of a cube, with that side in front: first the turn of the top that puts it as drawn,
 * if any, and then its algorithm. Null if the cross and the pairs are not done or it is solved.
 */
export function topCoach(cube: Cube, front?: Letter | null): Coach | null {
  const list = topCases(cube, front);
  const best = list.reduce<TopCase | null>(
    (a, b) => (a && turns(a) <= turns(b) ? a : b),
    null,
  );
  if (!best) return null;
  const { before, start, step } = best;
  return asDrawn(run(start, invert(before)), before, step);
}
/** A case with the turn of the top that puts it as drawn, if any, as a step of its own. */
const asDrawn = (start: Cube, before: readonly string[], step: Step): Coach =>
  newCoach(start, [
    ...(before.length
      ? [
          {
            phase: step.phase,
            title: "Poner el caso como en el dibujo",
            why: [],
            moves: [...before],
            start,
          },
        ]
      : []),
    { ...step, start: run(start, before) },
  ]);
/** Quarters of the top round the algorithm, before and after it. */
const turns = ({ before, step }: TopCase) =>
  [...before, ...step.moves.slice(-1).filter((m) => m[0] === "U")].reduce(
    (n, m) => n + (amount(m) === 2 ? 2 : 1),
    0,
  );

/**
 * What comes next, with that side in front all the time: an edge of the cross, a pair or the case of the last layer.
 * The cube is never turned round: at most the top is, before a case. The pair or the edge is the one of `like` if it
 * is still to be done. Null if there is nothing left.
 */
export function nextCoach(
  cube: Cube,
  front: Letter,
  like?: Coach,
): Coach | null {
  if (hasF2L(cube)) return topCoach(cube, front);
  const held = [[], ["y"], ["y2"], ["y'"]]
    .map((y) => run(cube, y))
    .find((c) => centerAt(c, "F") === front)!;
  // Half way through a pair the cross is open too, but that is not going back to it.
  const pair = hasCross(cube) || like?.pair ? nextPair(held, like?.pair) : null;
  if (pair) {
    // One thing at a time: a piece taken out is seen before going on.
    const step = pair.steps[0]!;
    const n = step.case && step.moves[0]![0] === "U" ? 1 : 0;
    const moves = step.moves.slice(n);
    return {
      ...asDrawn(held, step.moves.slice(0, n), { ...step, moves }),
      pair: pair.colors,
    };
  }
  const edge = nextEdge(held, like?.edge);
  return edge && { ...newCoach(held, [edge.step]), edge: edge.color };
}

/** Whether its algorithm was started: until then it can still be done from another side. */
export const started = (c: Coach): boolean =>
  c.done > c.plan.length - c.steps.at(-1)!.moves.length;

/**
 * What the camera heard while a pair or the case of a last layer is done. The next one comes by itself when one
 * ends. Null if there is nothing to tell of the cube that was read.
 */
export function hearNext(
  c: Coach,
  events: readonly EyeEvent[],
  now: number,
): Coach | null {
  let next = c;
  for (const e of events) {
    if (e.type === "cube") {
      const to = spotOf(next, e.cube);
      if (to !== null) next = advance(next, to, now);
      else {
        const side = centerAt(next.start, "F");
        const other = nextCoach(e.cube, side, next);
        if (!other) return null;
        next = keep(next, other);
      }
      continue;
    }
    next = hear(next, e, now);
  }
  if (!finished(next)) return next;
  const after = nextCoach(cubeOf(next), centerAt(c.start, "F"));
  return after ? keep(next, after) : next;
}

/** After how many moves of the plan it is that cube, if it is of the plan. */
function spotOf(c: Coach, cube: Cube): number | null {
  const want = upright(cube).join();
  let now = c.start;
  for (let n = 0; ; n++) {
    if (upright(now).join() === want) return n;
    if (n === c.plan.length) return null;
    now = run(now, [c.plan[n]!]);
  }
}

const keep = (from: Coach, to: Coach): Coach => ({
  ...to,
  since: from.since,
  turns: from.turns,
  mistakes: from.mistakes,
});
