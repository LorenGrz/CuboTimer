import { describe, expect, it } from "vitest";
import { parseMove } from "./cube";
import { LENGTH, scramble } from "./scramble";

const AXIS = { U: 0, D: 0, R: 1, L: 1, F: 2, B: 2 } as const;

// A seeded generator so failures can be replayed.
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 2 ** 32;
    return seed / 2 ** 32;
  };
}

describe("scramble", () => {
  for (let n = 2; n <= 7; n++) {
    it(`should give ${LENGTH[n]} valid moves when the cube is ${n}x${n}`, () => {
      const moves = scramble(n, seeded(n)).split(" ");
      expect(moves).toHaveLength(LENGTH[n]!);
      for (const m of moves) expect(parseMove(m)).not.toBeNull();
    });
  }

  it("should never turn the same axis twice in a row when scrambling any size", () => {
    for (let n = 2; n <= 7; n++)
      for (let seed = 0; seed < 50; seed++) {
        const axes = scramble(n, seeded(seed))
          .split(" ")
          .map((m) => AXIS[parseMove(m)!.face]);
        axes.slice(1).forEach((a, i) => expect(a).not.toBe(axes[i]));
      }
  });

  it("should only use U, R and F when the cube is 2x2", () => {
    const faces = new Set(
      scramble(2, seeded(1))
        .split(" ")
        .map((m) => parseMove(m)!.face),
    );
    expect([...faces].sort()).toEqual(["F", "R", "U"]);
  });

  it("should use wide moves no wider than half the cube when the cube is big", () => {
    const widths = (n: number) =>
      new Set(
        scramble(n, seeded(3))
          .split(" ")
          .map((m) => parseMove(m)!.width),
      );
    expect(Math.max(...widths(3))).toBe(1);
    expect(Math.max(...widths(4))).toBe(2);
    expect(Math.max(...widths(7))).toBe(3);
  });
});
