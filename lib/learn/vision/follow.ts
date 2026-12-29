import { amount, invertMove, isSolved, turn, type Cube } from "../cube";
import type { Refs, Frame } from "./color";
import type { View } from "./pose";
import { Tracker, type Reading } from "./track";

const FACES = ["U", "D", "R", "L", "F", "B"];
const SUFFIX = ["", "'", "2"];
const TURNS = FACES.flatMap((f) => SUFFIX.map((s) => f + s));
// Slices, and turning the whole cube to look at another side.
const OTHERS = ["M", "E", "S", "y"].flatMap((f) => SUFFIX.map((s) => f + s));

/** One thing the cube may have become since the last sure reading. */
type Guess = {
  cube: Cube;
  /** Moves of the plan done if this is it, or null off the plan. */
  done: number | null;
  /** The move that is not in the plan. */
  extra: string | null;
  /** Head start: what is likely needs less proof. */
  prior: number;
};

export type Progress = {
  /** Moves of the plan already done. */
  done: number;
  /** Moves made outside the plan, oldest first; undoing them goes back to it. */
  wrong: readonly string[];
  /** Half of a double turn is done. */
  half: boolean;
  locked: boolean;
  quality: number;
};

export type FollowEvent =
  | { type: "move"; move: string; done: number }
  | { type: "wrong"; move: string }
  | { type: "undone" }
  /** The last move of the plan was taken back. */
  | { type: "back"; done: number }
  | { type: "end" };

const STAY = 3;
// Proof needed to accept a guess, added up over frames, and how long it has to lead.
const PLAN = { lead: 5, frames: 2 };
const OFF = { lead: 9, frames: 8 };

/**
 * Follows a list of moves on camera. Each frame it scores the cube as it was, the next moves of the
 * plan (several, because a fast hand does two between frames) and every single turn outside it, and
 * accepts one when it has led for long enough.
 */
export class Follower {
  readonly tracker: Tracker;
  /** Whose plan this is, for the caller. */
  id = 0;
  private states: Cube[] = [];
  private i = 0;
  private wrong: string[] = [];
  private cube: Cube;
  private half = false;
  private guesses: Guess[] = [];
  private evidence: number[] = [];
  private leader = 0;
  private led = 0;
  private calm = 0;
  /** Frames without a good idea of where it is. */
  private stray = 0;

  constructor(
    start: Cube,
    private plan: readonly string[],
    view: View,
    width: number,
    height: number,
    refs?: Refs,
  ) {
    this.tracker = new Tracker(view, width, height, refs);
    this.cube = start;
    this.setPlan(start, plan);
  }

  /** Starts another list of moves from a cube, keeping the camera locked on. */
  setPlan(start: Cube, plan: readonly string[], id = 0) {
    this.plan = plan;
    this.id = id;
    this.states = [start];
    for (const m of plan) this.states.push(turn(this.states.at(-1)!, m));
    this.i = 0;
    this.wrong = [];
    this.half = false;
    this.cube = start;
    this.guess();
  }

  /** The user says a move is done (or takes it back) without the camera. */
  jump(done: number) {
    this.i = Math.max(0, Math.min(this.plan.length, done));
    this.wrong = [];
    this.half = false;
    this.cube = this.states[this.i]!;
    this.guess();
  }

  /** `wide`: it may be anywhere further on in the plan. */
  private guess(wide = false) {
    const now: Guess = {
      cube: this.cube,
      done: this.wrong.length || this.half ? null : this.i,
      extra: null,
      prior: STAY,
    };
    const list = [now];
    // Forward and one back; from outside the plan, back to any of them.
    const ahead = wide ? this.plan.length : this.wrong.length ? 1 : 5;
    for (let k = -1; k <= ahead; k++) {
      const n = this.i + k;
      const cube = this.states[n];
      if (!cube || (k === 0 && now.done !== null)) continue;
      list.push({
        cube,
        done: n,
        extra: null,
        prior: k === 1 ? 2 : k < 0 ? -2 : Math.max(-4, 1 - k),
      });
    }
    const next = this.plan[this.i];
    const known = new Set(list.map((g) => g.cube.join()));
    for (const m of [...TURNS, ...OTHERS]) {
      const cube = turn(this.cube, m);
      if (known.has(cube.join())) continue;
      // Half of U2 is no mistake.
      const part =
        next !== undefined &&
        !this.wrong.length &&
        amount(next) === 2 &&
        m[0] === next[0];
      list.push({ cube, done: null, extra: m, prior: part ? 0 : -3 });
    }
    this.guesses = list;
    this.evidence = list.map(() => 0);
    this.leader = 0;
    this.led = 0;
    this.stray = 0;
  }

  /** The cube as last read. */
  get now(): Cube {
    return this.cube;
  }

