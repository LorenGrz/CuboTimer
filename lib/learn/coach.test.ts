import { describe, expect, it } from "vitest";
import {
  advance,
  cubeOf,
  finished,
  hear,
  newCoach,
  place,
  replan,
} from "./coach";
import { DEFAULT_REFS } from "./vision/color";
import { caseStart, LAST_LAYER } from "./cases";
import { hasF2L, isSolved, run, SOLVED, tokens } from "./cube";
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
