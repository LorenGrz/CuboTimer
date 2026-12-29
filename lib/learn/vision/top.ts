import {
  at,
  isOriented,
  letterAt,
  LETTERS,
  NORMAL,
  rotate,
  run,
  STICKERS,
  type Cube,
} from "../cube";
import { arrange, build, CORNERS, EDGES, type Option } from "../lastlayer";
import { topCases } from "../solve";
import type { Fit } from "./fit";
import { SEEN } from "./pose";

/** The sides going round, each to the right of the one before. */
export const AROUND = ["F", "R", "B", "L"] as const;
const YELLOW = LETTERS.indexOf("U");
const WHITE = LETTERS.indexOf("D");

/** For each side in front, which sticker of the cube is in each of the 27 places in view. */
const HELD = AROUND.map((_, k) =>
  SEEN.map((i) => {
    const { p, n } = STICKERS[i]!;
    const to = rotate(n, 1, 4 - k);
    const f = LETTERS.find((l) => NORMAL[l].every((v, a) => v === to[a]))!;
    return at(rotate(p, 1, 4 - k), f);
  }),
);
const RIGHT = SEEN.map((i) => STICKERS[i]!.n[0] === 1);
/** The lower two rows of the sides in view. */
const LOWER = SEEN.map((i) => STICKERS[i]!.n[1] === 0 && STICKERS[i]!.p[1] < 1);
const TOP = SEEN.map((i) => STICKERS[i]!.n[1] === 1);
const CENTRE = SEEN.map(
  (i) => STICKERS[i]!.n[1] === 1 && !STICKERS[i]!.p[0] && !STICKERS[i]!.p[2],
);

/** What a picture says of the top layer: for each sticker of the cube, how much each colour is favoured. */
type Evidence = Float32Array;
const SIZE = STICKERS.length * 6;

type Scored = { score: number; corners: Option; edges: Option };

const same = (a: Option, b: Option) =>
  a.turns.every((t, i) => t === b.turns[i]);

/** How sure one case has to be over the next to say it. */
const LEAD = 3;
/** And how many pictures it takes. */
const LEAST = 3;
/** How much of a picture may be left without an explanation: about a sticker. */
const ODD = 4;
/** A fit worse than this is not a cube. */
const CUBE = 0.55;
/** And one better than this surely is one. */
const SURE = 0.68;

export type Belief = {
  /** The likeliest cube. */
  cube: Cube;
  /** There is no other case it can be. */
  sure: boolean;
  /** Where the yellows are is sure, though not which case it is. */
  yellow: boolean;
  /** Not only the case: every sticker of the cube is known. */
  whole: boolean;
  /** One cube for each case it can be, the likeliest first. */
  options: Cube[];
};

/**
 * Reads the last layer of a cube with the cross and the pairs done, held any way with yellow up, adding up what
 * several pictures say: a finger hides a sticker in one and not in the next. The two lower rows of the sides say
 * which side is in front, and that the pairs are done. What is under the fingers or behind is worked out: only
 * some ways to put the eight pieces exist.
 */
export class TopReader {
  private corners = arrange(CORNERS, new Map());
  private edges = arrange(EDGES, new Map());
  private long: Evidence = new Float32Array(SIZE);
  private recent: Evidence = new Float32Array(SIZE);
  /** What the pictures that do not agree say. */
  private fresh: Evidence = new Float32Array(SIZE);
  private bad = 0;
  /** Pictures that counted. */
  count = 0;
  /** The last cube known whole. */
  private last: Cube | null = null;

  forget() {
    this.last = null;
    this.long.fill(0);
    this.recent.fill(0);
    this.fresh.fill(0);
    this.count = 0;
    this.bad = 0;
  }

  /** Starts from a cube known whole: what is seen from now on says whether it is still that one. */
  know(cube: Cube) {
    this.forget();
    for (const spots of [...CORNERS, ...EDGES])
      for (const spot of spots)
        this.long[spot * 6 + LETTERS.indexOf(letterAt(cube, spot))] = 6;
    this.count = 2 * LEAST;
    this.last = cube;
  }

