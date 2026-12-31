import type { Case } from "./cases";
import {
  at,
  centerAt,
  COLOR_NAME,
  LETTERS,
  letterAt,
  NORMAL,
  perm,
  rotate,
  STICKERS,
  tokens,
  type Cube,
  type Letter,
} from "./cube";
import type { Step } from "./solve";

const FACE_MOVES = LETTERS.flatMap((f) => [f, `${f}2`, `${f}'`]);

export const SIDES = ["F", "R", "B", "L"] as const;
export type Side = (typeof SIDES)[number];

const EDGE_POS = STICKERS.flatMap((s, i) =>
  s.p.filter((v) => v === 0).length === 1 ? [i] : [],
);
const slotOf = new Map(EDGE_POS.map((p, i) => [p, i]));
const EDGE_TURNS = FACE_MOVES.map((m) =>
  EDGE_POS.map((p) => slotOf.get(perm(m)[p]!)!),
);

const crossKey = (e: readonly number[]) =>
  e[0]! + 24 * (e[1]! + 24 * (e[2]! + 24 * e[3]!));

/** Where the white of each edge goes. */
const HOME = SIDES.map((f) =>
  slotOf.get(at([NORMAL[f][0], -1, NORMAL[f][2]], "D"))!,
);

let crossTable: Int8Array | null = null;

/** Moves left to the cross for every place of its four edges: a breadth-first search from the solved cross. */
function crossDistances(): Int8Array {
  if (crossTable) return crossTable;
  const dist = new Int8Array(24 ** 4).fill(-1);
  dist[crossKey(HOME)] = 0;
  let level = [HOME];
  for (let d = 1; level.length; d++) {
    const next: number[][] = [];
    for (const e of level)
      for (const t of EDGE_TURNS) {
        const to = e.map((s) => t[s]!);
        const k = crossKey(to);
        if (dist[k] !== -1) continue;
        dist[k] = d;
        next.push(to);
      }
    level = next;
  }
  crossTable = dist;
  return dist;
}

/** Position of the white sticker of the edge that belongs on side `f`. */
export function crossEdge(cube: Cube, f: Side): number {
  const white = centerAt(cube, "D");
  const side = centerAt(cube, f);
  return EDGE_POS.find(
    (p) => letterAt(cube, p) === white && letterAt(cube, otherOf(p)) === side,
  )!;
}

/** The other sticker of the edge at a position. */
export const otherOf = (p: number): number =>
  STICKERS.findIndex((s, i) => i !== p && s.p.join() === STICKERS[p]!.p.join());

/** An optimal cross (8 moves at most). F and B turns count the same, but a tie goes to the easier faces. */
export function solveCross(cube: Cube): string[] {
  const dist = crossDistances();
  let e = SIDES.map((f) => slotOf.get(crossEdge(cube, f))!);
  const out: string[] = [];
  const order = ["D", "R", "L", "U", "F", "B"];
  const ranked = FACE_MOVES.map((m, i) => ({ m, i })).sort(
    (a, b) => order.indexOf(a.m[0]!) - order.indexOf(b.m[0]!),
  );
  for (let left = dist[crossKey(e)]!; left > 0; left--) {
    for (const { m, i } of ranked) {
      const to = e.map((s) => EDGE_TURNS[i]![s]!);
      if (dist[crossKey(to)] !== left - 1) continue;
      out.push(m);
      e = to;
      break;
    }
  }
  return out;
}

/** What each face costs in the cross: the front one breaks the grip and the back one is turned blind. */
const COST: Record<string, number> = { R: 1, L: 1, U: 1, D: 1.2, F: 1.4, B: 2 };
const costOf = (moves: readonly number[]) =>
  moves.reduce(
    (sum, i) =>
      sum +
      COST[FACE_MOVES[i]![0]!]! +
      (FACE_MOVES[i]!.endsWith("2") ? 0.3 : 0),
    0,
  );

/** The easiest of the shortest ways to the cross from there. */
function easiest(edges: readonly number[]): number[] {
  const dist = crossDistances();
  let level = new Map([[crossKey(edges), { e: edges, moves: [] as number[] }]]);
  for (let left = dist[crossKey(edges)]!; left > 0; left--) {
    const next: typeof level = new Map();
    for (const { e, moves } of level.values())
      EDGE_TURNS.forEach((t, i) => {
        const to = e.map((s) => t[s]!);
        const key = crossKey(to);
        if (dist[key] !== left - 1) return;
        const all = [...moves, i];
        const old = next.get(key);
        if (!old || costOf(all) < costOf(old.moves))
          next.set(key, { e: to, moves: all });
      });
    level = next;
  }
  return [...level.values()][0]!.moves;
}

/** The way home of the edge of side `k` from a place, with the rest of the cross left where it was. */
function wayFrom(place: number, k: number): number[] {
  const cubie = (s: number) => STICKERS[EDGE_POS[s]!]!.p.join();
  const taken = HOME.findIndex((h, i) => i !== k && cubie(h) === cubie(place));
  const with_ = (free?: number) =>
    HOME.map((h, i) => (i === k ? place : i === taken ? free! : h));
  if (taken === -1) return easiest(with_());
  // Another edge was there, so that one is not in yet and wherever it ends is fine.
  const others = HOME.filter((_, i) => i !== k && i !== taken).map(cubie);
  const dist = crossDistances();
  const free = EDGE_POS.map((_, s) => s).filter(
    (s) => !others.includes(cubie(s)) && cubie(s) !== cubie(place),
  );
  const least = Math.min(...free.map((s) => dist[crossKey(with_(s))]!));
  return free
    .filter((s) => dist[crossKey(with_(s))] === least)
    .map((s) => easiest(with_(s)))
    .reduce((a, b) => (costOf(b) < costOf(a) ? b : a));
}

