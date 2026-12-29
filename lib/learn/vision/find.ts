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
  /** How many have a strong colour, which neither a shirt nor a wall has. */
  vivid: number;
  /** Sure to be a cube even with no colours: the gaps between its pieces were seen. */
  gaps: boolean;
  /** Found by following the last one, not by looking for it: a wrong one could go on for ever that way. */
  followed: boolean;
};

type Blob = { x: number; y: number; area: number; side: number };

/** How different two neighbouring pixels are to be an edge. Several, since light and cubes vary. */
const EDGES = [9, 16, 28];

/**
 * Finds a side of a cube in two steps. First, places it may be: flat patches between edges that are square
 * (the idea of qbr and similar projects, without their contour library), taken by twos and threes as part
 * of a grid of nine. Then each grid is laid on the picture and judged as a whole: nine flat cells, an edge
 * all round and an edge wherever two neighbours differ. That way a cube without black borders counts too,
 * where neighbours of one colour melt into one patch, and so does one with a finger over a corner.
 * `before` is where it was a moment ago: it is tried first, which keeps it steady while it moves.
 */
export function findSide(img: Frame, before?: Found | null): Found | null {
  const grad = edges(img);
  const each = EDGES.map((limit) =>
    squares(grad, img.width, img.height, limit),
  );
  const blobs = unique(each.flat());
  // Six or more squares in their place leave no doubt.
  let clear: Fit | null = null;
  for (const list of [...each, blobs]) {
    const fit = lattice(list, img);
    if (fit && (!clear || fit.score > clear.score)) clear = fit;
  }
  if (clear) return describe(img, { ...clear, flat: clear.seen });
  const look = (g: Grid) => judge(img, grad, g);
  if (before) {
    const g = settle(
      { centre: before.cells[4]!.at, right: before.right, down: before.down },
      look,
      0.14,
    );
    if (g.score > STAY && !straddles(img, grad, g))
      return { ...describe(img, g), followed: true };
  }
  const top: Judged[] = [];
  const tried = new Set<string>();
  const attempt = (g: Grid) => {
    const { centre: c, right: u, down: v } = g;
    // The same grid comes up from each of its squares.
    const key = [c.x, c.y, u.x * 2, u.y * 2, v.x * 2, v.y * 2]
      .map((n) => Math.round(n / 3))
      .join();
    if (tried.has(key) || !flattish(img, g)) return;
    tried.add(key);
    const seen = look(g);
    if (seen.score < 5 || (top.length > 5 && seen.score <= top.at(-1)!.score))
      return;
    top.push(seen);
    top.sort((a, b) => b.score - a.score);
    top.length = Math.min(top.length, 6);
  };
  for (const g of grids(blobs)) attempt(g);
  if (!top.length || top[0]!.score < FOUND)
    for (const g of coloured(img)) attempt(g);
  let best: Judged | null = null;
  for (const g of top) {
    const fine = settle(g, look, 0.07);
    fine.score += 0.35 * squaresIn(blobs, fine);
    if (
      fine.score > (best?.score ?? FOUND + 0.4) &&
      !straddles(img, grad, fine)
    )
      best = fine;
  }
  return best && describe(img, best);
}

/** The centre of a side and one sticker to the right and down. */
type Grid = { centre: Point; right: Point; down: Point };
/** Of 15: nine for the cells, five for the edge round them and a little for the size. */
type Judged = Grid & { score: number; flat: number; gaps?: boolean };
const FOUND = 11.6;
const STAY = 10.9;
/** The largest sticker, as a part of the height: the whole cube has to fit. */
const MOST = 0.24;

const len = (p: Point) => Math.hypot(p.x, p.y);

const ANGLES = [0, 0.15, -0.15, 0.3, -0.3, 0.5, -0.5, 0.7];