  get progress(): Omit<Progress, "quality"> {
    return {
      done: this.i,
      wrong: this.wrong,
      half: this.half,
      locked: this.tracker.locked,
    };
  }

  read(img: Frame): { reading: Reading; events: FollowEvent[] } {
    const { tracker } = this;
    const reading = tracker.read(
      img,
      this.guesses.map((g) => g.cube),
    );
    // Lost for half a second (the cube was turned round, or left the picture): the solver went on, so
    // from here it may be at any later move.
    if (
      (!tracker.locked || reading.quality < 0.62 || this.wrong.length > 0) &&
      ++this.stray === 14
    ) {
      this.guess(true);
      this.stray = 15;
      return { reading, events: [] };
    }
    if (!tracker.locked || reading.quality < 0.5) {
      this.led = 0;
      this.calm = 0;
      return { reading, events: [] };
    }
    const total = this.guesses.map((g, k) => {
      this.evidence[k] = 0.55 * this.evidence[k]! + reading.scores[k]!;
      return this.evidence[k] + g.prior;
    });
    let top = 0;
    total.forEach((v, k) => {
      if (v > total[top]!) top = k;
    });
    if (top === this.leader) this.led++;
    else {
      this.leader = top;
      this.led = 1;
    }
    if (top === 0) {
      // Still and sure: a good moment to learn this light.
      if (reading.quality > 0.7 && ++this.calm % 5 === 0)
        tracker.adapt(img, this.cube);
      return { reading, events: [] };
    }
    this.calm = 0;
    const g = this.guesses[top]!;
    const need = g.done === null ? OFF : PLAN;
    const second = Math.max(
      ...total.filter(
        (_, k) =>
          k !== top && !sameLook(tracker, this.guesses[k]!.cube, g.cube),
      ),
    );
    if (this.led < need.frames || total[top]! - second < need.lead)
      return { reading, events: [] };
    return { reading, events: this.accept(g) };
  }

  private accept(g: Guess): FollowEvent[] {
    const events: FollowEvent[] = [];
    if (g.done !== null) {
      if (this.wrong.length) events.push({ type: "undone" });
      for (let k = this.i; k < g.done; k++)
        events.push({ type: "move", move: this.plan[k]!, done: k + 1 });
      if (g.done < this.i) events.push({ type: "back", done: g.done });
      const moved = g.done > this.i;
      this.i = g.done;
      this.wrong = [];
      this.half = false;
      if (moved && g.done === this.plan.length) events.push({ type: "end" });
    } else {
      const next = this.plan[this.i];
      const part =
        next !== undefined &&
        !this.wrong.length &&
        !this.half &&
        amount(next) === 2 &&
        g.extra![0] === next[0];
      this.half = part;
      if (!part) {
        const last = this.wrong.at(-1);
        // Two turns of one side are a single mistake to undo.
        if (last?.[0] === g.extra![0]) {
          this.wrong = [...this.wrong.slice(0, -1), join(last!, g.extra!)];
        } else this.wrong = [...this.wrong, g.extra!];
        events.push({ type: "wrong", move: g.extra! });
      }
    }
    this.cube = g.cube;
    this.guess();
    return events;
  }
}

const join = (a: string, b: string): string =>
  a[0]! + ["", "", "2", "'"][(amount(a) + amount(b)) % 4]!;

/** The moves that go back to the plan. */
export const undo = (wrong: readonly string[]): string[] =>
  wrong.map(invertMove).reverse();

const sameLook = (t: Tracker, a: Cube, b: Cube): boolean => {
  const x = t.look(a);
  const y = t.look(b);
  return x.every((v, i) => v === y[i]);
};

/** Reads whatever is turned, with no plan. */
export class Listener {
  readonly tracker: Tracker;
  moves: string[] = [];
  private inner: Follower;

  constructor(
    public cube: Cube,
    view: View,
    width: number,
    height: number,
    refs?: Refs,
  ) {
    this.inner = new Follower(cube, [], view, width, height, refs);
    this.tracker = this.inner.tracker;
  }

  read(img: Frame): { reading: Reading; move: string | null } {
    const { reading, events } = this.inner.read(img);
    const e = events[0];
    if (e?.type !== "wrong") return { reading, move: null };
    this.cube = turn(this.cube, e.move);
    const last = this.moves.at(-1);
    if (last?.[0] === e.move[0]) {
      const both = join(last!, e.move);
      this.moves = this.moves.slice(0, -1);
      if ((amount(last!) + amount(e.move)) % 4) this.moves.push(both);
    } else this.moves = [...this.moves, e.move];
    this.inner.setPlan(this.cube, []);
    return { reading, move: e.move };
  }

  get solved(): boolean {
    return isSolved(this.cube);
  }
}