const GROUPS = [
  "Arriba, con el blanco hacia arriba",
  "Arriba, con el blanco al costado",
  "En la capa del medio",
  "Abajo, en otro lugar o al revés",
] as const;

/** The same place as seen from another side: `k` quarters round, clockwise from above. */
function round(place: number, k: number): number {
  const { p, n } = STICKERS[EDGE_POS[place]!]!;
  const to = rotate(n, 1, -k);
  const f = LETTERS.find((l) => NORMAL[l].every((v, a) => v === to[a]))!;
  return slotOf.get(at(rotate(p, 1, -k), f))!;
}

function build(): Map<number, Case> {
  const list = EDGE_POS.flatMap((pos, place) => {
    if (place === HOME[0]) return [];
    const { p, f } = STICKERS[pos]!;
    const group = p[1] === 1 ? (f === "U" ? 0 : 1) : p[1] === 0 ? 2 : 3;
    // Told with green in front, each side has its own moves.
    const places = SIDES.map((_, k) =>
      wayFrom(round(place, k), k)
        .map((i) => FACE_MOVES[i]!)
        .join(" "),
    );
    return [{ place, group, places, name: spotName(pos) }];
  });
  list.sort(
    (a, b) => a.group - b.group || a.places[0]!.length - b.places[0]!.length,
  );
  return new Map(
    list.map(({ place, group, places, name }, i) => [
      place,
      {
        id: `c${i + 1}`,
        set: "cross",
        name,
        group: GROUPS[group]!,
        alg: places[0]!,
        places,
      },
    ]),
  );
}

let kept: Map<number, Case> | null = null;
const book = () => (kept ??= build());

/** The 23 places the front edge of the cross can be in, each with the shortest way home that spoils no other. */
export const crossCases = (): readonly Case[] => [...book().values()];

/** The next edge of the cross to put in its place, with the ones there back where they were. */
export type NextEdge = {
  /** The other colour of the edge. */
  color: Letter;
  /** Which one it is, and how many are done before it. */
  done: number;
  step: Step;
};

/**
 * The next edge of the cross to put in, the easiest one or the one of that colour. One at a time takes a few more
 * moves than the whole cross at once, but each of them can be told what it is for. Null if the cross is done.
 */
export function nextEdge(cube: Cube, color?: Letter): NextEdge | null {
  const ways = SIDES.flatMap((f, k) => {
    const place = slotOf.get(crossEdge(cube, f))!;
    // As if that side were in front.
    const found = book().get(round(place, -k));
    return found ? [{ f, found, moves: tokens(found.places![k]!) }] : [];
  });
  const [first] = ways;
  if (!first) return null;
  const { f, found, moves } =
    ways.find((w) => centerAt(cube, w.f) === color) ??
    ways.reduce((a, b) => (b.moves.length < a.moves.length ? b : a), first);
  const name = centerAt(cube, f);
  return {
    color: name,
    done: SIDES.length - ways.length,
    step: {
      phase: "cross",
      title: `Arista blanco-${COLOR_NAME[name]}`,
      why: [edgeNote(cube, f)],
      moves,
      start: cube,
      case: found,
    },
  };
}

const WHERE: Record<Letter, string> = {
  U: "arriba",
  D: "abajo",
  F: "adelante",
  B: "atrás",
  R: "a la derecha",
  L: "a la izquierda",
};
/** Where an edge of the cross is, which way its white looks and where it goes. */
export function edgeNote(cube: Cube, f: Side): string {
  const white = crossEdge(cube, f);
  const [a, b] = [STICKERS[white]!.f, STICKERS[otherOf(white)]!.f];
  const name = COLOR_NAME[centerAt(cube, f)];
  // Above or below first: "arriba a la derecha".
  const place = [a, b]
    .sort((x, y) => Number("UD".includes(y)) - Number("UD".includes(x)))
    .map((l) => WHERE[l])
    .join(" ");
  const home = `abajo ${WHERE[f]}, con el blanco hacia el piso y el ${name} pegado al centro ${name}`;
  if (a === "D")
    return `Está ${place}, con el blanco bien puesto pero en otro costado. Tiene que ir ${home}.`;
  if (b === f && a === "U")
    return `Está ${place}, justo sobre su lugar y con el blanco para arriba. Con media vuelta de ese costado baja: queda ${home}.`;
  return `Está ${place}, con el blanco mirando ${a === "U" ? "para arriba" : a === "F" ? "adelante" : a === "B" ? "atrás" : WHERE[a]}. Tiene que ir ${home}.`;
}

/** A place told from where the edge goes, as it is the same for the four: "Arriba, a su derecha, blanco al costado". */
function spotName(white: number): string {
  const { p, f } = STICKERS[white]!;
  const [x, y, z] = p;
  const side = x === 1 ? "derecha" : "izquierda";
  if (y === -1 && z === 1) return "En su lugar, al revés";
  if (y === 0) {
    const looks =
      f === "F" ? "de su lado" : f === "B" ? "del otro lado" : `a la ${side}`;
    return `En el medio, ${z === 1 ? `a su ${side}` : `al fondo a la ${side}`}, blanco ${looks}`;
  }
  const place =
    z === 1 ? "sobre su lugar" : z === -1 ? "del otro lado" : `a su ${side}`;
  const looks = f === "U" ? "arriba" : f === "D" ? "abajo" : "al costado";
  return `${y === 1 ? "Arriba" : "Abajo"}, ${place}, blanco ${looks}`;
}
