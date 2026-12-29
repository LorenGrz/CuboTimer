import { LETTERS, type Letter } from "../cube";
import type { Faces } from "../facelets";
import { DEFAULT_REFS, distance2, type Lab, type Refs } from "./color";
import type { Found } from "./find";

/** The nine colours of one side, as the camera sees them, rows from the top. */
export type Side = Lab[];

/** Frames in a row a side has to look the same to count, and more if not all its squares stood out. */
const STEADY = 4;
const DOUBT = 25;
/** Readings that count in the average of a side: enough to be calm, few enough to follow the light. */
const MEMORY = 12;

const alike = (a: Lab, b: Lab) => distance2(a, b) < 18 ** 2;
const quarter = (s: Side): Side =>
  [6, 3, 0, 7, 4, 1, 8, 5, 2].map((i) => s[i]!);

type Known = { side: Side; n: number };

/**
 * The sides read so far. It never stops reading: a side in view keeps being averaged with what was known,
 * and one that was read wrong is replaced as soon as it looks different for a moment.
 */
export class Sides {
  private known: Known[] = [];
  private last: { side: Side; x: number; y: number } | null = null;
  private n = 0;
  private blank = 0;

  /** How sure it is of the side in view, 0 to 1. */
  progress = 0;

  get list(): Side[] {
    return this.known.map((k) => k.side);
  }

  /** Reads what is in the picture. Says which side it was, and whether it is new or was put right. */
  push(found: Found | null): { index: number; fresh: boolean } | null {
    if (!found) {
      // A frame or two without it is a blur, not another side.
      if (++this.blank > 4) this.forget();
      return null;
    }
    this.blank = 0;
    const side = found.cells.map((c) => c.color);
    const { x, y } = found.cells[4]!.at;
    const step = Math.hypot(found.right.x, found.right.y);
    const same =
      this.last !== null &&
      Math.hypot(x - this.last.x, y - this.last.y) < 0.6 * step &&
      side.every((l, i) => alike(l, this.last!.side[i]!));
    this.n = same ? this.n + 1 : 1;
    this.last = { side, x, y };
    const need = found.seen > 8 ? STEADY : DOUBT;
    this.progress = Math.min(1, this.n / need);
    if (this.n < need) return null;

    // A side is known by its nine colours, held whichever way.
    let best = { index: -1, side, hits: -1 };
    this.known.forEach((k, index) => {
      let turned = side;
      for (let r = 0; r < 4; r++) {
        const hits = turned.filter((l, i) => alike(l, k.side[i]!)).length;
        if (hits > best.hits) best = { index, side: turned, hits };
        turned = quarter(turned);
      }
    });
    if (best.hits < 7) {
      // New, or one that was read wrong before: then its centre is the same, or most of it is.
      const wrong =
        best.hits > 4
          ? best.index
          : this.known.findIndex(
              (k) => distance2(k.side[4]!, side[4]!) < 7 ** 2,
            );
      if (wrong === -1 && this.known.length < 6) {
        this.known.push({ side, n: 1 });
        return { index: this.known.length - 1, fresh: true };
      }
      // Seen for long enough, it takes the place of the wrong one, or of the one seen least.
      if (this.n < 3 * STEADY) return null;
      const index =
        wrong !== -1
          ? wrong
          : this.known.reduce((a, k, i) => (k.n < this.known[a]!.n ? i : a), 0);
      this.known[index] = { side, n: 1 };
      return { index, fresh: true };
    }
    const { index } = best;
    const old = this.known[index]!;
    const n = Math.min(MEMORY, old.n + 1);
    this.known[index] = {
      n,
      side: old.side.map(
        (l, i) =>
          [0, 1, 2].map(
            (k) => l[k]! + (best.side[i]![k]! - l[k]!) / n,
          ) as unknown as Lab,
      ),
    };
    return { index, fresh: false };
  }

  private forget() {
    this.last = null;
    this.n = 0;
    this.progress = 0;
  }
}

/** The sticker a colour looks most like. */
export const nearest = (lab: Lab, refs: Refs = DEFAULT_REFS): Letter =>
  LETTERS.reduce((a, b) =>
    distance2(lab, refs[b]) < distance2(lab, refs[a]) ? b : a,
  );

