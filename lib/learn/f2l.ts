import type { Case } from "./cases";
import { at, invert, perm, STICKERS, tokens } from "./cube";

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

const STEPS = [...AUF, ...TRIGGERS].map((alg) => {
  const moves = tokens(alg);
  // Of two equally short ways the one with R and quarter turns is taught: F' breaks the grip and U2 is slower.
  const cost =
    moves.length +
    (alg.startsWith("F") ? 0.25 : 0) +
    (alg.includes("2") ? 0.4 : 0);
  return { moves, back: invert(moves), cost };
});

const go = (s: PairSpot, moves: readonly string[]): PairSpot => ({
  corner: moves.reduce((p, m) => perm(m)[p]!, s.corner),
  edge: moves.reduce((p, m) => perm(m)[p]!, s.edge),
});

const keyOf = (s: PairSpot) => s.corner * 54 + s.edge;

type Solution = { spot: PairSpot; alg: string[]; cost: number };

/** Dijkstra from the solved pair: the cheapest way home from every place it can be (top layer or own slot). */
function solveAll(): Map<number, Solution> {
  const best = new Map<number, Solution>();
  const open: Solution[] = [{ spot: HOME, alg: [], cost: 0 }];
  for (;;) {
    open.sort((a, b) => b.cost - a.cost);
    const cur = open.pop();
    if (!cur) return best;
    if (best.has(keyOf(cur.spot))) continue;
    best.set(keyOf(cur.spot), cur);
    for (const { moves, back, cost } of STEPS) {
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

let table: Map<number, Solution> | null = null;
const solutions = () => (table ??= solveAll());

/** The algorithm for a pair, or null when a piece is stuck in another slot. */
export const pairAlg = (spot: PairSpot): string[] | null =>
  solutions().get(keyOf(spot))?.alg ?? null;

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

type Book = { list: Case[]; byOrbit: Map<number, Case> };

function build(): Book {
  // The angle that needs no U first is the one worth learning.
  const cases = new Map<number, Solution>();
  for (const s of solutions().values()) {
    const old = cases.get(orbit(s.spot));
    if (s.alg.length && (!old || s.cost < old.cost))
      cases.set(orbit(s.spot), s);
  }
  const byOrbit = new Map<number, Case>();
  const list = [...cases]
    .map(([k, s]) => ({ k, group: groupOf(s.spot), ...s }))
    .sort((a, b) => a.group - b.group || a.cost - b.cost || a.k - b.k)
    .map(({ k, group, alg }, i) => {
      const c: Case = {
        id: `f${i + 1}`,
        set: "f2l",
        name: String(i + 1),
        group: GROUPS[group]!,
        alg: alg.join(" "),
      };
      byOrbit.set(k, c);
      return c;
    });
  return { list, byOrbit };
}

let book: Book | null = null;

/** The 41 ways a pair can show up, each with the shortest algorithm made of R and F' triggers. */
export const f2lCases = (): readonly Case[] => (book ??= build()).list;

export const f2lCaseOf = (spot: PairSpot): Case | undefined =>
  (book ??= build()).byOrbit.get(orbit(spot));