/** Grids of nine that go through two or three of the squares. */
function* grids(blobs: Blob[]): Generator<Grid> {
  const all = blobs.slice(0, 40);
  // A finished side without borders is one large square.
  for (const c of all) {
    if (c.side < 36) continue;
    for (const part of [3, 2.8])
      for (const angle of ANGLES) {
        const [x, y] = [
          (c.side / part) * Math.cos(angle),
          (c.side / part) * Math.sin(angle),
        ];
        yield { centre: c, right: { x, y }, down: { x: -y, y: x } };
      }
  }
  for (const c of all) {
    const near = all.filter((b) => {
      const k = b.side / c.side;
      const d = Math.hypot(b.x - c.x, b.y - c.y);
      return (
        b !== c && k > 0.62 && k < 1.6 && d > 0.8 * c.side && d < 3.1 * c.side
      );
    });
    const axes: [Point, Point][] = [];
    for (const p of near) {
      const d = { x: p.x - c.x, y: p.y - c.y };
      // As if the side faced the camera: the other axis is this one turned. In line, two apart or across.
      for (const u of [
        d,
        { x: d.x / 2, y: d.y / 2 },
        { x: (d.x + d.y) / 2, y: (d.y - d.x) / 2 },
      ]) {
        const k = len(u) / c.side;
        if (k > 0.95 && k < 1.55) axes.push([u, { x: -u.y, y: u.x }]);
      }
      if (len(d) > 2.1 * c.side) continue;
      for (const q of near) {
        const v = { x: q.x - c.x, y: q.y - c.y };
        const k = len(v) / len(d);
        if (len(v) > 2.1 * c.side || k > 1.8 || k < 0.55) continue;
        if (Math.abs(d.x * v.x + d.y * v.y) < 0.5 * len(d) * len(v))
          axes.push([d, v]);
      }
    }
    for (const axis of axes) {
      const straight = upright(...axis);
      if (!straight) continue;
      const [u, v] = straight;
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
          yield {
            centre: { x: c.x + i * u.x + j * v.x, y: c.y + i * u.y + j * v.y },
            right: u,
            down: v,
          };
    }
  }
}

/**
 * Whether a pixel has the colour of a sticker that is not white: strong, and not the one of skin, which is a
 * pale orange.
 */
export function vivid(r: number, g: number, b: number): boolean {
  const most = Math.max(r, g, b);
  const least = Math.min(r, g, b);
  const strong = (most - least) / most;
  if (most < 40 || strong < 0.3) return false;
  const warm = r === most && g >= b;
  return !(warm && strong < 0.6 && g < 0.86 * r);
}

/**
 * Grids over the patches of strong colour. In a cube without borders whole rows melt together and with the
 * fingers, so there may be no square to start from; but next to a wall or a shirt its colours stand out.
 */
function* coloured({ data, width, height }: Frame): Generator<Grid> {
  const T = 4;
  const [w, h] = [Math.floor(width / T), Math.floor(height / T)];
  const on = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let n = 0;
      for (const [a, b] of [
        [0, 0],
        [2, 0],
        [0, 2],
        [2, 2],
      ] as const) {
        const p = ((y * T + b) * width + x * T + a) * 4;
        if (vivid(data[p]!, data[p + 1]!, data[p + 2]!)) n++;
      }
      if (n > 2) on[y * w + x] = 1;
    }
  const patches: number[][] = [];
  for (let s = 0; s < on.length; s++) {
    if (on[s] !== 1) continue;
    const list = [s];
    on[s] = 2;
    for (let k = 0; k < list.length; k++) {
      const p = list[k]!;
      const x = p % w;
      for (const q of [x ? p - 1 : p, x < w - 1 ? p + 1 : p, p - w, p + w])
        if (on[q] === 1) {
          on[q] = 2;
          list.push(q);
        }
    }
    if (list.length > 14) patches.push(list);
  }
  patches.sort((a, b) => b.length - a.length);
  for (const list of patches.slice(0, 2)) {
    const spots = list.filter((_, k) => k % 2 === 0 || list.length < 80);
    for (const cells of [9, 7, 5, 4]) {
      const step = Math.sqrt((list.length * T * T) / cells);
      if (step < 0.05 * height || step > MOST * height) continue;
      for (const angle of ANGLES) {
        const right = { x: step * Math.cos(angle), y: step * Math.sin(angle) };
        const down = { x: -right.y, y: right.x };
        for (const p of spots)
          yield {
            centre: { x: (p % w) * T + 2, y: Math.floor(p / w) * T + 2 },
            right,
            down,
          };
      }
    }
  }
}

