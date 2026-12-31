import { describe, expect, it } from "vitest";
import {
  advance,
  cubeOf,
  finished,
  FRONT,
  hear,
  hearNext,
  newCoach,
  nextCoach,
  place,
  started,
  topCoach,
} from "./coach";
import { caseStart, LAST_LAYER } from "./cases";
import {
  centerAt,
  hasCross,
  hasF2L,
  isSolved,
  run,
  SOLVED,
  tokens,
  upright,
} from "./cube";
import { solveCross } from "./cross";
import { solveCfop } from "./solve";

const MIX = "D2 F R2 U' B L2 F' U2 R D' L U B2";
const start = run(SOLVED, MIX);

describe("coach", () => {
  it("should never ask for two turns of the top in a row, from the cross to the end", () => {
    const faces = ["U", "R", "F", "D", "L", "B"];
    for (let seed = 1; seed <= 40; seed++) {
      const mix = Array.from(
        { length: 20 },
        (_, i) =>
          faces[(seed * (i + 3) + i * i) % 6]! +
          ["", "'", "2"][(seed + i) % 3]!,
      );
      let cube = run(SOLVED, mix);
      const asked: string[] = [];
      for (let c = nextCoach(cube, FRONT); c; c = nextCoach(cube, FRONT)) {
        asked.push(...c.plan);
        cube = run(c.start, c.plan);
      }
      expect(isSolved(upright(cube))).toBe(true);
      expect(asked.join(" "), mix.join(" ")).not.toMatch(/U\S* U/);
    }
  });

  it("should move through the steps and note when each one ended", () => {
    const steps = solveCfop(start);
    let c = newCoach(start, steps);
    expect(place(c)).toEqual({ step: 0, move: 0 });
    const first = steps[0]!.moves.length;
    c = advance(c, first, 100);
    expect(place(c)).toEqual({ step: 1, move: 0 });
    expect(c.ends).toEqual([100]);
    c = advance(c, c.plan.length, 200);
    expect(finished(c)).toBe(true);
    expect(isSolved(cubeOf(c))).toBe(true);
  });

  it("should not ask again for what the cube already has", () => {
    const moves = solveCfop(start)
      .filter((s) => s.phase === "cross" || s.phase === "f2l")
      .flatMap((s) => s.moves);
    // Read again after the solver did the cross and the pairs out of sight.
    const c = hear(
      newCoach(start, solveCfop(start)),
      { type: "cube", cube: run(start, moves) },
      0,
    );
    expect(hasF2L(c.start)).toBe(true);
    expect(c.steps.every((s) => s.case)).toBe(true);
  });

  it("should know the case of each last layer", () => {
    for (const k of LAST_LAYER) {
      const [step] = solveCfop(caseStart(k));
      expect(step?.phase).toBe(k.set);
      expect(isSolved(run(caseStart(k), tokens(k.alg)))).toBe(true);
    }
  });
});

describe("nextCoach", () => {
  it("should bring the cross to the end one edge at a time when the cube is mixed", () => {
    let cube = start;
    const edges = [];
    while (!hasCross(cube)) {
      const c = nextCoach(cube, FRONT)!;
      expect(centerAt(c.start, "F")).toBe(FRONT);
      edges.push(c.edge);
      cube = run(c.start, c.plan);
    }
    expect(new Set(edges).size).toBe(edges.length);
    expect(nextCoach(cube, FRONT)!.pair).toBeDefined();
  });

  it("should do each pair as in the list without turning the cube round", () => {
    let cube = run(start, solveCross(start));
    while (!hasF2L(cube)) {
      const c = nextCoach(cube, FRONT)!;
      expect(centerAt(c.start, "F")).toBe(FRONT);
      const step = c.steps.at(-1)!;
      // Without a case it is a piece taken out of another place.
      if (step.case) expect(step.case.places).toContain(step.moves.join(" "));
      expect(c.plan.filter((m) => /[xyz]/.test(m))).toEqual([]);
      cube = run(c.start, c.plan);
    }
  });

  it("should skip a pair that was put in while the cube was being read", () => {
    let cube = start;
    while (!hasCross(cube)) {
      const c = nextCoach(cube, FRONT)!;
      cube = run(c.start, c.plan);
    }
    let first = nextCoach(cube, FRONT)!;
    // Its pieces out of other places first.
    while (!first.steps.at(-1)!.case)
      first = nextCoach(cubeOf({ ...first, done: first.plan.length }), FRONT)!;
    const after = run(first.start, first.plan);
    const next = hearNext(first, [{ type: "cube", cube: after }], 0)!;
    expect(next.pair).not.toEqual(first.pair);
  });
});

describe("topCoach", () => {
  it(
    "should keep the side in front and turn only the top to put any case as drawn",
    { timeout: 20_000 },
    () => {
      for (const k of LAST_LAYER)
        for (const u of [[], ["U"], ["U2"], ["U'"]])
          for (const front of ["F", "R", "B", "L"] as const) {
            const cube = upright(run(caseStart(k), u));
            const c = topCoach(cube, front)!;
            expect(centerAt(c.start, "F")).toBe(front);
            const step = c.steps.at(-1)!;
            const before = c.steps.length > 1 ? c.steps[0]!.moves : [];
            expect(before.every((m) => m.startsWith("U"))).toBe(true);
            expect(before.length).toBeLessThan(2);
            expect(step.moves.slice(0, tokens(step.case!.alg).length)).toEqual(
              tokens(step.case!.alg),
            );
            expect(run(c.start, before)).toEqual(step.start);
            const end = cubeOf(advance(c, c.plan.length, 0));
            if (k.set === "oll")
              expect(topCoach(end, front)?.steps.at(-1)!.phase ?? "pll").toBe(
                "pll",
              );
            else expect(isSolved(end)).toBe(true);
          }
    },
  );

  it("should go on to the next case by itself, with the same side in front", () => {
    const oll = LAST_LAYER.find((k) => k.id === "o17")!;
    const c = topCoach(run(upright(caseStart(oll)), "U"), "B")!;
    let next = c;
    c.plan.forEach((move, i) => {
      expect(started(next)).toBe(i > 1);
      next = hearNext(next, [{ type: "move", move, done: i + 1 }], i)!;
    });
    if (!isSolved(cubeOf(next))) {
      expect(next.steps.at(-1)!.phase).toBe("pll");
      expect(centerAt(next.start, "F")).toBe("B");
    }
  });

  it("should change to the case that was read, and go back to the cross if it was mixed", () => {
    const [a, b] = [LAST_LAYER[0]!, LAST_LAYER[30]!].map((k) =>
      upright(caseStart(k)),
    ) as [typeof SOLVED, typeof SOLVED];
    const c = topCoach(a, "F")!;
    expect(
      hearNext(c, [{ type: "cube", cube: b }], 0)!.steps.at(-1)!.case,
    ).toBe(LAST_LAYER[30]);
    expect(hearNext(c, [{ type: "cube", cube: start }], 0)!.edge).toBeDefined();
  });
});
