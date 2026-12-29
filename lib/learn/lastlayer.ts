import { caseStart, LAST_LAYER, type Case } from "./cases";
import {
  at,
  centerAt,
  invertMove,
  LETTERS,
  letterAt,
  NORMAL,
  run,
  SOLVED,
  STICKERS,
  type Cube,
  type Letter,
  type Vec,
} from "./cube";
import { CELLS } from "./facelets";

const SIDES = ["F", "R", "B", "L"] as const;
const quarter = <T>(c: readonly T[]): T[] =>
  [6, 3, 0, 7, 4, 1, 8, 5, 2].map((i) => c[i]!);

/** The positions of the stickers of each piece of the top layer, its top one first and then clockwise. */
const place = (v: Vec): number[] => {
  const top = at(v, "U");
  const rest = LETTERS.filter(
    (f) => f !== "U" && NORMAL[f].some((n, k) => n !== 0 && n === v[k]),
  );
  const list = rest.map((f) => at(v, f));
  if (list.length === 2) {
    const [a, b] = rest.map((f) => NORMAL[f]) as [Vec, Vec];
    // Up, a and b clockwise seen from outside, so turning a corner is moving along the list.
    if (a[2] * b[0] - a[0] * b[2] < 0) list.reverse();
  }
  return [top, ...list];
};
export const CORNERS = (
  [
    [1, 1, 1],
    [-1, 1, 1],
    [-1, 1, -1],
    [1, 1, -1],
  ] as const
).map(place);
export const EDGES = (
  [
    [0, 1, 1],
    [-1, 1, 0],
    [0, 1, -1],
    [1, 1, 0],
  ] as const
).map(place);

export type Option = { order: number[]; turns: number[]; odd: boolean };

/** Every way to put four pieces in their places so that they show what was seen. */
export function arrange(
  places: readonly number[][],
  seen: ReadonlyMap<number, Letter>,
): Option[] {
  const n = places[0]!.length;
  const out: Option[] = [];
  const walk = (order: number[], turns: number[]) => {
    const k = order.length;
    if (k === 4) {
      // Pieces cannot be twisted or flipped one at a time.
      if (turns.reduce((a, b) => a + b, 0) % n) return;
      let odd = false;
      for (let a = 0; a < 4; a++)
        for (let b = a + 1; b < 4; b++) if (order[a]! > order[b]!) odd = !odd;
      out.push({ order, turns, odd });
      return;
    }
    for (let piece = 0; piece < 4; piece++) {
      if (order.includes(piece)) continue;
      for (let t = 0; t < n; t++) {
        const fits = places[k]!.every((spot, i) => {
          const c = seen.get(spot);
          return (
            c === undefined || c === STICKERS[places[piece]![(i + t) % n]!]!.f
          );
        });
        if (fits) walk([...order, piece], [...turns, t]);
      }
    }
  };
  walk([], []);
  return out;
}

/**
 * The cube, if the cross and the pairs are done and what was seen of the top layer leaves only one: the yellow
 * side and two next to each other usually do. Each side comes as seen, held any way. Null if it is not that
 * far, or if another side is needed to tell. The sides go in the order they were seen.
 */
export function fromLastLayer(
  sides: ReadonlyMap<Letter, readonly Letter[]>,
): Cube | null {
  // Every way each side may be held: with its two lower rows of its own colour, which can be more than one.
  const ways: [Letter, Letter[]][][] = [];
  for (const f of SIDES) {
    const side = sides.get(f);
    if (!side) continue;
    // Usually shown with yellow up; if it can be so, it is.
    const all = holds(side).filter((s) => s.slice(3).every((c) => c === f));
    const ok = all[0]?.every((c, i) => c === side[i]) ? all.slice(0, 1) : all;
    if (!ok.length) return null;
    ways.push(ok.map((s) => [f, s]));
  }
  if (ways.length < 2) return null;
  const top = sides.get("U");
  if (!top) return only(ways);
  const any = only([...ways, holds(top).map((s) => ["U", s])]);
  if (any) return any;
  // It can depend on how the top is held. From a side one tips the cube forward to show it, so that side is
  // the one below.
  const order = [...sides.keys()];
  const near = order[order.indexOf("U") - 1] ?? order[1];
  const turns = SIDES.findIndex((f) => f === near);
  if (turns === -1) return null;
  let held: readonly Letter[] = top;
  for (let k = 0; k < (4 - turns) % 4; k++) held = quarter(held);
  return only([...ways, [["U", [...held]]]]);
}

