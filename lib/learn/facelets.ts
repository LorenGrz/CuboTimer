import {
  at,
  letterAt,
  LETTERS,
  NORMAL,
  SOLVED,
  STICKERS,
  type Cube,
  type Letter,
  type Vec,
} from "./cube";

/** Nine colours per side, rows from the top as each side looks when you face it (see `VIEW`). */
export type Faces = Record<Letter, Letter[]>;

/** What is up when you face each side: yellow up for the four sides, blue (front) at the bottom of U, at the top of D. */
export const VIEW: Record<Letter, { right: Vec; up: Vec }> = {
  F: { right: [1, 0, 0], up: [0, 1, 0] },
  R: { right: [0, 0, -1], up: [0, 1, 0] },
  B: { right: [-1, 0, 0], up: [0, 1, 0] },
  L: { right: [0, 0, 1], up: [0, 1, 0] },
  U: { right: [1, 0, 0], up: [0, 0, -1] },
  D: { right: [1, 0, 0], up: [0, 0, 1] },
};

/** Position index of each cell of a side, row by row. */
export const CELLS = Object.fromEntries(
  LETTERS.map((f) => {
    const { right, up } = VIEW[f];
    const n = NORMAL[f];
    const cells = [1, 0, -1].flatMap((r) =>
      [-1, 0, 1].map((c) =>
        at(
          [0, 1, 2].map(
            (i) => n[i]! + right[i]! * c + up[i]! * r || 0,
          ) as unknown as Vec,
          f,
        ),
      ),
    );
    return [f, cells];
  }),
) as Record<Letter, number[]>;

/** The colours of each side of a cube. */
export const facesOf = (cube: Cube): Faces =>
  Object.fromEntries(
    LETTERS.map((f) => [f, CELLS[f].map((i) => letterAt(cube, i))]),
  ) as Faces;

const quarter = (cells: readonly Letter[]): Letter[] =>
  [6, 3, 0, 7, 4, 1, 8, 5, 2].map((i) => cells[i]!);

type Piece = { at: number[]; id: string };
const PIECES: Piece[] = [];
{
  const by = new Map<string, number[]>();
  STICKERS.forEach((s, i) => {
    const k = s.p.join();
    by.set(k, [...(by.get(k) ?? []), i]);
  });
  for (const list of by.values())
    if (list.length > 1) PIECES.push({ at: list, id: "" });
  // Clockwise seen from outside, so a corner read in order can be told from its mirror image.
  for (const p of PIECES) {
    if (p.at.length === 3) {
      const [a, b, c] = p.at.map((i) => STICKERS[i]!.n);
      const cross =
        a![0] * (b![1] * c![2] - b![2] * c![1]) -
        a![1] * (b![0] * c![2] - b![2] * c![0]) +
        a![2] * (b![0] * c![1] - b![1] * c![0]);
      if (cross < 0) p.at.reverse();
    }
    p.id = p.at.map((i) => STICKERS[i]!.f).join("");
  }
}

/** The cells of each piece, by side and place in it. */
const PLACES = PIECES.map(({ at }) =>
  at.map((pos) => {
    const f = LETTERS.find((l) => CELLS[l].includes(pos))!;
    return { f, i: CELLS[f].indexOf(pos) };
  }),
);
/** Any way of naming a piece, from whichever sticker, to one name: a corner goes round one way only. */
const NAMES = new Map(
  PIECES.flatMap(({ id }) =>
    [...id].map((_, k) => [id.slice(k) + id.slice(0, k), id] as const),
  ),
);

/** Whether these sides make a piece there is not, or the same one twice. */
function clashes(sides: ReadonlyMap<Letter, readonly Letter[]>): boolean {
  const seen = new Set<string>();
  for (const place of PLACES) {
    const all = place.map(({ f, i }) => sides.get(f)?.[i]);
    if (all.some((c) => !c)) continue;
    const name = NAMES.get(all.join(""));
    if (!name || seen.has(name)) return true;
    seen.add(name);
  }
  return false;
}

/**
 * Turns the sides so that they are of one cube, as few of them as it takes: one held flat in front of the camera does
 * not say which way it was up. Null if no way of turning them does, because a layer was turned since.
 */
