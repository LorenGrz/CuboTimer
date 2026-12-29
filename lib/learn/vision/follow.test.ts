import { describe, expect, it } from "vitest";
import { caseStart, LAST_LAYER } from "../cases";
import { SOLVED, tokens, turn, type Cube, type Vec } from "../cube";
import { Follower, undo, type FollowEvent } from "./follow";
import { guidePose, type View } from "./pose";
import { render, type Scene } from "./scene";

const W = 320;
const H = 240;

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
  const f = new Follower(start, plan, view, W, H);
  const events: FollowEvent[] = [];
  const g = guidePose(W, H);
  let cube = start;
  let t = 0;
  const frame = (turning?: Scene["turning"]) => {
    t++;
    const img = render(
      {
        cube,
        view,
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
    "should learn the colours of a worn cube and of a dim room",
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
        const { f, events } = watch(caseStart(c), moves, moves, "facing", look);
        expect(f.tracker.locked).toBe(true);
        expect(events.at(-1)).toEqual({ type: "end" });
      }
    },
  );
});
