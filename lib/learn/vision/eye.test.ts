import { beforeEach, describe, expect, it } from "vitest";
import { caseStart, LAST_LAYER } from "../cases";
import {
  centerAt,
  hasF2L,
  isSolved,
  run,
  SOLVED,
  turn,
  upright,
  type Cube,
  type Letter,
  type Vec,
} from "../cube";
import { FRONT, hearNext, nextCoach, type Coach } from "../coach";
import { solveCross } from "../cross";
import { Watcher } from "../watcher";
import { render } from "./scene";

/** The colours of a cube without stickers in an ordinary room, as a webcam sees them. */
const ROOM: Record<Letter, Vec> = {
  U: [205, 190, 35],
  D: [205, 200, 190],
  F: [40, 125, 135],
  B: [80, 145, 85],
  R: [150, 30, 45],
  L: [225, 110, 45],
};

/** A solver with green towards them, in front of a webcam that sees the other side, doing as the app says. */
class Solver {
  readonly watcher = new Watcher();
  coach: Coach | null = null;
  private seed = 1961;
  private t = 0;
  private yaw = 0.25;

  constructor(public cube: Cube) {}

  private readonly random = () => {
    this.seed = (this.seed * 1103515245 + 12345) % 2147483648;
    return this.seed / 2147483648;
  };

  show(frames: number, turning?: { move: string; t: number }) {
    for (let i = 0; i < frames; i++) {
      const t = ++this.t;
      const img = render(
        {
          cube: this.cube,
          palette: ROOM,
          stickerless: true,
          corner: 0,
          noise: 5,
          pose: {
            x: 155 + 8 * Math.sin(t / 17),
            y: 125 + 6 * Math.sin(t / 13),
            size: 24,
            yaw: this.yaw + 0.08 * Math.sin(t / 23),
            pitch: 0.62 + 0.1 * Math.sin(t / 31),
            roll: 0.05 * Math.sin(t / 19),
          },
          ...(turning && { turning }),
        },
        320,
        240,
        this.random,
      );
      this.watcher.read(img);
      this.follow();
    }
  }

  /** The same as the screen does with what the camera says. */
  private follow() {
    const { cube } = this.watcher.get();
    if (!this.coach && cube && !isSolved(cube))
      this.coach = nextCoach(cube, FRONT);
    const { coach } = this;
    if (!coach) return;
    this.watcher.follow({
      id: coach.id,
      start: coach.start,
      plan: coach.plan,
      done: coach.done,
      onEvents: (events) => {
        const next = this.coach && hearNext(this.coach, events, 0);
        this.coach =
          next &&
          next.done < next.plan.length &&
          events.every((e) => e.type !== "open" && e.type !== "lost")
            ? next
            : null;
        if (!this.coach) this.watcher.release();
      },
    });
  }

  /** The whole cube once round, yellow up. */
  round() {
    for (let k = 0; k < 4; k++) {
      for (let i = 0; i < 24; i++) {
        this.yaw = 0.1 + (1.37 * i) / 24;
        this.show(1);
      }
      this.cube = turn(this.cube, "y'");
    }
    this.yaw = 0.25;
    this.show(40);
  }

  /** Moves told as the solver sees them, who is across from the camera and holds the cube with green in front. */
  do(moves: readonly string[]) {
    const front = this.coach && centerAt(this.coach.start, "F");
    if (front && front !== centerAt(this.cube, "B")) {
      while (front !== centerAt(this.cube, "B"))
        this.cube = turn(this.cube, "y");
      this.show(15);
    }
    const across: Record<string, string> = { F: "B", B: "F", R: "L", L: "R" };
    for (const m of moves) {
      const f = m[0]!;
      const big = f.toUpperCase();
      const other = across[big] ?? big;
      const move =
        f === "M" || f === "S"
          ? f + ({ "": "'", "'": "", "2": "2" }[m.slice(1)] ?? "")
          : (f === big ? other : other.toLowerCase()) + m.slice(1);
      for (let i = 1; i < 8; i++) this.show(1, { move, t: i / 8 });
      this.cube = turn(this.cube, move);
      this.show(7);
    }
  }

