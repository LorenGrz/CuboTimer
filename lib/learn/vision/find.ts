import type { Frame, Lab } from "./color";
import { toLab } from "./color";

type Point = { x: number; y: number };

/** A side of the cube found in the picture, wherever it is and however it is turned. */
export type Found = {
  /** The nine stickers, rows from the top as seen: where each one is and its colour. */
  cells: { at: Point; color: Lab }[];
  /** One sticker to the right and one down, in pixels. */
  right: Point;
  down: Point;
  /** How many of the nine were seen as separate squares; the rest are filled in. */
  seen: number;
};

type Blob = { x: number; y: number; area: number; side: number };

/** How different two neighbouring pixels are to be an edge. Several, since light and cubes vary. */
const EDGES = [9, 16, 28];

/**
 * Finds a side of a cube with the idea of qbr and similar projects (look for nine squares set around
 * one), without their contour library: flat patches between edges are the stickers, and a patch is
 * square if it fills the box its own spread says it should.
 */
export function findSide(img: Frame): Found | null {
  const grad = edges(img);
  let best: { fit: Fit; score: number } | null = null;
  const all: Blob[] = [];
  for (const limit of EDGES) {
    const blobs = squares(grad, img.width, img.height, limit);
    all.push(...blobs);
    const fit = lattice(blobs, img);
    if (fit && (!best || fit.score > best.score))
      best = { fit, score: fit.score };
  }
  // One sticker may only stand out at another limit: try with all of them together.
  const mixed = lattice(unique(all), img);
  if (mixed && (!best || mixed.score > best.score + 0.5))
    best = { fit: mixed, score: mixed.score };
  return best && describe(img, best.fit);
}

/** The strongest colour step from each pixel to the ones round it, on a slightly blurred picture. */
function edges({ data, width, height }: Frame): Uint8Array {
  const n = width * height;
  const soft = new Uint8Array(n * 3);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const l = x ? i - 1 : i;
      const r = x < width - 1 ? i + 1 : i;
      const u = y ? i - width : i;
      const d = y < height - 1 ? i + width : i;
      for (let c = 0; c < 3; c++)
        soft[i * 3 + c] =
          (data[i * 4 + c]! * 4 +
            data[l * 4 + c]! +
            data[r * 4 + c]! +
            data[u * 4 + c]! +
            data[d * 4 + c]!) >>
          3;
    }
  const out = new Uint8Array(n);
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const i = (y * width + x) * 3;
      let top = 0;
      for (let c = 0; c < 3; c++) {
        const h = Math.abs(soft[i + 3 + c]! - soft[i - 3 + c]!);
        const v = Math.abs(soft[i + width * 3 + c]! - soft[i - width * 3 + c]!);
        top = Math.max(top, h, v);
      }
      out[y * width + x] = Math.min(255, top);
    }
  return out;
}

