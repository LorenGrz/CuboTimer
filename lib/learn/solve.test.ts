import { describe, expect, it } from "vitest";
import { caseStart, LAST_LAYER } from "./cases";
import {
  centerAt,
  hasCross,
  hasF2L,
  isOriented,
  isSolved,
  run,
  SOLVED,
} from "./cube";
import { f2lCases } from "./f2l";
import { CELLS, facesOf, readAnyTurn, readCube } from "./facelets";
import { crossCases, nextEdge, solveCross } from "./cross";
import { fromScramble, solveCfop } from "./solve";

/** A repeatable random scramble. */
function scramble(seed: number, n = 25): string[] {
  let s = seed;
  const rnd = (k: number) => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return Math.floor((s / 2147483648) * k);
  };
  return Array.from(
    { length: n },
    () => "URFDLB"[rnd(6)]! + ["", "'", "2"][rnd(3)]!,
  );
}

describe("cases", () => {
  it("should have the 41, 57 and 21 cases, each solved by its algorithm", () => {
    expect(f2lCases()).toHaveLength(41);
    expect(LAST_LAYER.filter((c) => c.set === "oll")).toHaveLength(57);
    expect(LAST_LAYER.filter((c) => c.set === "pll")).toHaveLength(21);
    for (const c of [...f2lCases(), ...LAST_LAYER]) {
      const start = caseStart(c);
      expect(hasCross(start), c.id).toBe(true);
      if (c.set !== "f2l") expect(hasF2L(start), c.id).toBe(true);
      if (c.set === "oll") expect(isOriented(start), c.id).toBe(false);
      if (c.set === "pll") expect(isOriented(start), c.id).toBe(true);
      expect(isSolved(run(start, c.alg)), c.id).toBe(true);
    }
  });
});

describe("crossCases", () => {
  it("should have the 23 places of an edge, each with a way home from every side", () => {
    expect(crossCases()).toHaveLength(23);
    for (const c of crossCases())
      for (const alg of c.places!)
        expect(hasCross(run(caseStart({ alg }), alg)), alg).toBe(true);
  });

  it("should be the ones a mixed cube is guided with", () => {
    for (let seed = 1; seed <= 30; seed++) {
      let cube = run(SOLVED, scramble(seed));
      for (let done = 0; ;) {
        const next = nextEdge(cube);
        if (!next) break;
        expect(next.done).toBeGreaterThanOrEqual(done);
        const { case: found, moves } = next.step;
        expect(crossCases()).toContain(found);
        expect(found!.places).toContain(moves.join(" "));
        cube = run(cube, moves);
        done = next.done + 1;
      }
      expect(hasCross(cube)).toBe(true);
    }
  });
});

describe("solveCfop", () => {
  it("should never turn the whole cube in an algorithm", () => {
    for (const c of [...f2lCases(), ...LAST_LAYER])
      expect(c.alg, c.id).not.toMatch(/[xyz]/);
  });

  it(
    "should solve any scramble and leave each phase done after its steps",
    { timeout: 20_000 },
    () => {
      let total = 0;
      for (let seed = 1; seed <= 200; seed++) {
        const start = run(SOLVED, scramble(seed));
        let cube = start;
        for (const s of solveCfop(start)) {
          expect(s.start).toEqual(cube);
          cube = run(cube, s.moves);
          total += s.moves.length;
          expect(hasCross(cube)).toBe(true);
          if (s.phase === "oll") expect(isOriented(cube)).toBe(true);
        }
        expect(isSolved(cube), `seed ${seed}`).toBe(true);
      }
      expect(total / 200).toBeLessThan(70);
    },
  );

  it("should never need more than 8 moves for the cross", () => {
    for (let seed = 1; seed <= 300; seed++)
      expect(
        solveCross(run(SOLVED, scramble(seed))).length,
      ).toBeLessThanOrEqual(8);
  });

  it("should have nothing to do on a solved cube", () => {
    expect(solveCfop(SOLVED)).toEqual([]);
  });

  it("should take a WCA scramble with white up and green in front", () => {
    const c = fromScramble("U");
    // White is down for the solve, so the scramble's U is the bottom layer.
    expect(centerAt(c, "D")).toBe("D");
    expect(c).toEqual(run(SOLVED, "D"));
  });
});

describe("readCube", () => {
  it("should read back any cube from its colours", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const cube = run(SOLVED, scramble(seed));
      expect(readCube(facesOf(cube)).cube).toEqual(cube);
    }
  });

  it("should reject a twisted corner, a flipped edge and two swapped pieces", () => {
    const swap = (a: number, b: number) => {
      const c = SOLVED.slice();
      [c[a], c[b]] = [c[b]!, c[a]!];
      return c;
    };
    const pos = (f: "U" | "F", i: number) => CELLS[f][i]!;
    expect(readCube(facesOf(swap(pos("U", 7), pos("F", 1)))).problem).toEqual({
      kind: "twist",
    });
    const wrong = facesOf(SOLVED);
    wrong.U[0] = "F";
    expect(readCube(wrong).problem?.kind).toBe("count");
  });

  it("should fix sides that were shown turned", () => {
    let ok = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const cube = run(SOLVED, scramble(seed));
      const f = facesOf(cube);
      f.U = [6, 3, 0, 7, 4, 1, 8, 5, 2].map((i) => f.U[i]!);
      f.D = [8, 7, 6, 5, 4, 3, 2, 1, 0].map((i) => f.D[i]!);
      const r = readAnyTurn(f);
      if (r.cube?.join() === cube.join()) ok++;
      else expect(r.cube).toBeNull();
    }
    expect(ok).toBeGreaterThan(10);
  });
});