  get known(): boolean {
    const { cube } = this.watcher.get();
    return cube !== null && upright(cube).join() === upright(this.cube).join();
  }
}

describe("Eye", { timeout: 180_000 }, () => {
  let mixed: Cube;
  beforeEach(() => {
    const start = run(SOLVED, "R U F' L2 D B R' U2 F D' L B2 U R2");
    mixed = run(start, solveCross(start));
  });

  it("should read a cube with the cross done by turning it once, and guide it to the end", () => {
    const s = new Solver(mixed);
    s.show(15);
    s.round();
    expect(s.known).toBe(true);
    expect(s.watcher.get().phase).toBe("f2l");
    for (let k = 0; k < 14 && s.coach; k++) {
      s.do(s.coach.plan.slice(s.coach.done));
      s.show(25);
      if (!s.known) s.round();
      expect(s.known).toBe(true);
    }
    expect(isSolved(upright(s.cube))).toBe(true);
    expect(s.watcher.get().phase).toBe("done");
  });

  it("should know the case of a last layer from the top and two sides, and follow turns of the top", () => {
    const k = LAST_LAYER.find((c) => c.id === "p9")!;
    const s = new Solver(upright(caseStart(k)));
    s.show(15);
    s.round();
    expect(s.known).toBe(true);
    expect(s.coach!.steps.at(-1)!.case).toBe(k);
    s.do(["U"]);
    s.show(20);
    expect(s.known).toBe(true);
    expect(s.coach!.steps.at(-1)!.case).toBe(k);
    // The first turns of the algorithm take the pairs apart: that is no reason to change of case.
    const moves = s.coach!.plan.slice(0, 5);
    s.do(moves);
    s.show(20);
    expect(hasF2L(upright(s.cube))).toBe(false);
    expect(s.coach!.steps.at(-1)!.case).toBe(k);
  });

  // The case of a last layer, by its place in the list, and a solver who is told to do it.
  const oll = (id: string) => LAST_LAYER.find((c) => c.id === id)!;
  const told = (cube: Cube) => {
    const s = new Solver(cube);
    s.watcher.assume(cube);
    s.show(20);
    expect(s.known).toBe(true);
    return s;
  };

  it("should change to the case it sees when the last pair was finished in another way", () => {
    const end = upright(caseStart(oll("o14")));
    const s = told(run(end, "R U R'"));
    expect(s.watcher.get().phase).toBe("f2l");
    s.cube = run(end, oll("o27").alg);
    s.show(40);
    expect(s.known).toBe(true);
    expect(s.watcher.get().phase).toBe("oll");
  });

  it("should change to the case it sees when it took another one for started", () => {
    const s = told(upright(caseStart(oll("o48"))));
    s.do(s.coach!.plan.slice(0, 4));
    expect(s.coach!.done).toBeGreaterThan(1);
    s.cube = upright(caseStart(oll("o33")));
    s.show(60);
    expect(s.coach!.steps.at(-1)!.case).toBe(oll("o33"));
  });

  it("should draw nothing where there is no cube, and forget one that was mixed", () => {
    const s = new Solver(SOLVED);
    s.show(15);
    s.round();
    expect(s.watcher.get().phase).toBe("done");
    s.cube = run(SOLVED, "R2 F L' D2 B U R' F2 L");
    s.show(150);
    expect(s.watcher.get().cube).toBeNull();
    const blank = new Uint8ClampedArray(320 * 240 * 4).fill(200);
    let outline: unknown = null;
    for (let i = 0; i < 10; i++)
      ({ outline } = s.watcher.read({ data: blank, width: 320, height: 240 }));
    expect(outline).toBeNull();
  });
});