/** The only cube that shows all of that, if there is just one. */
function only(ways: readonly [Letter, Letter[]][][]): Cube | null {
  const found = new Map<string, Cube>();
  const walk = (k: number, seen: Map<number, Letter>) => {
    if (found.size > 1) return;
    const next = ways[k];
    if (next) {
      for (const [f, s] of next) {
        const more = new Map(seen);
        for (let i = 0; i < (f === "U" ? 9 : 3); i++)
          more.set(CELLS[f][i]!, s[i]!);
        walk(k + 1, more);
      }
      return;
    }
    const corners = arrange(CORNERS, seen);
    const edges = corners.length ? arrange(EDGES, seen) : [];
    for (const c of corners)
      for (const e of edges) {
        if (c.odd !== e.odd) continue;
        const cube = build(c, e);
        found.set(cube.join(), cube);
        if (found.size > 1) return;
      }
  };
  walk(0, new Map());
  const [cube] = found.values();
  return found.size === 1 ? cube! : null;
}

/** The four ways to hold a side, without the ones that look the same. */
function holds(side: readonly Letter[]): Letter[][] {
  const out = [[...side]];
  for (let k = 0; k < 3; k++) out.push(quarter(out.at(-1)!));
  return [...new Map(out.map((s) => [s.join(""), s])).values()];
}

export function build(corners: Option, edges: Option): Cube {
  const cube = SOLVED.slice();
  for (const [places, o] of [
    [CORNERS, corners],
    [EDGES, edges],
  ] as const)
    places.forEach((spots, p) => {
      const from = places[o.order[p]!]!;
      spots.forEach((spot, i) => {
        cube[spot] = from[(i + o.turns[p]!) % spots.length]!;
      });
    });
  return cube;
}

/** The colours of a side as seen, for a cube held upright. */
export const sideOf = (cube: Cube, f: Letter): Letter[] =>
  CELLS[f].map((i) => letterAt(cube, i));

/** A case that fits what was seen, and the side to have in front for its drawing if it can be told. */
export type Guess = { c: Case; front: Letter | null };

/** The yellow of each case from each side: of the top, and of the upper row of the four sides. */
const PATTERNS = LAST_LAYER.filter((c) => c.set === "oll").flatMap((c) =>
  [[], ["y"], ["y2"], ["y'"]].map((back) => {
    const cube = run(caseStart(c), back);
    const yellow = (f: Letter) => sideOf(cube, f).map((l) => l === "U");
    return {
      c,
      // Turned back this way, the side drawn in front is the one in front of a cube turned the other way.
      front: centerAt(run(SOLVED, back.map(invertMove)), "F"),
      top: yellow("U"),
      rows: Object.fromEntries(
        SIDES.map((f) => [f, yellow(f).slice(0, 3)]),
      ) as Record<Letter, boolean[]>,
    };
  }),
);

/**
 * The cases to orient that fit the yellow side, narrowed by any other side seen: enough to name it before the
 * whole cube is known. Empty without the yellow side, or if it is all yellow already.
 */
export function guessTop(
  sides: ReadonlyMap<Letter, readonly Letter[]>,
): Guess[] {
  const top = sides.get("U");
  if (!top || top.every((c) => c === "U")) return [];
  const tops = holds(top).map((s) => s.map((c) => c === "U").join());
  const fit = PATTERNS.filter(
    (p) =>
      tops.includes(p.top.join()) &&
      SIDES.every((f) => {
        const s = sides.get(f);
        return (
          !s ||
          (s.slice(3).every((c) => c === f) &&
            p.rows[f].every((y, i) => y === (s[i] === "U")))
        );
      }),
  );
  return [...new Set(fit.map((p) => p.c))].map((c) => {
    const fronts = fit.filter((p) => p.c === c);
    return { c, front: fronts.length === 1 ? fronts[0]!.front : null };
  });
}