/** Flat patches that are square, of a size a sticker can have. */
function squares(
  grad: Uint8Array,
  width: number,
  height: number,
  limit: number,
): Blob[] {
  const seen = new Uint8Array(grad.length);
  const stack = new Int32Array(grad.length);
  const out: Blob[] = [];
  const small = (height * 0.028) ** 2;
  const large = (height * 0.26) ** 2;
  const from = new Int16Array(height);
  const to = new Int16Array(height);
  const reset = (y: number) => {
    from[y] = width;
    to[y] = -1;
  };
  for (let s = 0; s < grad.length; s++) {
    if (seen[s] || grad[s]! >= limit) continue;
    let top = 0;
    stack[top++] = s;
    seen[s] = 1;
    let border = false;
    let y0 = height;
    let y1 = -1;
    let count = 0;
    while (top) {
      const i = stack[--top]!;
      const x = i % width;
      const y = (i / width) | 0;
      count++;
      if (y1 < 0) {
        y0 = y;
        y1 = y - 1;
      }
      // The patch reaches rows in any order, but always next to one it already has.
      while (y0 > y) reset(--y0);
      while (y1 < y) reset(++y1);
      if (x < from[y]!) from[y] = x;
      if (x > to[y]!) to[y] = x;
      if (x < 2 || y < 2 || x > width - 3 || y > height - 3) {
        border = true;
        continue;
      }
      for (const j of [i - 1, i + 1, i - width, i + width])
        if (!seen[j] && grad[j]! < limit) {
          seen[j] = 1;
          stack[top++] = j;
        }
    }
    if (border || count < small / 3 || count > large) continue;
    // Each row counts from its first to its last pixel, so a logo or a glare spot leaves no hole.
    let n = 0;
    let sx = 0;
    let sy = 0;
    let xx = 0;
    let yy = 0;
    let xy = 0;
    for (let y = y0; y <= y1; y++) {
      const w = to[y]! - from[y]! + 1;
      if (w <= 0) continue;
      const m = (from[y]! + to[y]!) / 2;
      n += w;
      sx += w * m;
      sy += w * y;
      xx += w * (m * m + (w * w - 1) / 12);
      yy += w * y * y;
      xy += w * m * y;
    }
    if (n < small || n > large || count < 0.4 * n) continue;
    const x = sx / n;
    const y = sy / n;
    const a = xx / n - x * x;
    const b = yy / n - y * y;
    const c = xy / n - x * y;
    const det = a * b - c * c;
    if (det <= 0) continue;
    const mid = (a + b) / 2;
    const far = Math.sqrt(Math.max(0, mid * mid - det));
    // A solid box of area A has variances whose product is (A / 12)²; a finger or an L does not.
    const solid = n / (12 * Math.sqrt(det));
    const flat = (mid - far) / (mid + far);
    if (solid < 0.82 || solid > 1.12 || flat < 0.28) continue;
    out.push({ x, y, area: n, side: Math.sqrt(n) });
  }
  return out;
}

function unique(blobs: Blob[]): Blob[] {
  const out: Blob[] = [];
  for (const b of blobs.toSorted((p, q) => q.area - p.area))
    if (!out.some((o) => Math.hypot(o.x - b.x, o.y - b.y) < 0.35 * o.side))
      out.push(b);
  return out;
}

type Fit = {
  centre: Point;
  right: Point;
  down: Point;
  seen: number;
  score: number;
};

/** Nine squares in three rows: every square is tried as the centre, with two of its neighbours as axes. */
function lattice(blobs: Blob[], img: Frame): Fit | null {
  let best: Fit | null = null;
  for (const c of blobs) {
    const near = blobs.filter((b) => {
      if (b === c) return false;
      const d = Math.hypot(b.x - c.x, b.y - c.y);
      const k = b.side / c.side;
      return d > 0.85 * c.side && d < 2.1 * c.side && k > 0.62 && k < 1.6;
    });
    for (const p of near)
      for (const q of near) {
        const u = { x: p.x - c.x, y: p.y - c.y };
        const v = { x: q.x - c.x, y: q.y - c.y };
        // u to the right, v down, not too slanted.
        if (u.x <= Math.abs(u.y) * 0.95 || v.y <= 0) continue;
        const lu = Math.hypot(u.x, u.y);
        const lv = Math.hypot(v.x, v.y);
        const cos = (u.x * v.x + u.y * v.y) / (lu * lv);
        if (Math.abs(cos) > 0.5 || lu / lv > 1.8 || lv / lu > 1.8) continue;
        const fit = match(blobs, c, u, v, img);
        if (fit && (!best || fit.score > best.score)) best = fit;
      }
  }
  return best;
}