/** The same two axes named so that one goes right and the other down. */
function upright(a: Point, b: Point): [Point, Point] | null {
  const flip = (p: Point) => ({ x: -p.x, y: -p.y });
  let [u, v] = Math.abs(a.x) >= Math.abs(b.x) ? [a, b] : [b, a];
  if (u.x < 0) u = flip(u);
  if (v.y < 0) v = flip(v);
  return u.x * v.y - u.y * v.x > 0.45 * len(u) * len(v) ? [u, v] : null;
}

// The points of a cell looked at, as fractions of a sticker. The first five are enough for a quick no.
const DOTS: readonly (readonly [number, number])[] = [
  [0, 0],
  [-0.2, -0.2],
  [0.2, 0.2],
  [0.2, -0.2],
  [-0.2, 0.2],
  [-0.28, 0],
  [0.28, 0],
  [0, -0.28],
  [0, 0.28],
  [-0.28, -0.28],
  [0.28, 0.28],
  [0.28, -0.28],
  [-0.28, 0.28],
];
const ALONG = [-0.28, 0, 0.28];
const ACROSS = [-0.07, 0, 0.07];
const spots = new Int32Array(DOTS.length);
const mids = new Int32Array(9);

const apart = (d: Uint8ClampedArray, p: number, q: number) =>
  Math.abs(d[p]! - d[q]!) +
  Math.abs(d[p + 1]! - d[q + 1]!) +
  Math.abs(d[p + 2]! - d[q + 2]!);

/** Whether most cells are one colour, looking at a few points: throws out nearly all the wrong places. */
function flattish({ data, width, height }: Frame, g: Grid): boolean {
  const { centre: c, right: u, down: v } = g;
  let bad = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      let mid = -1;
      let off = 0;
      for (let k = 0; k < 5; k++) {
        const a = i + DOTS[k]![0] * 1.2;
        const b = j + DOTS[k]![1] * 1.2;
        const x = Math.round(c.x + a * u.x + b * v.x);
        const y = Math.round(c.y + a * u.y + b * v.y);
        if (x < 1 || y < 1 || x >= width - 1 || y >= height - 1) return false;
        const p = (y * width + x) * 4;
        if (k === 0) mid = p;
        else if (apart(data, mid, p) > 75) off++;
      }
      if (off > 1 && ++bad > 2) return false;
    }
  return true;
}

