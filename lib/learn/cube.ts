/**
 * A 3x3 as stickers with an identity, so a scanned cube, the guided solve and the camera share one model.
 * It is held as CFOP is solved: yellow up, white down, blue in front, red on the right. A letter names
 * the face a sticker belongs to on the solved cube, so it also names its colour.
 */
export type Letter = "U" | "R" | "F" | "D" | "L" | "B";
export const LETTERS: readonly Letter[] = ["U", "R", "F", "D", "L", "B"];
export type Vec = readonly [number, number, number];

/** cube[position] = the sticker (its home position) that sits there. */
export type Cube = readonly number[];

export type Sticker = { p: Vec; n: Vec; f: Letter };

export const NORMAL: Record<Letter, Vec> = {
  U: [0, 1, 0],
  D: [0, -1, 0],
  F: [0, 0, 1],
  B: [0, 0, -1],
  R: [1, 0, 0],
  L: [-1, 0, 0],
};

/** The app's sticker colours (globals.css names them after the WCA faces: white U, green F). */
export const COLOR: Record<Letter, string> = {
  U: "var(--c-D)",
  D: "var(--c-U)",
  F: "var(--c-B)",
  B: "var(--c-F)",
  R: "var(--c-R)",
  L: "var(--c-L)",
};

export const COLOR_NAME: Record<Letter, string> = {
  U: "amarillo",
  D: "blanco",
  F: "azul",
  B: "verde",
  R: "rojo",
  L: "naranja",
};

const RANGE = [-1, 0, 1] as const;

export const STICKERS: readonly Sticker[] = LETTERS.flatMap((f) => {
  const n = NORMAL[f];
  const axis = n.findIndex((v) => v !== 0);
  return RANGE.flatMap((a) =>
    RANGE.map((b): Sticker => {
      const rest = [a, b];
      const p = n.map((v, i) => (i === axis ? v : rest.shift()!));
      return { p: p as unknown as Vec, n, f };
    }),
  );
});

const key = (p: Vec, n: Vec) => `${p.join()}/${n.join()}`;
const INDEX = new Map(STICKERS.map((s, i) => [key(s.p, s.n), i]));

/** The position index of the sticker of cubie `p` on face `f`. */
export const at = (p: Vec, f: Letter): number => INDEX.get(key(p, NORMAL[f]))!;

export const SOLVED: Cube = STICKERS.map((_, i) => i);

/** `turns` clockwise quarters seen from the positive end of the axis. */
export function rotate(v: Vec, axis: 0 | 1 | 2, turns: number): Vec {
  let [x, y, z] = v;
  for (let i = 0; i < ((turns % 4) + 4) % 4; i++) {
    if (axis === 0) [y, z] = [z, -y];
    else if (axis === 1) [x, z] = [-z, x];
    else [x, y] = [y, -x];
  }
  return [x || 0, y || 0, z || 0];
}

type Layer = { axis: 0 | 1 | 2; layers: readonly number[]; quarters: number };
const ALL = [-1, 0, 1];
const MOVES: Record<string, Layer | undefined> = {
  U: { axis: 1, layers: [1], quarters: 1 },
  D: { axis: 1, layers: [-1], quarters: 3 },
  R: { axis: 0, layers: [1], quarters: 1 },
  L: { axis: 0, layers: [-1], quarters: 3 },
  F: { axis: 2, layers: [1], quarters: 1 },
  B: { axis: 2, layers: [-1], quarters: 3 },
  M: { axis: 0, layers: [0], quarters: 3 },
  E: { axis: 1, layers: [0], quarters: 3 },
  S: { axis: 2, layers: [0], quarters: 1 },
  u: { axis: 1, layers: [0, 1], quarters: 1 },
  d: { axis: 1, layers: [-1, 0], quarters: 3 },
  r: { axis: 0, layers: [0, 1], quarters: 1 },
  l: { axis: 0, layers: [-1, 0], quarters: 3 },
  f: { axis: 2, layers: [0, 1], quarters: 1 },
  b: { axis: 2, layers: [-1, 0], quarters: 3 },
  x: { axis: 0, layers: ALL, quarters: 1 },
  y: { axis: 1, layers: ALL, quarters: 1 },
  z: { axis: 2, layers: ALL, quarters: 1 },
};

