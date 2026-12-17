/** A face is named by its solved colour's face: U white, F green, R red, D yellow, L orange, B blue (WCA). */
export type Face = "U" | "R" | "F" | "D" | "L" | "B";
export const FACES: readonly Face[] = ["U", "R", "F", "D", "L", "B"];

/** Each face as rows of stickers, in the orientation of the unfolded cross (U on top of F, D under it). */
export type Net = Record<Face, Face[][]>;

export type Move = { face: Face; width: number; turns: 1 | 2 | 3 };

type Vec = [number, number, number];
type Sticker = { pos: Vec; normal: Vec; color: Face };

// x points to R, y to U, z to F. Sticker coordinates run in steps of 2 so a centre lands on 0.
const AXIS: Record<Face, { axis: 0 | 1 | 2; sign: 1 | -1 }> = {
  R: { axis: 0, sign: 1 },
  L: { axis: 0, sign: -1 },
  U: { axis: 1, sign: 1 },
  D: { axis: 1, sign: -1 },
  F: { axis: 2, sign: 1 },
  B: { axis: 2, sign: -1 },
};

/** A quarter turn counterclockwise (seen from the positive end of the axis). */
function quarter([x, y, z]: Vec, axis: 0 | 1 | 2): Vec {
  if (axis === 0) return [x, -z, y];
  if (axis === 1) return [z, y, -x];
  return [-y, x, z];
}

function faceOf(normal: Vec): Face {
  const axis = normal.findIndex((v) => v !== 0) as 0 | 1 | 2;
  const sign = normal[axis];
  return FACES.find((f) => AXIS[f].axis === axis && AXIS[f].sign === sign)!;
}

function stickers(n: number): Sticker[] {
  const out: Sticker[] = [];
  const coords = Array.from({ length: n }, (_, i) => 2 * i - (n - 1));
  for (const face of FACES) {
    const { axis, sign } = AXIS[face];
    for (const a of coords)
      for (const b of coords) {
        const pos: Vec = [0, 0, 0];
        const normal: Vec = [0, 0, 0];
        pos[axis] = sign * n;
        normal[axis] = sign;
        // The two axes the face spans.
        const i = axis === 0 ? 1 : 0;
        const j = axis === 2 ? 1 : 2;
        pos[i] = a;
        pos[j] = b;
        out.push({ pos, normal, color: face });
      }
  }
  return out;
}

/** Row and column of a sticker in its face of the cross. */
function cell(face: Face, [x, y, z]: Vec, n: number): [number, number] {
  const i = (v: number) => (v + (n - 1)) / 2; // -max → 0
  const r = (v: number) => (n - 1 - v) / 2; // +max → 0
  switch (face) {
    case "U":
      return [i(z), i(x)];
    case "D":
      return [r(z), i(x)];
    case "F":
      return [r(y), i(x)];
    case "B":
      return [r(y), r(x)];
    case "R":
      return [r(y), r(z)];
    case "L":
      return [r(y), i(z)];
  }
}

const MOVE = /^(\d*)([URFDLB])(w?)(['2]?)$/;

/** Reads one move in WCA notation (`R`, `U'`, `F2`, `Rw`, `3Rw'`); null if it is not one. */
export function parseMove(text: string): Move | null {
  const m = MOVE.exec(text);
  if (!m) return null;
  const [, num, face, wide, suffix] = m;
  if (num && !wide) return null;
  const width = wide ? (num ? Number(num) : 2) : 1;
  const turns = suffix === "'" ? 3 : suffix === "2" ? 2 : 1;
  return { face: face as Face, width, turns };
}

function net(all: Sticker[], n: number): Net {
  const empty = () => Array.from({ length: n }, () => Array<Face>(n).fill("U"));
  const out = Object.fromEntries(FACES.map((f) => [f, empty()])) as Net;
  for (const s of all) {
    const face = faceOf(s.normal);
    const [row, col] = cell(face, s.pos, n);
    out[face][row]![col] = s.color;
  }
  return out;
}

export function solved(n: number): Net {
  return net(stickers(n), n);
}

/** The cube of size `n` after the moves of `scramble` (space separated); unknown tokens are skipped. */
export function apply(start: Net, scramble: string): Net {
  const n = start.U.length;
  // Rebuild stickers from the given net so apply can chain.
  let all = stickers(n).map((s) => {
    const face = faceOf(s.normal);
    const [row, col] = cell(face, s.pos, n);
    return { ...s, color: start[face][row]![col]! };
  });
  for (const token of scramble.split(/\s+/)) {
    const move = parseMove(token);
    if (!move) continue;
    const { axis, sign } = AXIS[move.face];
    // Clockwise seen from the face is counterclockwise seen from the other end.
    const quarters = sign === 1 ? 4 - move.turns : move.turns;
    all = all.map((s) => {
      const layer = s.pos[axis] - s.normal[axis]; // the cubie's coordinate on the axis
      if ((n - 1 - sign * layer) / 2 >= move.width) return s;
      let { pos, normal } = s;
      for (let q = 0; q < quarters; q++) {
        pos = quarter(pos, axis);
        normal = quarter(normal, axis);
      }
      return { ...s, pos, normal };
    });
  }
  return net(all, n);
}
