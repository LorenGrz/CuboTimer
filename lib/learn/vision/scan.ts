import { LETTERS, type Letter } from "../cube";
import type { Faces } from "../facelets";
import {
  DEFAULT_REFS,
  distance2,
  labAt,
  type Frame,
  type Lab,
  type Refs,
} from "./color";

/** The nine colours of one side, as the camera sees them, rows from the top. */
export type Side = Lab[];

/** The guide: a square in the middle of the picture, in pixels. */
export const guide = (width: number, height: number) => {
  const size = height * 0.66;
  return { x: (width - size) / 2, y: (height - size) / 2, size };
};

/** Reads the nine cells of the guide, or null while they are not nine flat colours (nothing there, or moving). */
export function readSide(img: Frame): Side | null {
  const g = guide(img.width, img.height);
  const cell = g.size / 3;
  const out: Side = [];
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++) {
      const list: Lab[] = [];
      for (let i = -2; i <= 2; i++)
        for (let j = -2; j <= 2; j++) {
          const lab = labAt(
            img,
            g.x + (c + 0.5 + j * 0.09) * cell,
            g.y + (r + 0.5 + i * 0.09) * cell,
          );
          if (lab) list.push(lab);
        }
      const mid = [0, 1, 2].map(
        (k) =>
          list.map((l) => l[k]!).sort((a, b) => a - b)[
            Math.floor(list.length / 2)
          ]!,
      ) as unknown as Lab;
      // A glare spot is fine; a cell that is half one thing and half another is not a sticker.
      const off = list.filter((l) => distance2(l, mid) > 14 ** 2).length;
      if (off > 6 || mid[0] < 12) return null;
      out.push(mid);
    }
  return out;
}

/** Whether two readings are the same side held still. */
export const same = (a: Side, b: Side): boolean =>
  a.every((l, i) => distance2(l, b[i]!) < 9 ** 2);

/** The sticker a colour looks most like. */
export const nearest = (lab: Lab, refs: Refs = DEFAULT_REFS): Letter =>
  LETTERS.reduce((a, b) =>
    distance2(lab, refs[b]) < distance2(lab, refs[a]) ? b : a,
  );

/**
 * Names the 54 colours knowing there are nine of each: the centres say how each colour looks today and
 * the best way to share the rest out is found for all at once, so a red that looks orange is only
 * called orange if the oranges are better explained too.
 */
export function name54(sides: Record<Letter, Side>): {
  faces: Faces;
  refs: Refs;
} {
  let refs = Object.fromEntries(LETTERS.map((f) => [f, sides[f][4]!])) as Refs;
  const all = LETTERS.flatMap((f) => sides[f].map((lab, i) => ({ f, i, lab })));
  let who: Letter[] = [];
  for (let round = 0; round < 3; round++) {
    const cost = all.map(({ lab, i, f }) =>
      LETTERS.flatMap((c) =>
        Array<number>(9).fill(
          // A centre is its own colour by definition.
          i === 4 ? (c === f ? -1e6 : 1e6) : distance2(lab, refs[c]),
        ),
      ),
    );
    who = assign(cost).map((col) => LETTERS[Math.floor(col / 9)]!);
    refs = Object.fromEntries(
      LETTERS.map((c) => {
        const l = all.filter((_, k) => who[k] === c).map((a) => a.lab);
        return [
          c,
          [0, 1, 2].map((k) => l.reduce((s, v) => s + v[k]!, 0) / l.length),
        ];
      }),
    ) as unknown as Refs;
  }
  const faces = Object.fromEntries(
    LETTERS.map((f) => [f, Array<Letter>(9)]),
  ) as Faces;
  all.forEach(({ f, i }, k) => {
    faces[f][i] = who[k]!;
  });
  return { faces, refs };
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
