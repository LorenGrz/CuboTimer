import { describe, expect, it } from "vitest";
import { run, SOLVED, type Cube, type Letter, type Vec } from "../cube";
import { facesOf, settle } from "../facelets";
import { Eye } from "./eye";
import type { Pose } from "./pose";
import { render, RGB } from "./scene";

const SHIRT: Vec = [205, 205, 200];

/** What the camera sees of a cube held still in front of somebody in white. */
function camera(
  cube: Cube,
  pose: Partial<Pose> = {},
  shades: Partial<Record<Letter, Vec>> = {},
) {
  let seed = 7;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  return render(
    {
      cube,
      corner: 0,
      stickerless: true,
      noise: 5,
      behind: SHIRT,
      palette: { ...RGB, ...shades },
      // A thumb over a corner is one more sticker to wait for.
      hands: false,
      pose: {
        x: 160,
        y: 120,
        size: 24,
        yaw: 0.08,
        pitch: 0.3,
        roll: 0,
        ...pose,
      },
    },
    320,
    240,
    random,
  );
}

const watch = (eye: Eye, cube: Cube, pose?: Partial<Pose>) => {
  const img = camera(cube, pose);
  return Array.from({ length: 12 }, () => eye.read(img)).at(-1)!;
};
/** White in front and blue up, as in the drawing. */
const WHITE_IN_FRONT = "x";

describe("the white side", () => {
  it("should outline all of it when what is behind is white too", () => {
    const eye = new Eye("facing", 320, 240);
    const { outline } = watch(eye, run(SOLVED, WHITE_IN_FRONT));
    const [a, b] = outline!.edge;
    expect(Math.hypot(a!.x - b!.x, a!.y - b!.y)).toBeGreaterThan(60);
    expect(eye.sides.get("D")).toEqual(Array<Letter>(9).fill("D"));
  });

  it.each([-0.7, -0.35, 0.35, 0.7])(
    "should find it when it is turned %f in the picture",
    (roll) => {
      const eye = new Eye("facing", 320, 240);
      watch(eye, run(SOLVED, WHITE_IN_FRONT), { roll });
      expect(eye.sides.get("D")).toEqual(Array<Letter>(9).fill("D"));
    },
  );

  it.each(["", "z", "z2", "z'"])(
    "should draw its colours in their place when it is held %s",
    (held) => {
      const mixed = run(SOLVED, "R F2 L' U2 F");
      const eye = new Eye("facing", 320, 240);
      watch(eye, run(mixed, `${WHITE_IN_FRONT} ${held}`.trim()));
      expect(eye.sides.get("D")).toEqual(facesOf(mixed).D);
    },
  );

  it("should see nothing when there is only the shirt", () => {
    const eye = new Eye("facing", 320, 240);
    const data = new Uint8ClampedArray(320 * 240 * 4).fill(205);
    const img = { data, width: 320, height: 240 };
    for (let i = 0; i < 12; i++) expect(eye.read(img).outline).toBeNull();
  });

  it("should not take another side for it when that one is in front", () => {
    const eye = new Eye("facing", 320, 240);
    watch(eye, SOLVED);
    expect(eye.sides.has("D")).toBe(false);
  });
});

describe("an orange side", () => {
  it("should not be taken for skin when the light is low", () => {
    const eye = new Eye("facing", 320, 240);
    // Orange in front, in the shade of a room.
    const img = camera(run(SOLVED, "y'"), {}, { L: [176, 103, 59] });
    for (let i = 0; i < 12; i++) eye.read(img);
    expect(eye.sides.get("L")).toEqual(Array<Letter>(9).fill("L"));
  });
});

describe("settle", () => {
  const sides = (cube: Cube) =>
    new Map(Object.entries(facesOf(cube)) as [Letter, Letter[]][]);
  const mixed = run(SOLVED, "R U2 F' L D B2 U' R2");

  it("should leave the sides of one cube as they are", () => {
    expect(settle(sides(mixed))).toEqual(sides(mixed));
  });

  it("should turn back a side that was read upside down", () => {
    const read = sides(mixed);
    read.set("B", [...read.get("B")!].reverse());
    expect(settle(read)).toEqual(sides(mixed));
  });

  it("should tell when a layer was turned since one of them was read", () => {
    const read = sides(run(mixed, "R"));
    read.set("F", facesOf(mixed).F);
    expect(settle(read)).toBeNull();
  });
});