export function settle(
  sides: ReadonlyMap<Letter, readonly Letter[]>,
): Map<Letter, readonly Letter[]> | null {
  const names = [...sides.keys()];
  let best: Map<Letter, readonly Letter[]> | null = null;
  let fewest = Infinity;
  const go = (
    k: number,
    now: Map<Letter, readonly Letter[]>,
    turned: number,
  ) => {
    if (turned >= fewest || clashes(now)) return;
    if (k === names.length) {
      fewest = turned;
      best = now;
      return;
    }
    const name = names[k]!;
    let colors = sides.get(name)!;
    for (let q = 0; q < 4; q++) {
      go(k + 1, new Map(now).set(name, colors), turned + (q ? 1 : 0));
      colors = quarter(colors);
    }
  };
  go(0, new Map(), 0);
  return best;
}

export type Problem =
  | { kind: "count"; color: Letter; n: number }
  | { kind: "piece"; positions: number[] }
  | { kind: "twist" };

export type Read =
  { cube: Cube; problem: null } | { cube: null; problem: Problem };

/** Turns the 54 colours into a cube, or says what is wrong with them. */
export function readCube(faces: Faces): Read {
  const color = new Array<Letter>(54);
  for (const f of LETTERS)
    CELLS[f].forEach((pos, i) => {
      color[pos] = faces[f][i]!;
    });
  for (const f of LETTERS) {
    const n = color.filter((c) => c === f).length;
    if (n !== 9) return { cube: null, problem: { kind: "count", color: f, n } };
  }
  const cube = SOLVED.slice();
  const used = new Set<Piece>();
  let twist = 0;
  let flip = 0;
  const to = new Map<Piece, Piece>();
  for (const spot of PIECES) {
    const seen = spot.at.map((i) => color[i]!);
    const n = seen.length;
    let hit: { piece: Piece; shift: number } | null = null;
    for (const piece of PIECES) {
      if (piece.at.length !== n) continue;
      for (let shift = 0; shift < n && !hit; shift++)
        if (seen.every((c, i) => piece.id[(i + shift) % n] === c))
          hit = { piece, shift };
      if (hit) break;
    }
    if (!hit || used.has(hit.piece))
      return { cube: null, problem: { kind: "piece", positions: spot.at } };
    used.add(hit.piece);
    to.set(spot, hit.piece);
    spot.at.forEach((p, i) => {
      cube[p] = hit.piece.at[(i + hit.shift) % n]!;
    });
    if (n === 3) {
      // Where the yellow or white sticker went.
      const ud = (x: Piece) =>
        x.at.findIndex((i) => "UD".includes(STICKERS[i]!.f));
      const home = ud(hit.piece);
      twist += (((home - hit.shift - ud(spot)) % 3) + 3) % 3;
    } else flip += (hit.shift + parityRef(spot) + parityRef(hit.piece)) % 2;
  }
  if (twist % 3 || flip % 2 || oddCycles(to))
    return { cube: null, problem: { kind: "twist" } };
  return { cube, problem: null };
}

/** Which sticker of an edge is its reference one: yellow or white, else front or back. */
function parityRef(p: Piece): number {
  const i = p.at.findIndex((s) => "UD".includes(STICKERS[s]!.f));
  return i !== -1 ? i : p.at.findIndex((s) => "FB".includes(STICKERS[s]!.f));
}

/** Corners and edges must be swapped the same number of times, odd or even. */
function oddCycles(to: Map<Piece, Piece>): boolean {
  const seen = new Set<Piece>();
  let odd = 0;
  for (const p of to.keys()) {
    let n = 0;
    for (let q = p; !seen.has(q); q = to.get(q)!) {
      seen.add(q);
      n++;
    }
    if (n) odd += n - 1;
  }
  return odd % 2 === 1;
}

/**
 * Reads the cube however each side was held: tries every way of turning them and keeps the real cube with
 * the fewest sides turned. A mixed cube has only one; a nearly solved one may have several, so it is worth
 * asking. The problem reported is the one of the sides as they came.
 */
export function readAnyTurn(faces: Faces): Read {
  const straight = readCube(faces);
  if (straight.cube || straight.problem.kind === "count") return straight;
  const turns = Object.fromEntries(
    LETTERS.map((f) => {
      const a = [faces[f]];
      for (let i = 0; i < 3; i++) a.push(quarter(a.at(-1)!));
      return [f, a];
    }),
  ) as Record<Letter, Letter[][]>;
  let found: Read = straight;
  let fewest = Infinity;
  for (let k = 1; k < 4 ** 6; k++) {
    const by = LETTERS.map((_, i) => (k >> (2 * i)) & 3);
    const n = by.filter(Boolean).length;
    if (n >= fewest) continue;
    const pick = {} as Faces;
    LETTERS.forEach((f, i) => {
      pick[f] = turns[f][by[i]!]!;
    });
    const r = readCube(pick);
    if (!r.cube) continue;
    found = r;
    fewest = n;
  }
  return found;
}
