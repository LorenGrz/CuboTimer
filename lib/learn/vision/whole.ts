import {
  at,
  LETTERS,
  letterAt,
  NORMAL,
  rotate,
  SOLVED,
  STICKERS,
  type Cube,
  type Vec,
} from "../cube";
import type { Fit } from "./fit";
import { SEEN } from "./pose";
import { AROUND } from "./top";

const N = STICKERS.length;
const YELLOW = LETTERS.indexOf("U");
const RING = AROUND.map((f) => LETTERS.indexOf(f));

/** For each side in front, which sticker of the cube is in each of the 27 places in view. */
const HELD = AROUND.map((_, k) =>
  SEEN.map((i) => {
    const { p, n } = STICKERS[i]!;
    const to = rotate(n, 1, 4 - k);
    return at(
      rotate(p, 1, 4 - k),
      LETTERS.find((l) => NORMAL[l].every((v, a) => v === to[a]))!,
    );
  }),
);
const middle = (axis: 0 | 1 | 2) =>
  SEEN.findIndex((i) => {
    const { p, n } = STICKERS[i]!;
    return n[axis] === 1 && p.every((v, k) => (k === axis ? v === 1 : v === 0));
  });
const [RIGHT, TOP, FRONT] = [middle(0), middle(1), middle(2)];

/** The places of the pieces, each with its stickers clockwise from outside; the first one is of the top or bottom. */
type Place = readonly number[];
const cubies = (count: number): Place[] => {
  const by = new Map<string, number[]>();
  STICKERS.forEach((s, i) => {
    const key = s.p.join();
    by.set(key, [...(by.get(key) ?? []), i]);
  });
  return [...by.values()]
    .filter((l) => l.length === count)
    .map((l) => {
      const up = l.findIndex((i) => STICKERS[i]!.n[1]);
      const first = up === -1 ? l.findIndex((i) => STICKERS[i]!.n[2]) : up;
      const list = [...l.slice(first), ...l.slice(0, first)];
      if (list.length === 3) {
        const [a, b, c] = list.map((i) => STICKERS[i]!.n) as [Vec, Vec, Vec];
        const det =
          a[0] * (b[1] * c[2] - b[2] * c[1]) -
          a[1] * (b[0] * c[2] - b[2] * c[0]) +
          a[2] * (b[0] * c[1] - b[1] * c[0]);
        if (det < 0) list.splice(1, 2, list[2]!, list[1]!);
      }
      return list;
    });
};
const CORNERS = cubies(3);
/** The edges but the four of the cross, which are in their place. */
const EDGES = cubies(2).filter((l) => STICKERS[l[0]!]!.p[1] !== -1);
/** The side stickers of the cross. */
const CROSS = STICKERS.flatMap((s, i) =>
  s.p[1] === -1 && s.n[1] === 0 && s.p.filter((v) => v === 0).length === 1
    ? [i]
    : [],
);

const ROUND = STICKERS.flatMap((s, i) => (s.f === "D" ? [] : [i]));
const LOWER = STICKERS.flatMap((s, i) =>
  s.p[1] < 1 && s.n[1] === 0 ? [i] : [],
);
const own = (spot: number) => LETTERS.indexOf(STICKERS[spot]!.f);
/** How clear a sticker out of its place has to be. */
const APART = 4;

/** How sure each piece has to be over any other way. */
const LEAD = 3;
const LEAST = 4;

type Match = { value: number; piece: number[]; turn: number[] };

/** The best way to put eight pieces in eight places, each once. `ban` forbids one choice. */
function assign(
  gain: readonly number[][],
  best: readonly number[][],
  ban?: [number, number],
): Match {
  const n = gain.length;
  const full = 1 << n;
  const value = new Float64Array(full).fill(-Infinity);
  const from = new Int8Array(full);
  value[0] = 0;
  for (let mask = 0; mask < full - 1; mask++) {
    if (value[mask] === -Infinity) continue;
    let place = 0;
    for (let m = mask; m; m &= m - 1) place++;
    for (let p = 0; p < n; p++) {
      if (mask & (1 << p) || (ban?.[0] === place && ban[1] === p)) continue;
      const v = value[mask]! + gain[place]![p]!;
      const to = mask | (1 << p);
      if (v > value[to]!) {
        value[to] = v;
        from[to] = p;
      }
    }
  }
  const piece = new Array<number>(n);
  for (let mask = full - 1, place = n - 1; place >= 0; place--) {
    piece[place] = from[mask]!;
    mask &= ~(1 << from[mask]!);
  }
  return {
    value: value[full - 1]!,
    piece,
    turn: piece.map((p, i) => best[i]![p]!),
  };
}

/**
 * Reads a cube with the cross done, held with yellow up, as it is turned round: the top and the four sides are
 * enough, since the three colours of a corner say which way its white looks. Several pictures add up, so a finger in
 * one is seen in the next.
 */
export class WholeReader {
  private long = new Float32Array(N * 6);
  private recent = new Float32Array(N * 6);
  private bad = 0;
  count = 0;

  forget() {
    this.long.fill(0);
    this.recent.fill(0);
    this.count = 0;
    this.bad = 0;
  }

