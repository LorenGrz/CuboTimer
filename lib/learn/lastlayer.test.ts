import { describe, expect, it } from "vitest";
import { caseStart, LAST_LAYER } from "./cases";
import {
  centerAt,
  isOriented,
  randomMoves,
  run,
  SOLVED,
  upright,
  type Letter,
} from "./cube";
import { fromLastLayer, guessTop, sideOf } from "./lastlayer";

const turned = (s: Letter[], n: number): Letter[] =>
  n
    ? turned(
        [6, 3, 0, 7, 4, 1, 8, 5, 2].map((i) => s[i]!),
        n - 1,
      )
    : s;

describe("fromLastLayer", () => {
  it("should know the cube from the yellow side and the ones next to it", () => {
    const share = { FUR: 0, FURB: 0, FURBL: 0 };
    let n = 0;
    for (const c of LAST_LAYER)
      for (const u of ["", "U", "U2", "U'"]) {
        const cube = upright(run(caseStart(c), u));
        n++;
        for (const list of ["FUR", "FURB", "FURBL"] as const) {
          const read = fromLastLayer(
            new Map(
              [...list].map((f) => [
                f as Letter,
                turned(sideOf(cube, f as Letter), 0),
              ]),
            ),
          );
          expect(read, `${c.id} ${u} ${list}`).toEqual(cube);
          if (read) share[list]++;
        }
      }
    expect(share).toEqual({ FUR: n, FURB: n, FURBL: n });
  });

  it("should say nothing while the pairs are not done", () => {
    const cube = run(SOLVED, randomMoves(20));
    const all = [..."UFRBL"].map(
      (f) => [f as Letter, sideOf(cube, f as Letter)] as const,
    );
    expect(fromLastLayer(new Map(all))).toBeNull();
  });
});

describe("guessTop", () => {
  it("should name the case from the yellow side, and only it with a side more", () => {
    let alone = 0;
    const list = LAST_LAYER.filter((c) => c.set === "oll");
    for (const c of list) {
      const cube = upright(caseStart(c));
      const see = (sides: string) =>
        new Map(
          [...sides].map((f) => [f as Letter, sideOf(cube, f as Letter)]),
        );
      const top = guessTop(see("U"));
      expect(top.map((g) => g.c)).toContain(c);
      expect(top.length).toBeLessThan(9);
      const two = guessTop(see("UFR"));
      expect(two.map((g) => g.c)).toContain(c);
      if (two.length === 1) alone++;
    }
    expect(alone / list.length).toBeGreaterThan(0.9);
  });

  it("should say which side goes in front for the drawing", () => {
    for (const c of LAST_LAYER.filter((k) => k.set === "oll")) {
      const cube = upright(run(caseStart(c), "y"));
      const [g] = guessTop(
        new Map(
          [..."UFRBL"].map((f) => [f as Letter, sideOf(cube, f as Letter)]),
        ),
      );
      if (!g?.front) continue;
      // Held with that side in front, it is the case as drawn.
      const held = ["", "y", "y2", "y'"]
        .map((y) => run(cube, y))
        .find((h) => centerAt(h, "F") === g.front)!;
      expect(isOriented(run(held, c.alg)), c.id).toBe(true);
    }
  });
});
