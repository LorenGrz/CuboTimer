import { describe, expect, it } from "vitest";
import {
  advance,
  cubeOf,
  finished,
  hear,
  hearTop,
  newCoach,
  place,
  replan,
  topCoach,
  type Coach,
} from "./coach";
import { DEFAULT_REFS } from "./vision/color";
import { caseStart, LAST_LAYER } from "./cases";
import {
  hasF2L,
  isSolved,
  run,
  SOLVED,
  tokens,
  turn,
  upright,
  type Cube,
} from "./cube";
import { solveCfop } from "./solve";

const MIX = "D2 F R2 U' B L2 F' U2 R D' L U B2";
const start = run(SOLVED, MIX);

describe("coach", () => {
  it("should move through the steps and note when each one ended", () => {
    const steps = solveCfop(start);
    let c = newCoach(start, steps);
    const first = steps[0]!.moves.length;
    c = advance(c, first, 100);
    expect(place(c)).toEqual({ step: 1, move: 0 });
    expect(c.ends).toEqual([100]);
    c = advance(c, c.plan.length, 200);
    expect(finished(c)).toBe(true);
    expect(isSolved(cubeOf(c))).toBe(true);
  });

  it("should offer another way from where a wrong turn left the cube", () => {
    let c = newCoach(start, solveCfop(start));
    c = hear(c, { type: "wrong", move: "B" }, 0);
    expect(finished(c)).toBe(false);
    const again = replan(c);
    expect(again.start).toEqual(run(start, "B"));
    expect(isSolved(run(again.start, again.plan))).toBe(true);
    expect(again.mistakes).toBe(1);
  });

  it("should not ask again for what the cube already has", () => {
    const moves = solveCfop(start)
      .filter((s) => s.phase === "cross" || s.phase === "f2l")
      .flatMap((s) => s.moves);
    // Read again after the solver did the cross and the pairs out of sight.
    const c = hear(
      newCoach(start, solveCfop(start)),
      { type: "cube", cube: run(start, moves), refs: DEFAULT_REFS },
      0,
    );
    expect(hasF2L(c.start)).toBe(true);
    expect(c.steps.every((s) => s.case)).toBe(true);
    expect(c.mistakes).toBe(0);
  });

  it("should know the case of each last layer", () => {
    for (const k of LAST_LAYER) {
      const [step] = solveCfop(caseStart(k));
      expect(step?.phase).toBe(k.set);
      expect(isSolved(run(caseStart(k), tokens(k.alg)))).toBe(true);
    }
  });
});

describe("topCoach", () => {
  const follow = (c: Coach, moves: readonly string[], hold: Cube) => {
    // As the camera tells it: the moves of the plan as such, any other by its name in the way it is held.
    let next: Coach | null = c;
    let cube = hold;
    for (const m of moves) {
      cube = turn(cube, m);
      if (!next) return null;
      const now: Coach = next;
      const want = now.wrong.length ? undefined : now.plan[now.done];
      const right =
        want !== undefined &&
        upright(turn(cubeOf(now), want)).join() === upright(cube).join();
      const move = "URFDLBMS"
        .split("")
        .flatMap((f) => [f, `${f}'`, `${f}2`])
        .find(
          (x) => upright(turn(cubeOf(now), x)).join() === upright(cube).join(),
        );
      next = hearTop(
        now,
        [
          right
            ? { type: "move", move: want, done: now.done + 1 }
            : { type: "wrong", move: move! },
        ],
        0,
      );
    }
    return next;
  };

  it("should go from the drawing of each case to the end, with no turn before the algorithm", () => {
    for (const k of LAST_LAYER)
      for (const u of [[], ["U"], ["y"]]) {
        const cube = upright(run(caseStart(k), u));
        const c = topCoach(cube)!;
        const [step] = c.steps;
        expect(step!.phase).toBe(k.set);
        expect(step!.moves.slice(0, tokens(step!.case!.alg).length)).toEqual(
          tokens(step!.case!.alg),
        );
        const end = follow(c, c.plan, c.start);
        // What comes next is the other case, or nothing if it is solved.
        if (k.set === "oll" && !isSolved(cubeOf(end!)))
          expect(end!.steps[0]!.phase).toBe("pll");
        else expect(isSolved(cubeOf(end!))).toBe(true);
      }
  });

  it("should take the same case started from another side where it looks the same", () => {
    // The H of edges looks the same from the four sides.
    const h = LAST_LAYER.find((k) => k.name === "H" && k.set === "pll")!;
    const c = topCoach(upright(caseStart(h)))!;
    const from = run(c.start, "y");
    const end = follow(c, tokens(h.alg).slice(0, 4), from);
    expect(end?.wrong).toEqual([]);
    expect(end?.done).toBe(4);
  });

  it("should let go when the cube is another", () => {
    const c = topCoach(upright(caseStart(LAST_LAYER[0]!)))!;
    expect(hearTop(c, [{ type: "lost" }], 0)).toBeNull();
  });
});