  /** The side in front, from the centres; null if they do not say. */
  front({ odds }: Fit): number | null {
    const best = (s: number, among: readonly number[]) => {
      let [top, most, next] = [-1, 0, 0];
      for (const c of among) {
        const v = odds[s * 6 + c]!;
        if (v > most) [top, most, next] = [c, v, most];
        else next = Math.max(next, v);
      }
      return most > 0.5 && most - next > 0.12 ? top : null;
    };
    const all = [0, 1, 2, 3, 4, 5];
    const [top, front, right] = [TOP, FRONT, RIGHT].map((s) => best(s, all));
    // Seen or not, what is up has to be yellow.
    const seen = Math.max(...odds.subarray(TOP * 6, TOP * 6 + 6)) > 0.3;
    if (seen && top !== YELLOW) return null;
    const [f, r] = [RING.indexOf(front ?? -1), RING.indexOf(right ?? -1)];
    if (f !== -1 && r !== -1) return r === (f + 1) % 4 ? f : null;
    if (f !== -1) return right === null ? f : null;
    if (r !== -1) return front === null ? (r + 3) % 4 : null;
    return null;
  }

  add(fit: Fit, front: number) {
    const now = new Float32Array(N * 6);
    for (let s = 0; s < 27; s++) {
      const o = fit.odds.subarray(s * 6, s * 6 + 6);
      const most = Math.max(...o);
      if (most < 0.4) continue;
      let sum = 0;
      for (const v of o) sum += v ** 3 + 0.02;
      const spot = HELD[front]![s]!;
      for (let c = 0; c < 6; c++)
        now[spot * 6 + c] = most * Math.log(((o[c]! ** 3 + 0.02) / sum) * 5);
    }
    this.count++;
    for (let i = 0; i < now.length; i++) {
      this.recent[i] = 0.7 * this.recent[i]! + now[i]!;
      this.long[i] = Math.max(-30, 0.99 * this.long[i]! + now[i]!);
    }
    // Something was turned: what was seen before is of another cube.
    let off = 0;
    for (let s = 0; s < N; s++) {
      const [a, b] = [this.long, this.recent].map((e) => {
        const part = e.subarray(s * 6, s * 6 + 6);
        const top = Math.max(...part);
        return { top, c: part.indexOf(top) };
      }) as [{ top: number; c: number }, { top: number; c: number }];
      if (a.top > 2 && b.top > 2 && a.c !== b.c) off++;
    }
    this.bad = off > 1 ? this.bad + 1 : 0;
    if (this.bad > 2) {
      this.long.set(this.recent);
      this.count = 1;
      this.bad = 0;
    }
  }

  /** Whether the cross looks done: how many of its four sides were seen to be right, or -1 if one is not. */
  get cross(): number {
    let good = 0;
    for (const spot of CROSS) {
      const e = this.long.subarray(spot * 6, spot * 6 + 6);
      const mine = e[own(spot)]!;
      const most = Math.max(...e);
      if (most < 1.5) continue;
      if (mine < most) return -1;
      good++;
    }
    return good;
  }

  /** How much of the top and the four sides was seen, from 0 to 1. */
  get part(): number {
    const seen = ROUND.filter(
      (spot) => Math.max(...this.long.subarray(spot * 6, spot * 6 + 6)) > 1.5,
    );
    return seen.length / ROUND.length;
  }

  /** Whether a sticker of the two lower rows of a side was seen to be of another colour: the pairs are not done. */
  get apart(): boolean {
    return LOWER.some((spot) => {
      const e = this.long.subarray(spot * 6, spot * 6 + 6);
      return Math.max(...e) - Math.max(0, e[own(spot)]!) > APART;
    });
  }

  /** The cube, once nothing else fits what was seen. */
  get cube(): Cube | null {
    if (this.count < 4 * LEAST || this.cross < 3) return null;
    const cube = SOLVED.slice();
    let twist = 0;
    let flip = 0;
    let odd = false;
    for (const places of [CORNERS, EDGES]) {
      const turns = places[0]!.length;
      const best: number[][] = [];
      const gain: number[][] = [];
      const next: number[][] = [];
      for (const spots of places) {
        const row = places.map((from) =>
          Array.from({ length: turns }, (_, t) =>
            spots.reduce(
              (sum, spot, i) =>
                sum +
                this.long[
                  spot * 6 +
                    LETTERS.indexOf(STICKERS[from[(i + t) % turns]!]!.f)
                ]!,
              0,
            ),
          ),
        );
        best.push(row.map((l) => l.indexOf(Math.max(...l))));
        gain.push(row.map((l) => Math.max(...l)));
        next.push(row.map((l) => l.toSorted((a, b) => b - a)[1]!));
      }
      const match = assign(gain, best);
      for (let i = 0; i < places.length; i++) {
        const p = match.piece[i]!;
        // Turned in its place, or another piece there.
        if (gain[i]![p]! - next[i]![p]! < LEAD) return null;
        if (match.value - assign(gain, best, [i, p]).value < LEAD) return null;
        const from = places[p]!;
        const t = match.turn[i]!;
        places[i]!.forEach((spot, k) => {
          cube[spot] = from[(k + t) % turns]!;
        });
        if (turns === 3) twist += t;
        else flip += t;
        for (let j = 0; j < i; j++) if (match.piece[j]! > p) odd = !odd;
      }
    }
    // No cube comes to that by turning it.
    if (twist % 3 || flip % 2 || odd) return null;
    return cube;
  }

  /** Whether what was seen lately says it is another cube. */
  fits(cube: Cube): boolean {
    let off = 0;
    for (let s = 0; s < N; s++) {
      const e = this.recent.subarray(s * 6, s * 6 + 6);
      const mine = e[LETTERS.indexOf(letterAt(cube, s))]!;
      if (Math.max(...e) - mine > 4) off++;
    }
    return off < 2;
  }
}