/** How much a place looks like a side of a cube. */
function judge(img: Frame, grad: Uint8Array, g: Grid): Judged {
  const { width, height, data } = img;
  const { centre, right: u, down: v } = g;
  const none = { ...g, score: 0, flat: 0 };
  const [lu, lv] = [len(u), len(v)];
  if (
    Math.min(lu, lv) < 0.05 * height ||
    Math.max(lu, lv) > MOST * height ||
    Math.max(lu, lv) > 1.9 * Math.min(lu, lv) ||
    Math.abs(u.x * v.x + u.y * v.y) > 0.6 * lu * lv
  )
    return none;
  const at = (a: number, b: number): number => {
    const x = Math.round(centre.x + a * u.x + b * v.x);
    const y = Math.round(centre.y + a * u.y + b * v.y);
    return x < 1 || y < 1 || x >= width - 1 || y >= height - 1
      ? -1
      : y * width + x;
  };
  let flat = 0;
  for (let n = 0; n < 9; n++) {
    const i = (n % 3) - 1;
    const j = ((n / 3) | 0) - 1;
    for (let k = 0; k < DOTS.length; k++) {
      const p = at(i + DOTS[k]![0], j + DOTS[k]![1]);
      if (p < 0) return none;
      spots[k] = p * 4;
    }
    // The colour of the cell is the one of its points most others are like, so a logo is not it.
    let most = -1;
    for (let k = 0; k < 3; k++) {
      let same = 0;
      for (const q of spots) if (apart(data, spots[k]!, q) < 66) same++;
      if (same > most) {
        most = same;
        mids[n] = spots[k]!;
      }
    }
    const m = mids[n]!;
    // The plastic between stickers is flat too, but black.
    if (Math.max(data[m]!, data[m + 1]!, data[m + 2]!) > 50)
      flat += Math.min(1, most / 11);
    if (flat < n - 1.5) return none;
  }
  /** How strong the edge is along one side of a cell, 0 to 1. */
  const edge = (a: number, b: number, across: boolean): number => {
    let s = 0;
    for (const t of ALONG) {
      let m = 0;
      for (const o of ACROSS) {
        const p = across ? at(a + o, b + t) : at(a + t, b + o);
        if (p >= 0) m = Math.max(m, grad[p]!);
      }
      s += Math.min(1, m / 22);
    }
    return s / ALONG.length;
  };
  let round = 0;
  let open = 0;
  for (const [d, across] of [
    [-1.5, true],
    [1.5, true],
    [-1.5, false],
    [1.5, false],
  ] as const) {
    let side = 0;
    for (let k = -1; k <= 1; k++)
      side += across ? edge(d, k, true) : edge(k, d, false);
    round += side;
    // A border that is hardly there on one of the four sides: it is off by a row.
    if (side < 1.4) open++;
  }
  let inner = 0;
  let pairs = 0;
  for (let k = 0; k < 3; k++)
    for (let n = 0; n < 2; n++) {
      if (apart(data, mids[k * 3 + n]!, mids[k * 3 + n + 1]!) > 60) {
        pairs++;
        inner += 1 - edge(n - 0.5, k - 1, true);
      }
      if (apart(data, mids[n * 3 + k]!, mids[n * 3 + 3 + k]!) > 60) {
        pairs++;
        inner += 1 - edge(k - 1, n - 0.5, false);
      }
    }
  const base = flat + (5 * round) / 12 - 0.8 * inner;
  if (base < 7.5) return none;
  // What only a cube has are the dark gaps where the rounded corners of four pieces meet.
  const light = (p: number) => data[p]! + data[p + 1]! + data[p + 2]!;
  let gaps = 0;
  for (const a of [-0.5, 0.5])
    for (const b of [-0.5, 0.5]) {
      const p = at(a, b);
      if (p < 0) continue;
      let dark = Infinity;
      for (let y = -2; y <= 2; y++)
        for (let x = -2; x <= 2; x++)
          dark = Math.min(dark, light((p + y * width + x) * 4) || 0);
      const n = (a > 0 ? 1 : 0) + (b > 0 ? 3 : 0);
      const round = [n, n + 1, n + 3, n + 4].map((k) => light(mids[k]!));
      const least = Math.min(...round);
      if (dark < least - 70 || dark < 0.62 * least) gaps++;
    }
  // Without colours side by side it may as well be a shirt or a wall.
  if (pairs < 3 && (gaps < 3 || Math.max(lu, lv) > 1.35 * Math.min(lu, lv)))
    return none;
  // A cell has a strong colour or is white. Skin is neither: one may be a finger, more is a hand.
  let odd = 0;
  let pale = 0;
  for (const m of mids) {
    const [r, g, b] = [data[m]!, data[m + 1]!, data[m + 2]!];
    if (vivid(r, g, b)) continue;
    if (Math.min(r, g, b) < 0.66 * Math.max(r, g, b)) odd++;
    else pale++;
  }
  // White next to colours, and no gaps: more likely what is behind the cube.
  if (odd > 2 || (pale > 2 && pale < 9 && gaps < 2)) return none;
  return {
    ...g,
    flat,
    gaps: gaps > 2,
    score:
      base +
      5 * Math.min(0.25, Math.min(lu, lv) / height) -
      // All of one colour: a finished side, or just as well a shirt. It has to be perfect.
      (pairs ? 0 : 0.3) -
      1.3 * open -
      0.9 * odd +
      0.4 * gaps,
  };
}

