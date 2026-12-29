import { describe, expect, it } from "vitest";
import { caseStart, LAST_LAYER } from "../cases";
import { run, SOLVED, tokens, turn, type Cube, type Vec } from "../cube";
import { toLab, type Refs } from "./color";
import { Follower, undo, type FollowEvent } from "./follow";
import { cornerOf, CORNERS, guidePose, type View } from "./pose";
import { render, RGB, type Scene } from "./scene";

const W = 320;
const H = 240;

/** What reading the sides first would say of the colours. */
const readRefs = ({ palette = RGB, light = [1, 1, 1] }: Partial<Scene>) =>
  Object.fromEntries(
    Object.entries(palette).map(([k, v]) => [
      k,
      toLab(
        ...(v.map((c, i) => Math.min(255, c * light[i]! * 0.85)) as [
          number,
          number,
          number,
        ]),
      ),
    ]),
  ) as Refs;

/** Films hands making `moves` in front of a fake camera while a follower that expects `plan` watches. */
function watch(
  start: Cube,
  moves: readonly string[],
  plan: readonly string[],
  view: View,
  look: Partial<Scene> = {},
) {
  let seed = 7;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const f = new Follower(start, plan, cornerOf(view), W, H, readRefs(look));
  const events: FollowEvent[] = [];
  const g = guidePose(W, H);
  let cube = start;
  let t = 0;
  const frame = (turning?: Scene["turning"]) => {
    t++;
    const img = render(
      {
        cube,
        corner: cornerOf(view),
        ...look,
        ...(turning && { turning }),
        // Hands are never still.
        pose: {
          x: g.x + 6 + 8 * Math.sin(t / 17),
          y: g.y + 7 * Math.sin(t / 13),
          size: g.size * 0.95,
          yaw: g.yaw + 0.12 * Math.sin(t / 23),
          pitch: g.pitch - 0.1,
          roll: 0.05,
        },
      },
      W,
      H,
      random,
    );
    events.push(...f.read(img).events);
  };
  for (let i = 0; i < 20; i++) frame();
  for (const move of moves) {
    for (let i = 1; i < 5; i++) frame({ move, t: i / 5 });
    cube = turn(cube, move);
    for (let i = 0; i < 9; i++) frame();
  }
  return { f, events };
}

const alg = (id: string) => LAST_LAYER.find((c) => c.id === id)!;

describe("Follower", () => {
  it.each(["mine", "facing"] as const)(
    "should follow a whole algorithm when the camera is %s",
    { timeout: 30_000 },
    (view) => {
      const c = alg("p16");
      const moves = tokens(c.alg);
      const { events } = watch(caseStart(c), moves, moves, view);
      expect(events.at(-1)).toEqual({ type: "end" });
      expect(events.some((e) => e.type === "wrong")).toBe(false);
    },
  );

  it.each([
    ["mine", "F"],
    ["mine", "B"],
    ["facing", "F"],
    ["facing", "B"],
    ["facing", "B'"],
    ["mine", "D'"],
  ] as const)(
    "should tell a wrong turn, %s camera, %s",
    { timeout: 30_000 },
    (view, move) => {
      const { f, events } = watch(SOLVED, [move], ["R", "U"], view);
      expect(events).toEqual([{ type: "wrong", move }]);
      expect(undo(f.progress.wrong)).toEqual([
        move.endsWith("'") ? move[0] : `${move}'`,
      ]);
    },
  );

  it(
    "should go back to the plan when the wrong turn is undone",
    { timeout: 30_000 },
    () => {
      const { events } = watch(SOLVED, ["F", "F'", "R"], ["R", "U"], "mine");
      expect(events.map((e) => e.type)).toEqual(["wrong", "undone", "move"]);
    },
  );

  it(
    "should work with a worn cube and in a dim room",
    { timeout: 60_000 },
    () => {
      const worn = {
        U: [200, 190, 80],
        D: [190, 190, 185],
        F: [60, 80, 140],
        B: [60, 125, 85],
        R: [150, 50, 50],
        L: [205, 110, 65],
      } satisfies Record<string, Vec>;
      const c = alg("p13");
      const moves = tokens(c.alg);
      for (const look of [
        { palette: worn },
        { light: [0.5, 0.5, 0.52] as const },
      ]) {
        const { events } = watch(caseStart(c), moves, moves, "facing", look);
        expect(events.at(-1)).toEqual({ type: "end" });
      }
    },
  );

  it(
    "should find the cube anywhere and from any corner, also from below",
    { timeout: 60_000 },
    () => {
      const cube = run(SOLVED, "R U F' L2 D B");
      let seed = 3;
      const random = () => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return seed / 2147483648;
      };
      for (const corner of CORNERS)
        for (const [x, y, size] of [
          [75, 80, 20],
          [235, 150, 30],
          [160, 120, 42],
        ] as const) {
          const f = new Follower(cube, [], 0, W, H, readRefs({}));
          for (let i = 0; i < 30 && !f.tracker.locked; i++)
            f.read(
              render(
                {
                  cube,
                  corner,
                  pose: {
                    x,
                    y,
                    size,
                    yaw: 0.6,
                    pitch: 0.45,
                    roll: corner > 3 ? Math.PI + 0.2 : -0.2,
                  },
                },
                W,
                H,
                random,
              ),
            );
          expect(f.tracker.locked, `corner ${corner} at ${x}`).toBe(true);
          expect(f.tracker.corner).toBe(corner);
          expect(
            Math.hypot(f.tracker.pose.x - x, f.tracker.pose.y - y),
          ).toBeLessThan(size * 0.4);
        }
    },
  );
});
