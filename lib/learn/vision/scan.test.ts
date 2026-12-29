import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
/** Measured on a real stickerless cube with sky blue, in a dim room. */
const SKY = {
  U: [145, 121, 36],
  D: [116, 112, 117],
  F: [25, 80, 97],
  B: [61, 98, 72],
  R: [97, 32, 46],
  L: [134, 70, 49],
} as const;

/** The same numbers every time, so a rare bad draw does not fail a build. */
function seeded(seed = 5) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
}
beforeEach(() => {
  vi.spyOn(Math, "random").mockImplementation(seeded());
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("nameAll", () => {
  it.each([
    ["with red close to orange", RGB],
    ["with sky blue", SKY],
  ])("should read a mixed cube %s, each side in its own light", (_, rgb) => {
    for (let k = 0; k < 20; k++) {
      const cube = run(SOLVED, randomMoves(25));
      const sides = LETTERS.map((f, i) => {
        const shade = 0.7 + 0.06 * i;
        return CELLS[f].map((p): Side[number] => {
          const [r, g, b] = rgb[letterAt(cube, p)];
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
    const random = seeded();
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
        if (sides.push(findSide(img))) fresh++;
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

describe("nearest", () => {
  it("should call sky blue a blue, not a white", () => {
    // Measured on a real stickerless cube.
    expect(nearest(toLab(25, 80, 97))).toBe("F");
    expect(nearest(toLab(60, 170, 210))).toBe("F");
    expect(nearest(toLab(110, 190, 220))).toBe("F");
    expect(nearest(toLab(116, 112, 117))).toBe("D");
    expect(nearest(toLab(190, 205, 225))).toBe("D");
    expect(nearest(toLab(61, 98, 72))).toBe("B");
  });
});