/** Moves a grid by small steps while it fits better. */
function settle(from: Grid, look: (g: Grid) => Judged, reach: number): Judged {
  let best = look(from);
  for (let k = reach; k > 0.012; k /= 2)
    for (let again = 0; again < 3; again++) {
      const old = best;
      const { centre: c, right: u, down: v } = best;
      const s = (len(u) + len(v)) / 2;
      const add = (p: Point, x: number, y: number) => ({
        x: p.x + x * s,
        y: p.y + y * s,
      });
      const tries: Grid[] = [];
      for (const d of [k, -k]) {
        tries.push(
          { centre: add(c, d, 0), right: u, down: v },
          { centre: add(c, 0, d), right: u, down: v },
          { centre: c, right: add(u, d * 0.6, 0), down: v },
          { centre: c, right: add(u, 0, d * 0.6), down: v },
          { centre: c, right: u, down: add(v, d * 0.6, 0) },
          { centre: c, right: u, down: add(v, 0, d * 0.6) },
          {
            centre: c,
            right: { x: u.x * (1 + d * 0.6), y: u.y * (1 + d * 0.6) },
            down: { x: v.x * (1 + d * 0.6), y: v.y * (1 + d * 0.6) },
          },
          {
            centre: c,
            right: add(u, (-d * 0.6 * u.y) / s, (d * 0.6 * u.x) / s),
            down: add(v, (-d * 0.6 * v.y) / s, (d * 0.6 * v.x) / s),
          },
        );
      }
      for (const t of tries) {
        const g = look(t);
        if (g.score > best.score) best = g;
      }
      if (best === old) break;
    }
  return best;
}

/** How many of the nine cells are a square patch of their own. */
const squaresIn = (blobs: Blob[], { centre: c, right: u, down: v }: Grid) => {
  const step = (len(u) + len(v)) / 2;
  let n = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const x = c.x + i * u.x + j * v.x;
      const y = c.y + i * u.y + j * v.y;
      if (
        blobs.some(
          (b) =>
            Math.abs(b.x - x) < 0.18 * step &&
            Math.abs(b.y - y) < 0.18 * step &&
            b.side > 0.55 * step &&
            b.side < 1.1 * step,
        )
      )
        n++;
    }
  return n;
};

/** A fourth row as big as the others, with its own edge: it is half of one side and half of another. */
function straddles(img: Frame, grad: Uint8Array, g: Grid): boolean {
  const { centre: c, right: u, down: v } = g;
  const at = (a: number, b: number): number => {
    const x = Math.round(c.x + a * u.x + b * v.x);
    const y = Math.round(c.y + a * u.y + b * v.y);
    return x < 1 || y < 1 || x >= img.width - 1 || y >= img.height - 1
      ? -1
      : y * img.width + x;
  };
  for (const d of [2, -2])
    for (const turned of [false, true]) {
      const spot = (a: number, b: number) => (turned ? at(b, a) : at(a, b));
      const edge = (a: number, b: number, along: boolean) => {
        let s = 0;
        for (const t of ALONG) {
          let m = 0;
          for (const o of [-0.16, -0.08, 0, 0.08, 0.16]) {
            const p = along ? spot(a + t, b + o) : spot(a + o, b + t);
            if (p >= 0) m = Math.max(m, grad[p]!);
          }
          s += Math.min(1, m / 22);
        }
        return s / ALONG.length;
      };
      let flat = 0;
      let colour = 0;
      for (let k = -1; k <= 1; k++) {
        const mid = spot(d, k);
        if (mid < 0) break;
        let off = 0;
        for (const [a, b] of DOTS) {
          const p = spot(d + a, k + b);
          if (p < 0 || apart(img.data, mid * 4, p * 4) > 75) off++;
        }
        if (off < 4) flat++;
        const m = mid * 4;
        if (vivid(img.data[m]!, img.data[m + 1]!, img.data[m + 2]!)) colour++;
      }
      if (flat < 2 || colour < 2) continue;
      const end = d * 1.22;
      const round =
        edge(end, -1, false) +
        edge(end, 0, false) +
        edge(end, 1, false) +
        edge(d, -1.5, true) +
        edge(d, 1.5, true);
      if (round > 3) return true;
    }
  return false;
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
  const large = (height * 3 * MOST) ** 2;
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
  gaps?: boolean;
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
function describe(img: Frame, f: Judged): Found {
  let strong = 0;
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
      if (vivid(r, g, b)) strong++;
      return { at, color: toLab(r, g, b) };
    }),
  );
  return {
    cells,
    right: f.right,
    down: f.down,
    seen: Math.round(f.flat),
    vivid: strong,
    gaps: f.gaps ?? false,
    followed: false,
  };
}
