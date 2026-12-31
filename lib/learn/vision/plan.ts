import {
  at,
  LETTERS,
  letterAt,
  NORMAL,
  rotate,
  STICKERS,
  turn,
  type Cube,
} from "../cube";
import type { Fit } from "./fit";
import { SEEN } from "./pose";

/** For each quarter the cube may be turned round, which position of the solver's cube is in each place in view. */
export const FROM = [0, 1, 2, 3].map((k) =>
  SEEN.map((i) => {
    const { p, n } = STICKERS[i]!;
    const to = rotate(n, 1, k);
    return at(
      rotate(p, 1, k),
      LETTERS.find((l) => NORMAL[l].every((v, a) => v === to[a]))!,
    );
  }),
);

/** What is seen of a cube from each side it may be held by. */
export const looksOf = (cube: Cube): Uint8Array[] => {
  const colors = cube.map((_, i) => LETTERS.indexOf(letterAt(cube, i)));
  return FROM.map((from) => Uint8Array.from(from, (spot) => colors[spot]!));
};

/** How much better the cube after another move has to explain what is seen, and in how many pictures. */
const LEAD = 5;
const FRAMES = 2;
/** Moves ahead it may be: fast hands do several between two good looks. */
const AHEAD = 6;

/**
 * Follows a list of moves known beforehand. It does not try to see the turns, which are a blur: it asks which
 * of the next cubes of the list is the one in the picture, whichever side is towards the camera.
 */
export class Plan {
  private states: Cube[] = [];
  private looks: Uint8Array[][] = [];
  private evidence: number[] = [];
  private lead = 0;
  private led = 0;
  done = 0;
  /** The quarter the cube is turned round, as last seen. */
  round = 0;

  constructor(
    readonly id: number,
    start: Cube,
    readonly moves: readonly string[],
  ) {
    this.states = [start];
    for (const m of moves) this.states.push(turn(this.states.at(-1)!, m));
    this.looks = this.states.map(looksOf);
    this.jump(0);
  }

  /** The cube as it is now, held as the solver holds it. */
  get now(): Cube {
    return this.states[this.done]!;
  }
  /** The cube after each move. */
  get all(): readonly Cube[] {
    return this.states;
  }

  /** Half way in the algorithm: the turns of the top before and after it can be done in any way. */
  get busy(): boolean {
    const turned = (moves: readonly string[]) =>
      moves.some((m) => m[0] !== "U");
    return (
      turned(this.moves.slice(0, this.done)) &&
      turned(this.moves.slice(this.done))
    );
  }

  jump(done: number) {
    this.done = Math.max(0, Math.min(this.moves.length, done));
    this.evidence = this.states.map(() => 0);
    this.led = 0;
  }

  /** How well a look explains a picture, and from which side. */
  private match(logs: Float32Array, n: number): [number, number] {
    let best = -Infinity;
    let round = 0;
    for (let k = 0; k < 4; k++) {
      const look = this.looks[n]![k]!;
      let v = 0;
      for (let s = 0; s < 27; s++) v += logs[s * 6 + look[s]!]!;
      if (k === this.round) v += 1;
      if (v > best) [best, round] = [v, k];
    }
    return [best, round];
  }

  /**
   * The first cube of the list from the one now that shows all that is seen without doubt, if any. `slack` is the
   * part of it that may be wrong.
   */
  explains(fit: Fit, slack = 1 / 8): number | null {
    const clear = clearOf(fit);
    if (clear.length < 8) return null;
    const end = Math.min(this.states.length - 1, this.done + AHEAD);
    for (let n = this.done; n <= end; n++)
      for (const look of this.looks[n]!)
        if (off(clear, look) <= clear.length * slack) return n;
    return null;
  }

  /** How many of the stickers seen without doubt are another colour in the cube of the list that has the fewest. */
  misses(fit: Fit): number {
    const clear = clearOf(fit);
    const end = this.done + AHEAD + 1;
    return Math.min(
      ...this.looks.slice(this.done, end).map((l) => least(clear, l)),
    );
  }

  /**
   * Looks at a picture; the moves done since the last one, in order. With `only`, it can be no other of the
   * cubes of the list than those.
   */
  read(fit: Fit, only: (cube: Cube) => boolean = () => true): string[] {
    const logs = new Float32Array(27 * 6);
    const clear = clearOf(fit);
    for (let s = 0; s < 27; s++) {
      const o = fit.odds.subarray(s * 6, s * 6 + 6);
      const most = Math.max(...o);
      if (most < 0.35) continue;
      let sum = 0;
      for (const v of o) sum += v ** 3 + 0.02;
      for (let c = 0; c < 6; c++)
        logs[s * 6 + c] = most * Math.log(((o[c]! ** 3 + 0.02) / sum) * 5);
    }
    const end = Math.min(this.states.length - 1, this.done + AHEAD);
    let top = this.done;
    const rounds = new Map<number, number>();
    const near = [];
    for (let n = Math.max(0, this.done - 1); n <= end; n++)
      if (n === this.done || only(this.states[n]!)) near.push(n);
      else this.evidence[n] = 0;
    for (const n of near) {
      const [v, round] = this.match(logs, n);
      rounds.set(n, round);
      this.evidence[n] = 0.6 * this.evidence[n]! + v;
    }
    const prior = (n: number) =>
      n === this.done ? 0 : n < this.done ? -4 : -0.7 * (n - this.done - 1);
    for (const n of near)
      if (
        this.evidence[n]! + prior(n) >
        this.evidence[top]! + prior(top) + 0.01
      )
        top = n;
    if (top === this.done) {
      this.led = 0;
      this.round = rounds.get(top)!;
      return [];
    }
    this.led = top === this.lead ? this.led + 1 : 1;
    this.lead = top;
    // What is seen without doubt has to be so in the new cube, and not in the old one.
    const wrong = (n: number) => off(clear, this.looks[n]![rounds.get(n)!]!);
    if (
      this.led < FRAMES ||
      this.evidence[top]! - this.evidence[this.done]! < LEAD ||
      clear.length < 6 ||
      wrong(top) > clear.length / 7 ||
      wrong(this.done) < wrong(top) + 2
    )
      return [];
    const moves = top > this.done ? this.moves.slice(this.done, top) : [];
    this.round = rounds.get(top)!;
    this.jump(top);
    return moves;
  }
}

/** A place in view and the colour seen there. */
export type Clear = readonly [place: number, color: number];

/** The stickers seen without doubt and their colour. */
export function clearOf(fit: Fit): Clear[] {
  const out: Clear[] = [];
  for (let s = 0; s < 27; s++) {
    const o = fit.odds.subarray(s * 6, s * 6 + 6);
    const most = Math.max(...o);
    if (most > 0.6) out.push([s, o.indexOf(most)]);
  }
  return out;
}

const RED = LETTERS.indexOf("R");
const ORANGE = LETTERS.indexOf("L");
/** How many of them are another colour. In the shade red and orange are nearly the same. */
export const off = (clear: readonly Clear[], look: Uint8Array): number =>
  clear.reduce((sum, [s, c]) => {
    const is = look[s]!;
    if (is === c) return sum;
    const close = (is === RED && c === ORANGE) || (is === ORANGE && c === RED);
    return sum + (close ? 0.5 : 1);
  }, 0);

/** How many are another colour, from the side that explains them best. */
export const least = (
  clear: readonly Clear[],
  looks: readonly Uint8Array[],
): number => Math.min(...looks.map((l) => off(clear, l)));
