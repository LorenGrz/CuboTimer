import {
  amount,
  centerAt,
  invertMove,
  LETTERS,
  turn,
  upright,
  type Cube,
} from "../cube";
import type { Refs, Frame } from "./color";
import type { Corner } from "./pose";
import { Tracker, type Hint, type Reading } from "./track";

const FACES = ["U", "D", "R", "L", "F", "B"];
const SUFFIX = ["", "'", "2"];
const TURNS = FACES.flatMap((f) => SUFFIX.map((s) => f + s));
const SLICES = ["M", "S"].flatMap((f) => SUFFIX.map((s) => f + s));

/** One thing the cube may have become since the last sure reading. */
type Guess = {
  cube: Cube;
  /** Moves of the plan done if this is it, or null off the plan. */
  done: number | null;
  /** The move that is not in the plan. */
  extra: string | null;
  /** Head start: what is likely needs less proof. */
  prior: number;
  /** The same cube turned round as a whole: how it would look from where it was seen. */
  whole?: string;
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

/** Quality from which nearly all that is seen is explained. */
const SURE = 0.86;
const STAY = 3;
// Proof needed to accept a guess, added up over frames, and how long it has to lead.
const PLAN = { lead: 5, frames: 2 };
const OFF = { lead: 9, frames: 5 };
// Seeing the same cube from another corner changes nothing, so it can be quick.
const ROUND = { lead: 5, frames: 2 };

/**
 * Follows a list of moves on camera. Each frame it scores the cube as it was, the next moves of the
 * plan (several, because a fast hand does two between frames) and every single turn outside it, and
 * accepts one when it has led for long enough.
 *
 * It thinks of the cube itself, whichever way it is held: its states are all with yellow up, so turning the
 * whole cube changes nothing, and it is taken as done when the move after it is.
 */
export class Follower {
  readonly tracker: Tracker;
  /** Whose plan this is, for the caller. */
  id = 0;
  /** The cube after each move of the plan, held as the solver does, and the same with yellow up. */
  private held: Cube[] = [];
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
  /** Frames in a row in which no guess explains all that is seen. */
  private poor = 0;
  /** Frames without a good idea of where it is. */
  private stray = 0;

  constructor(
    start: Cube,
    public plan: readonly string[],
    corner: Corner,
    width: number,
    height: number,
    refs?: Refs,
  ) {
    this.tracker = new Tracker(corner, width, height, refs);
    this.cube = upright(start);
    this.setPlan(start, plan);
  }

  /** Starts another list of moves from a cube, keeping the camera locked on. */
  setPlan(start: Cube, plan: readonly string[], id = 0) {
    this.plan = plan;
    this.id = id;
    this.held = [start];
    for (const m of plan) this.held.push(turn(this.held.at(-1)!, m));
    this.states = this.held.map(upright);
    this.i = 0;
    this.wrong = [];
    this.half = false;
    this.cube = this.states[0]!;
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

  /** A turn outside the plan, seen by someone else. */
  miss(move: string) {
    this.half = false;
    this.add(move);
    this.cube = upright(turn(this.cube, move));
    this.guess();
  }

  private add(move: string) {
    const last = this.wrong.at(-1);
    // Two turns of one side are a single mistake to undo.
    this.wrong =
      last?.[0] === move[0]
        ? [...this.wrong.slice(0, -1), join(last!, move)]
        : [...this.wrong, move];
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
      // Only the whole cube was turned: it looks the same.
      if (cube.every((s, i) => s === this.states[n - 1]?.[i])) {
        if (k > 0) continue;
      }
      list.push({
        cube,
        done: n,
        extra: null,
        prior: k === 1 ? 2 : k < 0 ? -2 : Math.max(-4, 1 - k),
      });
    }
    const next = this.plan[this.i];
    const known = new Set(list.map((g) => g.cube.join()));
    for (const m of [...TURNS, ...SLICES]) {
      const cube = upright(turn(this.cube, m));
      if (known.has(cube.join())) continue;
      // Half of U2 is no mistake.
      const part =
        next !== undefined &&
        !this.wrong.length &&
        amount(next) === 2 &&
        this.called(m)[0] === next[0];
      list.push({ cube, done: null, extra: m, prior: part ? 0 : -3 });
    }
    for (const whole of ["y", "y'", "y2"])
      list.push({
        cube: turn(this.cube, whole),
        done: now.done,
        extra: null,
        prior: -3,
        whole,
      });
    this.guesses = list;
    this.evidence = list.map(() => 0);
    this.leader = 0;
    this.led = 0;
    this.stray = 0;
  }

  /** How the solver would call a turn, from the way the plan has them holding the cube. */
  called(move: string): string {
    const now = this.held[this.i]!;
    const face = LETTERS.find((f) => centerAt(now, f) === move[0]);
    return face ? face + move.slice(1) : move;
  }

  /** The first move further on in the plan, `most` at most, after which the cube fits, if any. */
  find(fits: (cube: Cube) => boolean, most = Infinity): number | null {
    if (this.wrong.length) return null;
    const end = Math.min(this.states.length, this.i + 1 + most);
    for (let n = this.i + 1; n < end; n++) if (fits(this.states[n]!)) return n;
    return null;
  }

  /** The cube held as the plan says it is by now. */
  get hold(): Cube {
    return this.held[this.i]!;
  }

  /** The cube as last read. */
  get now(): Cube {
    return this.cube;
  }

  /** Moves of the plan done. */
  get done(): number {
    return this.i;
  }

  get progress(): Omit<Progress, "quality"> {
    return {
      done: this.i,
      wrong: this.wrong,
      half: this.half,
      locked: this.tracker.locked,
    };
  }

  read(
    img: Frame,
    hint?: Hint | null,
  ): { reading: Reading; events: FollowEvent[] } {
    const { tracker } = this;
    const deep = this.poor > 8 && Boolean(hint);
    // Held, but on what it is not: let go and look again for any turn from any corner.
    if (deep && this.poor % 9 === 0) tracker.locked = false;
    const reading = tracker.read(
      img,
      // The ones turned as a whole go last.
      this.guesses.flatMap((g) => (deep && g.whole ? [] : [g.cube])),
      hint,
      deep,
    );
    if (tracker.locked && reading.quality > SURE) this.poor = 0;
    else if (hint) this.poor++;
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
      this.evidence[k] = 0.55 * this.evidence[k]! + (reading.scores[k] ?? -99);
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
    const g = this.guesses[top]!;
    if (
      g.whole &&
      this.led >= ROUND.frames &&
      total[top]! - total[0]! > ROUND.lead
    ) {
      tracker.goRound(this.cube, g.cube);
      this.guess();
      return { reading, events: [] };
    }
    if (top === 0 || g.whole) {
      // Still and sure: a good moment to learn this light.
      if (!g.whole && reading.quality > 0.7 && ++this.calm % 5 === 0)
        tracker.adapt(img, this.cube);
      return { reading, events: [] };
    }
    this.calm = 0;
    const need = g.done === null ? OFF : PLAN;
    const second = Math.max(
      ...total.filter(
        (_, k) =>
          k !== top && !sameLook(tracker, this.guesses[k]!.cube, g.cube),
      ),
    );
    if (this.led < need.frames || total[top]! - second < need.lead)
      return { reading, events: [] };
    // What nobody expected, or is far on, has to explain nearly all that is seen, not only better than the rest.
    const near = g.done !== null && g.done <= this.i + 3;
    if (!near && (reading.quality < SURE || this.led < OFF.frames))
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
        this.called(g.extra!)[0] === next[0];
      this.half = part;
      if (!part) {
        this.add(g.extra!);
        events.push({ type: "wrong", move: this.called(g.extra!) });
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