function match(
  blobs: Blob[],
  c: Blob,
  u: Point,
  v: Point,
  img: Frame,
): Fit | null {
  const step = Math.min(Math.hypot(u.x, u.y), Math.hypot(v.x, v.y));
  const hits: { i: number; j: number; b: Blob }[] = [];
  let off = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const x = c.x + i * u.x + j * v.x;
      const y = c.y + i * u.y + j * v.y;
      if (x < 0 || y < 0 || x >= img.width || y >= img.height) return null;
      let hit: Blob | null = null;
      let d = 0.3 * step;
      for (const b of blobs) {
        const e = Math.hypot(b.x - x, b.y - y);
        const k = b.side / c.side;
        if (e < d && k > 0.55 && k < 1.7) {
          d = e;
          hit = b;
        }
      }
      if (hit) {
        hits.push({ i, j, b: hit });
        off += d / step;
      }
    }
  if (hits.length < 6) return null;
  // Every row and every column has to be there: six in two rows may be half of two sides.
  for (const k of [-1, 0, 1])
    if (!hits.some((h) => h.i === k) || !hits.some((h) => h.j === k))
      return null;
  // Two squares more in line, as big and as far: this is half of one side and half of another.
  for (const [i, j] of [
    [2, 0],
    [-2, 0],
    [0, 2],
    [0, -2],
  ] as const) {
    let more = 0;
    for (const k of [-1, 0, 1]) {
      const x = c.x + (i || k) * u.x + (j || k) * v.x;
      const y = c.y + (i || k) * u.y + (j || k) * v.y;
      if (
        blobs.some(
          (b) =>
            Math.hypot(b.x - x, b.y - y) < 0.25 * step &&
            b.side / c.side > 0.7 &&
            b.side / c.side < 1.45,
        )
      )
        more++;
    }
    if (more > 1) return null;
  }
  // The grid that best goes through all of them.
  const fit = (get: (b: Blob) => number) => {
    const n = hits.length;
    const m = [
      [n, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    const r = [0, 0, 0];
    for (const { i, j, b } of hits) {
      const w = [1, i, j];
      for (let a = 0; a < 3; a++) {
        r[a]! += w[a]! * get(b);
        for (let e = 0; e < 3; e++) if (a || e) m[a]![e]! += w[a]! * w[e]!;
      }
    }
    return solve3(m, r);
  };
  const X = fit((b) => b.x);
  const Y = fit((b) => b.y);
  if (!X || !Y) return null;
  const spread =
    hits.reduce((s, h) => s + Math.abs(Math.log(h.b.side / c.side)), 0) /
    hits.length;
  return {
    centre: { x: X[0]!, y: Y[0]! },
    right: { x: X[1]!, y: Y[1]! },
    down: { x: X[2]!, y: Y[2]! },
    seen: hits.length,
    // More squares first, then better placed, more alike and larger (the side that faces the camera).
    score:
      hits.length -
      (8 * off) / hits.length -
      2 * spread +
      (3 * step) / img.height,
  };
}

function solve3(m: number[][], r: number[]): number[] | null {
  const a = m.map((row, i) => [...row, r[i]!]);
  for (let i = 0; i < 3; i++) {
    let p = i;
    for (let k = i + 1; k < 3; k++)
      if (Math.abs(a[k]![i]!) > Math.abs(a[p]![i]!)) p = k;
    [a[i], a[p]] = [a[p]!, a[i]!];
    const d = a[i]![i]!;
    if (Math.abs(d) < 1e-9) return null;
    for (let k = 0; k < 3; k++) {
      if (k === i) continue;
      const f = a[k]![i]! / d;
      for (let e = i; e < 4; e++) a[k]![e]! -= f * a[i]![e]!;
    }
  }
  return a.map((row, i) => row[3]! / row[i]!);
}

const middle = (l: number[]): number => l.sort((a, b) => a - b)[l.length >> 1]!;

/** The colour of each cell: the middle one of a patch, so glare and a logo do not count. */
function describe(img: Frame, f: Fit): Found {
  const cells = [-1, 0, 1].flatMap((j) =>
    [-1, 0, 1].map((i) => {
      const at = {
        x: f.centre.x + i * f.right.x + j * f.down.x,
        y: f.centre.y + i * f.right.y + j * f.down.y,
      };
      const rgb: [number[], number[], number[]] = [[], [], []];
      for (let a = -3; a <= 3; a++)
        for (let b = -3; b <= 3; b++) {
          const x = Math.round(at.x + (a * f.right.x + b * f.down.x) * 0.08);
          const y = Math.round(at.y + (a * f.right.y + b * f.down.y) * 0.08);
          if (x < 0 || y < 0 || x >= img.width || y >= img.height) continue;
          const k = (y * img.width + x) * 4;
          rgb.forEach((l, c) => l.push(img.data[k + c]!));
        }
      const [r, g, b] = rgb.map((l) => middle(l) || 0) as [
        number,
        number,
        number,
      ];
      return { at, color: toLab(r, g, b) };
    }),
  );
  return { cells, right: f.right, down: f.down, seen: f.seen };
}