  /** The side in front if the two lower rows of what is seen are done; null if it cannot tell, "mixed" if they are not. */
  front({ odds, score }: Fit): number | "mixed" | null {
    if (score < CUBE) return null;
    let off = false;
    let best = -1;
    let most = 0;
    let next = 0;
    for (let k = 0; k < 4; k++) {
      const [f, r] = [k, (k + 1) % 4].map((i) => LETTERS.indexOf(AROUND[i]!));
      let [good, wrong, sum] = [0, 0, 0];
      for (let s = 0; s < 27; s++) {
        if (!LOWER[s]) continue;
        const c = (RIGHT[s] ? r : f)!;
        const mine = odds[s * 6 + c]!;
        let other = 0;
        for (let o = 0; o < 6; o++)
          if (o !== c && o !== WHITE) other = Math.max(other, odds[s * 6 + o]!);
        sum += mine ** 2;
        if (mine > 0.45 && mine >= other - 0.15) good++;
        else if (other > 0.65 && other - mine > 0.25) wrong++;
      }
      if (sum > most) next = most;
      else next = Math.max(next, sum);
      if (sum <= most) continue;
      most = sum;
      best = wrong < 2 && good > 2 ? k : -1;
      off = wrong > 3;
    }
    if (off && score > SURE) return "mixed";
    if (most < 1.15 * next) return null;
    if (best < 0) return null;
    const c = CENTRE.indexOf(true) * 6;
    const seen = Math.max(...odds.slice(c, c + 6));
    // Seen from the front there is no top to see.
    return seen < 0.3 || odds[c + YELLOW]! > 0.8 * seen ? best : null;
  }

  /**
   * Takes a picture into account, with that side in front. False if no last layer looks like that: laid a row
   * off, its pieces would have the same colour twice.
   */
  add(fit: Fit, front: number): boolean {
    if (this.white(fit)) return false;
    const now = new Float32Array(SIZE);
    for (let s = 0; s < 27; s++) {
      if (LOWER[s] || CENTRE[s]) continue;
      const o = fit.odds.slice(s * 6, s * 6 + 6);
      // There is no white up there: it is a glare on yellow.
      if (TOP[s]) o[YELLOW] = Math.max(o[YELLOW]!, 0.8 * o[WHITE]!);
      o[WHITE] = 0;
      const most = Math.max(...o);
      if (most < 0.3) continue;
      const sum = o.reduce((a, v) => a + v ** 3 + 0.02, 0);
      const spot = HELD[front]![s]!;
      for (let c = 0; c < 6; c++)
        now[spot * 6 + c] =
          Math.min(1, most * 1.3) * Math.log(((o[c]! ** 3 + 0.02) / sum) * 5);
    }
    let most = 0;
    for (let i = 0; i < SIZE; i += 6)
      most += Math.max(0, ...now.subarray(i, i + 6));
    if (most - this.rank(now)[0]!.score > ODD) return false;
    this.count++;
    for (let i = 0; i < SIZE; i++) {
      this.recent[i] = 0.7 * this.recent[i]! + now[i]!;
      this.long[i] = 0.96 * this.long[i]! + now[i]!;
    }
    // If the last pictures say something else, the top was turned.
    if (this.fits(this.cubeOf(this.long))) {
      this.bad = 0;
      this.fresh.fill(0);
    } else {
      for (let i = 0; i < SIZE; i++) this.fresh[i]! += now[i]!;
      if (++this.bad > 2) {
        this.long.set(this.fresh);
        this.recent.set(this.fresh);
        this.count = this.bad;
        this.bad = 0;
        this.fresh.fill(0);
      }
    }
    // Only the top turned: what was known of the other sides still is, some quarters further on.
    if (this.count < 1.5 * LEAST && this.last) {
      const { last } = this;
      const ways = [0, 1, 2, 3].filter((k) => this.fits(this.turned(last, k)));
      if (ways.length === 1 && this.count >= LEAST)
        this.know(this.turned(last, ways[0]!));
    }
    return true;
  }

  /** Whether there is a white sticker in the top layer: then the pairs are not done. */
  private white({ odds }: Fit): boolean {
    let [glare, yellow] = [0, 0];
    for (let s = 0; s < 27; s++) {
      if (LOWER[s] || CENTRE[s]) continue;
      const [u, d] = [odds[s * 6 + YELLOW]!, odds[s * 6 + WHITE]!];
      if (TOP[s] && u > 0.6) yellow++;
      if (d < 0.75 || d - u < 0.3) continue;
      if (!TOP[s]) return true;
      glare++;
    }
    // On a top nearly all yellow it is the light.
    return glare > 0 && yellow + glare < 7;
  }

  private cubeOf(e: Evidence): Cube {
    const [s] = this.rank(e);
    return build(s!.corners, s!.edges);
  }

  /** The cube after some quarters of the top. */
  private turned(cube: Cube, k: number): Cube {
    return run(cube, [["", "U", "U2", "U'"][k]!].filter(Boolean));
  }

