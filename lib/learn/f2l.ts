import type { Case } from "./cases";
import { at, fromPlace, invert, perm, STICKERS, tokens } from "./cube";

/**
 * Where the pair of the front-right slot is: the position of the corner's white sticker and of the
 * edge's front-colour sticker. That is enough to know how both pieces sit.
 */
export type PairSpot = { corner: number; edge: number };

const HOME: PairSpot = {
  corner: at([1, -1, 1], "D"),
  edge: at([1, 0, 1], "F"),
};

const AUF = ["U", "U'", "U2"];
// Ways in and out of the front-right slot that leave the cross and the other three pairs alone.
const TRIGGERS = [
  "R U R'",
  "R U' R'",
  "R U2 R'",
  "F' U F",
  "F' U' F",
  "F' U2 F",
];

/**
 * What the two faces of each place cost, counted from the front right one clockwise from above: its right face, its
 * front face. The cube is never turned round, so at the back one of them is the back face, which is turned blind.
 * At the front the side faces are easier than F, that breaks the grip.
 */
const EFFORT = [
  [0, 0.25],
  [2, 0],
  [0, 2],
  [0.25, 0],
] as const;

type Trigger = { moves: string[]; back: string[]; cost: number };
const triggers = ([right, front]: readonly [number, number]): Trigger[] =>
  [...AUF, ...TRIGGERS].map((alg) => {
    const moves = tokens(alg);
    const face = alg[0] === "R" ? right : alg[0] === "F" ? front : 0;
    // A half turn is slower.
    const cost = moves.length + face + (alg.includes("2") ? 0.4 : 0);
    return { moves, back: invert(moves), cost };
  });

const go = (s: PairSpot, moves: readonly string[]): PairSpot => ({
  corner: moves.reduce((p, m) => perm(m)[p]!, s.corner),
  edge: moves.reduce((p, m) => perm(m)[p]!, s.edge),
});

const keyOf = (s: PairSpot) => s.corner * 54 + s.edge;

type Solution = { spot: PairSpot; alg: string[]; cost: number };

/** Dijkstra from the solved pair: the cheapest way home from every place it can be (top layer or own slot). */
function solveAll(steps: readonly Trigger[]): Map<number, Solution> {
  const best = new Map<number, Solution>();
  const open: Solution[] = [{ spot: HOME, alg: [], cost: 0 }];
  for (;;) {
    open.sort((a, b) => b.cost - a.cost);
    const cur = open.pop();
    if (!cur) return best;
    if (best.has(keyOf(cur.spot))) continue;
    best.set(keyOf(cur.spot), cur);
    for (const { moves, back, cost } of steps) {
      const spot = go(cur.spot, back);
      if (!best.has(keyOf(spot)))
        open.push({
          spot,
          alg: [...moves, ...cur.alg],
          cost: cur.cost + cost,
        });
    }
  }
}

/** The same for the four turns of the top layer. */
const orbit = (s: PairSpot): number =>
  Math.min(keyOf(s), ...AUF.map((u) => keyOf(go(s, [u]))));

const GROUPS = [
  "Blanco mirando a un costado",
  "Blanco mirando hacia arriba",
  "Esquina arriba, arista en su lugar",
  "Esquina abajo, arista arriba",
  "Las dos en su lugar, mal puestas",
] as const;

function groupOf(s: PairSpot): number {
  const corner = STICKERS[s.corner]!;
  const edgeUp = STICKERS[s.edge]!.p[1] === 1;
  if (corner.p[1] !== 1) return edgeUp ? 3 : 4;
  if (!edgeUp) return 2;
  return corner.f === "U" ? 1 : 0;
}

/** The easiest way in from each orbit, from the turn of the top that needs no U first. */
function best(place: number): Map<number, Solution> {
  const cases = new Map<number, Solution>();
  for (const s of solveAll(triggers(EFFORT[place]!)).values()) {
    const old = cases.get(orbit(s.spot));
    if (s.alg.length && (!old || s.cost < old.cost))
      cases.set(orbit(s.spot), s);
  }
  return cases;
}

type Book = { list: Case[]; byOrbit: Map<number, Case>; places: Solutions[] };
type Solutions = Map<number, Solution>;

function build(): Book {
  const places = EFFORT.map((_, k) => best(k));
  const byOrbit = new Map<number, Case>();
  const list = [...places[0]!]
    .map(([k, s]) => ({ k, group: groupOf(s.spot), ...s }))
    .sort((a, b) => a.group - b.group || a.cost - b.cost || a.k - b.k)
    .map(({ k, group, alg }, i) => {
      const c: Case = {
        id: `f${i + 1}`,
        set: "f2l",
        name: String(i + 1),
        group: GROUPS[group]!,
        alg: alg.join(" "),
        places: places.map((p, n) => fromPlace(p.get(k)!.alg, n).join(" ")),
      };
      byOrbit.set(k, c);
      return c;
    });
  return { list, byOrbit, places };
}

let kept: Book | null = null;
const book = () => (kept ??= build());

/** The 41 ways a pair can show up, each with the shortest algorithm made of R and F' triggers. */
export const f2lCases = (): readonly Case[] => book().list;

/**
 * The case of a pair, seen with its place at the front right, and its algorithm for the place it is really in (see
 * `EFFORT`) with the turn of the top before it, if any. Null if it is done or a piece is stuck in another place.
 */
export function f2lCaseOf(
  spot: PairSpot,
  place: number,
): { case: Case; before: readonly string[]; alg: readonly string[] } | null {
  const found = book().byOrbit.get(orbit(spot));
  const way = book().places[place]!.get(orbit(spot));
  if (!found || !way || keyOf(spot) === keyOf(HOME)) return null;
  const before = [[], ...AUF.map((u) => [u])].find(
    (u) => keyOf(go(spot, u)) === keyOf(way.spot),
  );
  return before
    ? { case: found, before, alg: tokens(found.places![place]!) }
    : null;
}