const mix = (a: Lab, b: Lab, t: number): Lab =>
  [0, 1, 2].map((k) => a[k]! + t * (b[k]! - a[k]!)) as unknown as Lab;

/**
 * Names the colours of the sides read so far, all at once and again each time something is seen. Every
 * colour starts as it usually looks and moves to how it looks here; the centres are never wrong and no
 * colour is used more than nine times, so a blue that looks grey is not called white if that would leave
 * ten whites.
 */
export function nameAll(list: readonly Side[]): {
  /** The side each reading is. */
  place: Letter[];
  faces: Partial<Faces>;
  refs: Refs;
} {
  const place = placeOf(list);
  const refs = { ...DEFAULT_REFS };
  // A centre says how its colour looks here; one not seen yet is still taken to look as usual.
  const start = { ...refs };
  list.forEach((side, i) => {
    start[place[i]!] = mix(DEFAULT_REFS[place[i]!], side[4]!, 0.6);
  });
  Object.assign(refs, start);
  const all = list.flatMap((side, s) =>
    side.flatMap((lab, i) => (i === 4 ? [] : [{ s, i, lab }])),
  );
  const seats = LETTERS.flatMap((l) => Array<Letter>(8).fill(l));
  let who: Letter[] = [];
  for (let round = 0; round < 4; round++) {
    who = assign(
      seats.map((_, r) =>
        seats.map((c) =>
          all[r] ? Math.min(60 ** 2, distance2(all[r].lab, refs[c])) : 0,
        ),
      ),
    )
      .slice(0, all.length)
      .map((c) => seats[c]!);
    for (const l of LETTERS) {
      const mine = all.filter((_, k) => who[k] === l).map((a) => a.lab);
      // The start keeps its weight, so a few stickers named wrong do not drag a colour away.
      const from = 4;
      refs[l] = [0, 1, 2].map(
        (k) =>
          (from * start[l][k]! + mine.reduce((s, v) => s + v[k]!, 0)) /
          (from + mine.length),
      ) as unknown as Lab;
    }
  }
  const faces: Partial<Faces> = {};
  place.forEach((l) => {
    faces[l] = Array<Letter>(9).fill(l);
  });
  all.forEach(({ s, i }, k) => {
    faces[place[s]!]![i] = who[k]!;
  });
  return { place, faces, refs };
}

/** Which side each reading is, by its centre: decided for all at once, so two are never the same. */
function placeOf(list: readonly Side[]): Letter[] {
  // Six rows always: the sides not seen yet cost nothing anywhere.
  const who = assign(
    LETTERS.map((_, i) =>
      LETTERS.map((l) =>
        list[i] ? distance2(list[i][4]!, DEFAULT_REFS[l]) : 0,
      ),
    ),
  );
  return list.map((_, i) => LETTERS[who[i]!]!);
}

/** The Hungarian method on a square matrix: the column of each row with the lowest total cost. */
export function assign(cost: readonly (readonly number[])[]): number[] {
  const n = cost.length;
  const u = new Array<number>(n + 1).fill(0);
  const v = new Array<number>(n + 1).fill(0);
  const p = new Array<number>(n + 1).fill(0);
  const way = new Array<number>(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const min = new Array<number>(n + 1).fill(Infinity);
    const used = new Array<boolean>(n + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0]!;
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const cur = cost[i0 - 1]![j - 1]! - u[i0]! - v[j]!;
        if (cur < min[j]!) {
          min[j] = cur;
          way[j] = j0;
        }
        if (min[j]! < delta) {
          delta = min[j]!;
          j1 = j;
        }
      }
      for (let j = 0; j <= n; j++)
        if (used[j]) {
          u[p[j]!]! += delta;
          v[j]! -= delta;
        } else min[j]! -= delta;
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0]!;
      p[j0] = p[j1]!;
      j0 = j1;
    } while (j0);
  }
  const out = new Array<number>(n).fill(0);
  for (let j = 1; j <= n; j++) out[p[j]! - 1] = j - 1;
  return out;
}
