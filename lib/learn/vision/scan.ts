import { LETTERS, type Letter } from "../cube";
import type { Faces } from "../facelets";
import {
  BLUES,
  DEFAULT_REFS,
  distance2,
  usual2,
  type Lab,
  type Refs,
} from "./color";
import type { Found } from "./find";

/** The nine colours of one side, as the camera sees them, rows from the top. */
export type Side = Lab[];

/** Frames in a row a side has to look the same to count, and how many more for each of its squares that did not stand out. */
const STEADY = 7;
const DOUBT = 5;
/** Readings that count in the average of a side: enough to be calm, few enough to follow the light. */
const MEMORY = 12;

const alike = (a: Lab, b: Lab) => distance2(a, b) < 18 ** 2;
const quarter = <T>(s: readonly T[]): T[] =>
  [6, 3, 0, 7, 4, 1, 8, 5, 2].map((i) => s[i]!);

/** Tells when the side in view has looked the same, in the same place, for a few frames. */
export class Steady {
  /** Frames in a row it has been the same. */
  count = 0;
  /** How many of them it was found anew, not followed from the one before. */
  anew = 0;
  private last: { side: Side; x: number; y: number } | null = null;
  private blank = 0;

  progress = (need: number) => Math.min(1, this.count / need);

  push(found: Found | null): Side | null {
    if (!found) {
      // A frame or two without it is a blur, not another side.
      if (++this.blank > 4) {
        this.last = null;
        this.count = 0;
        this.anew = 0;
      }
      return null;
    }
    this.blank = 0;
    const side = found.cells.map((c) => c.color);
    const { x, y } = found.cells[4]!.at;
    const step = Math.hypot(found.right.x, found.right.y);
    const same =
      this.last !== null &&
      Math.hypot(x - this.last.x, y - this.last.y) < 0.4 * step &&
      side.every((l, i) => alike(l, this.last!.side[i]!));
    this.count = same ? this.count + 1 : 1;
    this.anew = (same ? this.anew : 0) + (found.followed ? 0 : 1);
    this.last = { side, x, y };
    return side;
  }
}

type Known = { side: Side; n: number };

/**
 * The sides read so far, each once. Turning a layer half way through mixes sides of two different cubes, and
 * that never makes one: then the oldest goes, until the six in view are of the same.
 */
export class Sides {
  private known: Known[] = [];
  private readonly steady = new Steady();

  /** How sure it is of the side in view, 0 to 1. */
  progress = 0;

  /** The sides, the one seen longest ago first. */
  get list(): Side[] {
    return this.known.map((k) => k.side);
  }

  /** Which side each one is and what is on it, each sticker named by itself. */
  read(): { place: Letter[]; faces: Partial<Faces> } {
    const place = placeOf(this.list);
    return {
      place,
      faces: Object.fromEntries(
        this.list.map((s, i) => [
          place[i]!,
          s.map((l, k) => (k === 4 ? place[i]! : nearest(l))),
        ]),
      ),
    };
  }

  /** One of the sides has to be read again: the one seen longest ago. */
  drop() {
    this.known.shift();
  }

  /** Reads what is in the picture. True if a side is new or changed, false if it was known, null if not sure. */
  push(found: Found | null): boolean | null {
    const side = this.steady.push(found);
    if (!found || !side) {
      if (!this.steady.count) this.progress = 0;
      return null;
    }
    // Only what is read whole: a finger or a blur is not worth a guess.
    if (found.seen < 8) return null;
    const need = STEADY + (9 - found.seen) * DOUBT;
    this.progress = this.steady.progress(need);
    if (this.steady.count < need || this.steady.anew < 2) return null;

    // A side is known by its nine colours, held whichever way.
    let best = { index: -1, side, hits: -1 };
    this.known.forEach((k, index) => {
      let turned = side;
      for (let r = 0; r < 4; r++) {
        const hits = turned.filter(
          (l, i) => alike(l, k.side[i]!) || nearest(l) === nearest(k.side[i]!),
        ).length;
        if (hits > best.hits) best = { index, side: turned, hits };
        turned = quarter(turned);
      }
    });
    const [old] = this.known.splice(
      best.hits > 6 ? best.index : 0,
      best.hits > 6 ? 1 : 0,
    );
    if (old) {
      const n = Math.min(MEMORY, old.n + 1);
      // The last one seen goes last.
      this.known.push({
        side: old.side.map((l, i) => mix(l, best.side[i]!, 1 / n)),
        n,
      });
      return false;
    }
    // The same centre with other stickers round it: a layer was turned, or it was read wrong. The new one counts.
    const changed = this.known.findIndex(
      (k) =>
        distance2(k.side[4]!, side[4]!) < 15 ** 2 &&
        nearest(k.side[4]!) === nearest(side[4]!),
    );
    if (changed !== -1 || this.known.length === 6) {
      // Looked at a little longer before undoing work.
      if (this.steady.count < 2 * need) return null;
      this.known.splice(Math.max(0, changed), 1);
    }
    this.known.push({ side, n: 1 });
    return true;
  }
}

/** The sticker a colour looks most like. */
export function nearest(lab: Lab, refs?: Refs): Letter {
  const far = (l: Letter) => (refs ? distance2(lab, refs[l]) : usual2(lab, l));
  return LETTERS.reduce((a, b) => (far(b) < far(a) ? b : a));
}

const mix = (a: Lab, b: Lab, t: number): Lab =>
  [0, 1, 2].map((k) => a[k]! + t * (b[k]! - a[k]!)) as unknown as Lab;

/**
 * Names the colours of the sides read so far, all at once and again each time something is seen. Every
 * colour starts as it usually looks and moves to how it looks here; the centres are never wrong and no
 * colour is used more than nine times, so a blue that looks grey is not called white if that would leave
 * ten whites.
 */
export function nameAll(list: readonly Side[]): Named {
  const place = placeOf(list);
  // Its centre says which blue this cube has; without it, the one that explains best what is seen.
  const blue = list[place.indexOf("F")]?.[4];
  const blues = blue
    ? [
        BLUES.reduce((a, b) =>
          distance2(blue, b) < distance2(blue, a) ? b : a,
        ),
      ]
    : BLUES;
  return blues
    .map((F) => nameWith(list, place, { ...DEFAULT_REFS, F }))
    .reduce((a, b) => (b.cost < a.cost ? b : a));
}

type Named = {
  /** The side each reading is. */
  place: Letter[];
  faces: Partial<Faces>;
  refs: Refs;
  /** How far the colours are from their names. */
  cost: number;
};

function nameWith(list: readonly Side[], place: Letter[], usual: Refs): Named {
  const refs = { ...usual };
  // A centre says how its colour looks here; one not seen yet is still taken to look as usual.
  const start = { ...refs };
  list.forEach((side, i) => {
    start[place[i]!] = mix(usual[place[i]!], side[4]!, 0.6);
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
  const cost = all.reduce(
    (s, { lab }, k) => s + distance2(lab, refs[who[k]!]),
    0,
  );
  return { place, faces, refs, cost };
}

/** Which side each reading is, by its centre: decided for all at once, so two are never the same. */
function placeOf(list: readonly Side[]): Letter[] {
  // Six rows always: the sides not seen yet cost nothing anywhere.
  const who = assign(
    LETTERS.map((_, i) =>
      LETTERS.map((l) => (list[i] ? usual2(list[i][4]!, l) : 0)),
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