  /** Whether nothing seen lately says that it is not this cube. */
  fits(cube: Cube): boolean {
    let off = 0;
    for (const spots of [...CORNERS, ...EDGES])
      for (const spot of spots) {
        const e = this.recent.subarray(spot * 6, spot * 6 + 6);
        const mine = e[LETTERS.indexOf(letterAt(cube, spot))]!;
        if (Math.max(...e) - mine > 4) off++;
      }
    return off === 0;
  }

  private part(e: Evidence, places: readonly number[][], o: Option): number {
    let sum = 0;
    for (let p = 0; p < 4; p++) {
      const spots = places[p]!;
      const from = places[o.order[p]!]!;
      for (let i = 0; i < spots.length; i++)
        sum +=
          e[
            spots[i]! * 6 +
              LETTERS.indexOf(
                STICKERS[from[(i + o.turns[p]!) % spots.length]!]!.f,
              )
          ]!;
    }
    return sum;
  }

  private value(e: Evidence, s: Scored): number {
    return this.part(e, CORNERS, s.corners) + this.part(e, EDGES, s.edges);
  }

  /** The best cube for each way the yellows can be, best first. */
  private rank(e: Evidence): Scored[] {
    const best = (list: readonly Option[], places: readonly number[][]) => {
      const out = new Map<string, { o: Option; v: number }[]>();
      for (const o of list) {
        const v = this.part(e, places, o);
        const key = o.turns.join("");
        const two = out.get(key) ?? out.set(key, []).get(key)!;
        const k = o.odd ? 1 : 0;
        if (!two[k] || two[k].v < v) two[k] = { o, v };
      }
      return [...out.values()];
    };
    const [cs, es] = [best(this.corners, CORNERS), best(this.edges, EDGES)];
    return cs
      .flatMap((c) =>
        es.map((d) => {
          const k = c[0]!.v + d[0]!.v > c[1]!.v + d[1]!.v ? 0 : 1;
          return {
            score: c[k]!.v + d[k]!.v,
            corners: c[k]!.o,
            edges: d[k]!.o,
          };
        }),
      )
      .sort((a, b) => b.score - a.score);
  }

  /** Every way to place the pieces with the yellows as in `like`, the likeliest first. */
  private places(like: Scored): Scored[] {
    const cs = this.corners.filter((o) => same(o, like.corners));
    const es = this.edges
      .filter((o) => same(o, like.edges))
      .map((o) => ({ o, v: this.part(this.long, EDGES, o) }));
    return cs
      .flatMap((corners) => {
        const v = this.part(this.long, CORNERS, corners);
        return es.flatMap((e) =>
          corners.odd === e.o.odd
            ? [{ corners, edges: e.o, score: v + e.v }]
            : [],
        );
      })
      .sort((a, b) => b.score - a.score);
  }

  /** What it believes, or null if it has seen nothing. */
  get belief(): Belief | null {
    const b = this.believe();
    if (b?.sure && b.whole) this.last = b.cube;
    return b;
  }

  /** Whether it was seen for long enough, and the top itself: from the sides alone too much is possible. */
  private get enough(): boolean {
    const top = [...CORNERS, ...EDGES].map(([spot]) =>
      Math.max(...this.long.subarray(spot! * 6, spot! * 6 + 6)),
    );
    return this.count >= LEAST && top.filter((v) => v > 1.5).length > 6;
  }

  private believe(): Belief | null {
    if (!this.count) return null;
    const { enough } = this;
    const list = this.rank(this.long);
    const [first] = list;
    const cube = build(first!.corners, first!.edges);
    if (!isOriented(cube)) {
      const near = list.filter((s) => first!.score - s.score < LEAD);
      const [a, b] = this.places(first!);
      return {
        cube,
        sure: near.length === 1 && enough,
        yellow: near.length === 1 && enough,
        whole: a!.score - (b?.score ?? 0) >= LEAD,
        options: near.map((s) => build(s.corners, s.edges)),
      };
    }
    // All yellow: which one it is depends on where each piece is.
    const all = this.places(first!);
    const options = new Map<string, Cube>();
    for (const s of all) {
      if (all[0]!.score - s.score >= LEAD) break;
      const other = build(s.corners, s.edges);
      const [t] = topCases(other);
      const key = t ? `${t.step.case?.id}${t.start.join()}` : "done";
      if (!options.has(key)) options.set(key, other);
      if (options.size > 5) break;
    }
    // Yellows still in doubt count too.
    const doubt = list
      .slice(1)
      .filter((s) => first!.score - s.score < LEAD)
      .map((s) => build(s.corners, s.edges));
    return {
      cube: [...options.values()][0]!,
      sure: options.size === 1 && !doubt.length && enough,
      yellow: !doubt.length && enough,
      whole: options.size === 1 && !doubt.length,
      options: [...options.values(), ...doubt],
    };
  }
}