const TOKEN = /^([URFDLBMESurfdlbxyz])(2|')?$/;

/** What a move turns: the axis, the layers and the clockwise quarters seen from the positive end. */
export function layerOf(token: string): Layer {
  const m = TOKEN.exec(token);
  const base = m ? MOVES[m[1]!] : undefined;
  if (!m || !base) throw new Error(`Unknown move: ${token}`);
  const times = m[2] === "2" ? 2 : m[2] ? 3 : 1;
  return { ...base, quarters: (base.quarters * times) % 4 };
}

const PERMS = new Map<string, readonly number[]>();

/** Where each position's sticker goes. */
export function perm(token: string): readonly number[] {
  let p = PERMS.get(token);
  if (!p) {
    const { axis, layers, quarters } = layerOf(token);
    p = STICKERS.map((s, i) =>
      layers.includes(s.p[axis])
        ? INDEX.get(
            key(rotate(s.p, axis, quarters), rotate(s.n, axis, quarters)),
          )!
        : i,
    );
    PERMS.set(token, p);
  }
  return p;
}

export function turn(cube: Cube, token: string): Cube {
  const out = new Array<number>(54);
  perm(token).forEach((to, from) => {
    out[to] = cube[from]!;
  });
  return out;
}

export const tokens = (alg: string): string[] =>
  alg.split(/\s+/).filter(Boolean);

export const run = (cube: Cube, alg: readonly string[] | string): Cube =>
  (typeof alg === "string" ? tokens(alg) : alg).reduce(turn, cube);

/** Yellow up and green in front: how the cube is always shown. */
export const HELD: Cube = run(SOLVED, "y2");

export const invertMove = (t: string): string =>
  t.endsWith("2") ? t : t.endsWith("'") ? t.slice(0, -1) : `${t}'`;

export const invert = (alg: readonly string[]): string[] =>
  alg.map(invertMove).reverse();

/** Clockwise quarters of a move: R is 1, R2 is 2, R' is 3. */
export const amount = (t: string): number =>
  t.endsWith("2") ? 2 : t.endsWith("'") ? 3 : 1;

/** Joins neighbouring turns of the same layer: U U' goes away, U U becomes U2. */
export function simplify(alg: readonly string[]): string[] {
  const out: string[] = [];
  for (const t of alg) {
    const last = out.at(-1);
    if (last?.[0] !== t[0]) {
      out.push(t);
      continue;
    }
    out.pop();
    const sum = (amount(last!) + amount(t)) % 4;
    if (sum) out.push(t[0]! + ["", "", "2", "'"][sum]!);
  }
  return out;
}

/** The colour at a position. */
export const letterAt = (cube: Cube, i: number): Letter =>
  STICKERS[cube[i]!]!.f;

export const colors = (cube: Cube): Letter[] =>
  cube.map((_, i) => letterAt(cube, i));

export const CENTER = Object.fromEntries(
  LETTERS.map((f) => [f, at(NORMAL[f], f)]),
) as Record<Letter, number>;

/** The colour of the centre on each side, whatever way the cube is held. */
export const centerAt = (cube: Cube, f: Letter): Letter =>
  letterAt(cube, CENTER[f]);

/** The 24 ways to hold a cube, as turns of the whole of it. */
const HOLDS: readonly (readonly string[])[] = [
  [],
  ["x"],
  ["x2"],
  ["x'"],
  ["z"],
  ["z'"],
].flatMap((a) => [[], ["y"], ["y2"], ["y'"]].map((b) => [...a, ...b]));

/** The same cube held as another one is: with the same centres on each side. */
export function heldLike(cube: Cube, like: Cube): Cube {
  const same = (c: Cube) =>
    centerAt(c, "U") === centerAt(like, "U") &&
    centerAt(c, "F") === centerAt(like, "F");
  if (same(cube)) return cube;
  for (const h of HOLDS) {
    const c = run(cube, h);
    if (same(c)) return c;
  }
  return cube;
}
/** The same cube with yellow up and blue in front. */
export const upright = (cube: Cube): Cube => heldLike(cube, SOLVED);

const matches = (cube: Cube, pick: (s: Sticker) => boolean) =>
  STICKERS.every(
    (s, i) => !pick(s) || letterAt(cube, i) === centerAt(cube, s.f),
  );

export const isSolved = (cube: Cube) => matches(cube, () => true);
/** The cross on the bottom, matched with the side centres. */
export const hasCross = (cube: Cube) =>
  matches(
    cube,
    (s) => s.p[1] === -1 && Math.abs(s.p[0]) + Math.abs(s.p[2]) === 1,
  );
export const hasF2L = (cube: Cube) => matches(cube, (s) => s.p[1] < 1);
export const isOriented = (cube: Cube) =>
  hasF2L(cube) && matches(cube, (s) => s.f === "U");

/** A mix of random turns, never the same side twice in a row. */
export function randomMoves(n = 20): string[] {
  const out: string[] = [];
  while (out.length < n) {
    const f = "URFDLB"[Math.floor(Math.random() * 6)]!;
    if (out.at(-1)?.[0] === f) continue;
    out.push(f + ["", "'", "2"][Math.floor(Math.random() * 3)]!);
  }
  return out;
}

/** Moves told with a place at the front right, for the one `k` places on (clockwise from above) without going to it. */
export const fromPlace = (moves: readonly string[], k: number): string[] =>
  moves.map((m) => {
    const ring = "FRBL";
    const i = ring.indexOf(m[0]!);
    return i === -1 ? m : ring[(i + k) % 4]! + m.slice(1);
  });
