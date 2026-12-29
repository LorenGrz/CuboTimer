import { describe, expect, it } from "vitest";
import { LETTERS, letterAt, randomMoves, run, SOLVED } from "../cube";
import { CELLS, readCube, type Faces } from "../facelets";
import { toLab } from "./color";
import { findSide } from "./find";
import { assign, nameAll, nearest, Sides, type Side } from "./scan";
import { render } from "./scene";

const RGB = {
  U: [228, 210, 40],
  D: [225, 228, 230],
  F: [25, 75, 190],
  B: [20, 150, 75],
  R: [205, 40, 40],
  L: [240, 95, 30],
} as const;

describe("nameAll", () => {
  it("should read a mixed cube when each side has its own light and red is close to orange", () => {
    for (let k = 0; k < 20; k++) {
      const cube = run(SOLVED, randomMoves(25));
      const sides = LETTERS.map((f, i) => {
        const shade = 0.7 + 0.06 * i;
        return CELLS[f].map((p): Side[number] => {
          const [r, g, b] = RGB[letterAt(cube, p)];
          const n = () => (Math.random() - 0.5) * 14;
          return toLab(r * shade + n(), g * shade + n(), b * shade + n());
        });
      });
      expect(readCube(nameAll(sides).faces as Faces).cube).toEqual(cube);
    }
  });
});

describe("findSide", () => {
  it("should find a side anywhere, tilted and moving, and take it once", () => {
    let seed = 5;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const cube = run(SOLVED, "R U F' L2 D B");
    for (const [x, y, size, roll] of [
      [90, 90, 22, 0.35],
      [220, 140, 30, -0.5],
      [160, 120, 40, 0.1],
    ] as const) {
      const sides = new Sides();
      let fresh = 0;
      for (let t = 0; t < 25; t++) {
        const img = render(
          {
            cube,
            corner: 0,
            hands: false,
            // Held in the hand it is never still.
            pose: {
              x: x + 3 * Math.sin(t / 3),
              y,
              size,
              yaw: 0.05,
              pitch: 0.05,
              roll,
            },
          },
          320,
          240,
          random,
        );
        if (sides.push(findSide(img))?.fresh) fresh++;
      }
      expect(fresh).toBe(1);
      expect(sides.list[0]!.map((l) => nearest(l))).toEqual(
        CELLS.F.map((i) => letterAt(cube, i)),
      );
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
