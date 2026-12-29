import { describe, expect, it } from "vitest";
import { caseStart, LAST_LAYER } from "../cases";
import { run, SOLVED, turn, upright, type Cube } from "../cube";
import { Eye, type EyeEvent } from "./eye";
import type { Corner } from "./pose";
import { render } from "./scene";

/** Ways of showing one side almost straight: the corner and the turn that bring it to the camera. */
const FRONT: Record<string, { corner: Corner; yaw: number; pitch: number }> = {
  F: { corner: 0, yaw: 0.12, pitch: 0.1 },
  R: { corner: 0, yaw: Math.PI / 2 - 0.12, pitch: 0.1 },
  B: { corner: 2, yaw: 0.12, pitch: 0.1 },
  L: { corner: 2, yaw: Math.PI / 2 - 0.12, pitch: 0.1 },
  U: { corner: 0, yaw: 0.12, pitch: Math.PI / 2 - 0.12 },
  D: { corner: 4, yaw: 0.12, pitch: Math.PI / 2 - 0.12 },
};

function watcher() {
  let seed = 11;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const eye = new Eye(2, 320, 240);
  const heard: EyeEvent[] = [];
  let t = 0;
  const show = (cube: Cube | null, side: string, frames: number) => {
    let outline = false;
    for (let k = 0; k < frames; k++, t++) {
      const { corner, yaw, pitch } = FRONT[side]!;
      const img = render(
        {
          cube: cube ?? SOLVED,
          corner,
          hands: false,
          // Nobody holds it still, nor in the middle.
          pose: {
            x: (cube ? 130 : -900) + 4 * Math.sin(t / 5),
            y: 130 + 3 * Math.cos(t / 7),
            size: 32,
            yaw,
            pitch,
            roll: 0.12,
          },
        },
        320,
        240,
        random,
      );
      const seen = eye.read(img);
      outline = seen.outline !== null;
      heard.push(...seen.events);
    }
    return outline;
  };
  return { eye, show, heard };
}
const same = (a: Cube | undefined, b: Cube) => a?.join() === b.join();

describe("Eye", { timeout: 60_000 }, () => {
  it("should read the cube, draw nothing without it, and keep up with turns made in and out of view", () => {
    const { eye, show, heard } = watcher();
    let cube = run(SOLVED, "R U F' L2 D B R' U2 F D' L B2");
    expect(show(null, "F", 8)).toBe(false);
    for (const side of "FRBLUD") expect(show(cube, side, 14)).toBe(true);
    expect(same(eye.follower?.now, cube)).toBe(true);
    expect(heard.filter((e) => e.type === "cube")).toHaveLength(1);

    // One turn at a time in front of the camera. A turn of the side in view looks the same until another shows.
    for (const [m, side] of [
      ["U", "F"],
      ["R'", "F"],
      ["D2", "F"],
      ["F", "R"],
      ["L", "F"],
    ] as const) {
      cube = turn(cube, m);
      show(cube, side, 12);
      expect(same(eye.follower?.now, cube), m).toBe(true);
    }
    // The hands cover several turns: it says it does not know until it is seen again.
    cube = run(cube, "R U R' F2 D");
    show(null, "F", 10);
    for (const side of "FR") show(cube, side, 14);
    expect(eye.follower).toBeNull();
    expect(heard.at(-1)?.type).toBe("lost");
    for (const side of "BLUDFR") show(cube, side, 14);
    expect(same(eye.follower?.now, cube)).toBe(true);
    expect(show(null, "F", 10)).toBe(false);
  });

  it("should know the case from the yellow side and two more once the pairs are done", () => {
    const { eye, show, heard } = watcher();
    const cube = upright(caseStart(LAST_LAYER[30]!));
    for (const side of "BRU") show(cube, side, 14);
    expect(same(eye.follower?.now, cube)).toBe(true);
    // Mixed after that: it does not go on saying the same.
    const other = run(cube, "R2 F L' D2 B U");
    for (const side of "FR") show(other, side, 14);
    expect(eye.follower).toBeNull();
    expect(heard.at(-1)?.type).toBe("lost");
  });

  it("should know a cube that was changed completely once it is seen all round", () => {
    const { eye, show } = watcher();
    for (const side of "FRBLUD") show(run(SOLVED, "R U F' L2"), side, 14);
    const other = run(SOLVED, "L' D2 B U R F2 D' L2 U' B2 R' F D L U2");
    for (const side of "FRBLUDFRBLUD") show(other, side, 14);
    expect(same(eye.follower?.now, other)).toBe(true);
  });
});
