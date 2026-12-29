import { describe, expect, it } from "vitest";
import { LETTERS, letterAt, randomMoves, run, SOLVED } from "../cube";
import { CELLS, readCube } from "../facelets";
import { toLab } from "./color";
import { assign, name54, type Side } from "./scan";

const RGB = {
  U: [228, 210, 40],
  D: [225, 228, 230],
  F: [25, 75, 190],
  B: [20, 150, 75],
  R: [205, 40, 40],
  L: [240, 95, 30],
} as const;

describe("name54", () => {
  it("should read a mixed cube when each side has its own light and red is close to orange", () => {
    for (let k = 0; k < 20; k++) {
      const cube = run(SOLVED, randomMoves(25));
      const sides = Object.fromEntries(
        LETTERS.map((f, i) => {
          const shade = 0.7 + 0.06 * i;
          return [
            f,
            CELLS[f].map((p): Side[number] => {
              const [r, g, b] = RGB[letterAt(cube, p)];
              const n = () => (Math.random() - 0.5) * 14;
              return toLab(r * shade + n(), g * shade + n(), b * shade + n());
            }),
          ];
        }),
      ) as Record<(typeof LETTERS)[number], Side>;
      expect(readCube(name54(sides).faces).cube).toEqual(cube);
    }
  });
});

describe("assign", () => {
  it("should find the cheapest assignment", () => {
    expect(
      assign([
        [4, 1, 3],
        [2, 0, 5],
        [3, 2, 2],
      ]),
    ).toEqual([1, 0, 2]);
  });
});
