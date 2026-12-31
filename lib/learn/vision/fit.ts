import { LETTERS, STICKERS, type Letter, type Vec } from "../cube";
import type { Point } from "../draw";
import { MISS, SIGMA, toLab, usual2, type Frame } from "./color";
import { matrix, OUTSIDE, project, SEEN, SIDE, type Pose } from "./pose";

/** A cube in the picture, whichever its colours are: where it is and what each of the 27 stickers in view looks like. */
export type Fit = {
  pose: Pose;
  /** How much of the cube was recognised, 0 to 27. */
  score: number;
  /** For each sticker of SEEN, how well each colour explains it (LETTERS order), 0 to 1. */
  odds: Float32Array;
};

/** A patch of strong colour. */
type Patch = { x: number; y: number; area: number };

const DEPTH = 0.05;
const WHITE = LETTERS.indexOf("D");

const grid = (spread: number, list: readonly (readonly [number, number])[]) =>
  SEEN.map((i) => {
    const { p, n } = STICKERS[i]!;
    const axes = [0, 1, 2].filter((a) => n[a] === 0);
    return list.map(([a, b]): Vec => {
      const q = [p[0] + n[0] * 0.5, p[1] + n[1] * 0.5, p[2] + n[2] * 0.5];
      q[axes[0]!]! += a * spread;
      q[axes[1]!]! += b * spread;
      return q as unknown as Vec;
    });
  });
const NINE = [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => [a, b] as const));
const FEW = grid(0.25, [
  [1, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
]).map((l) => Float32Array.from(l.flat()));
const FULL = grid(0.33, NINE).map((l) => Float32Array.from(l.flat()));
const RIM = SEEN.map((_, k) =>
  Float32Array.from(
    OUTSIDE.filter((o) => o.of === k).flatMap((o) => [...o.at]),
  ),
);

/** How well each colour, in any of its shades, explains each of the 32768 colours of a coarse picture. */
let table: Float32Array | null = null;
function shades(): Float32Array {
  if (table) return table;
  table = new Float32Array((1 << 15) * 6);
  for (let i = 0; i < 1 << 15; i++) {
    const lab = toLab(
      (((i >> 10) & 31) << 3) | 4,
      (((i >> 5) & 31) << 3) | 4,
      ((i & 31) << 3) | 4,
    );
    LETTERS.forEach((l, c) => {
      table![i * 6 + c] = Math.log(
        Math.exp(-usual2(lab, l) / (2 * SIGMA * SIGMA)) + 0.03,
      );
    });
  }
  return table;
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));
const limit = (p: Pose, height: number): Pose => ({
  x: p.x,
  y: p.y,
  size: clamp(p.size, height * 0.06, height * 0.32),
  yaw: clamp(p.yaw, -0.1, 1.67),
  pitch: clamp(p.pitch, -0.1, 1.5),
  roll: clamp(p.roll, -0.85, 0.85),
});

/** Where four stickers meet, on each side: there is always a dark hole there, even on a side of one colour. */
const HOLES = [0, 1, 2].map((s) => {
  // The rows of `matrix`: 0 is the right side, 1 the top, 2 the front.
  const out: number[] = [];
  const [a, b] = [0, 1, 2].filter((k) => k !== s) as [number, number];
  const put = (u: number, v: number) => {
    const q = [0, 0, 0];
    q[s] = 1.5;
    q[a] = u;
    q[b] = v;
    out.push(...q);
  };
  for (const u of [-0.5, 0.5])
    for (const v of [-0.5, 0.5]) {
      put(u, v);
      for (const i of [-0.3, 0.3])
        for (const j of [-0.3, 0.3]) put(u + i, v + j);
    }
  return Float32Array.from(out);
});
/** How much the holes count, in stickers. */
const HOLE = 0.5;
/** How much it counts that the two lower rows of the sides are done and yellow is up. */
const DONE = 0.6;
/** Yellow up, the side in front and the one to its right. */
const PAIRS = (["FR", "RB", "BL", "LF"] as const).map(
  (p) => [...p].map((l) => LETTERS.indexOf(l as Letter)) as [number, number],
);
const TOP = SEEN.findIndex((i) => {
  const { p, n } = STICKERS[i]!;
  return n[1] === 1 && p[0] === 0 && p[2] === 0;
});
const LOWER = SEEN.map((i) =>
  STICKERS[i]!.n[1] || STICKERS[i]!.p[1] === 1 ? 0 : 1,
);

/** Inside a sticker, away from its edges. */
const CROSSED = [
  [0, 0.25],
  [0.25, 0],
  [-0.25, 0],
  [0, -0.25],
  [0.2, 0.2],
  [-0.2, -0.2],
] as const;
/** How much it has to look like the white side to be it, and to go on being it. */
const FOUND = 0.6;
const KEPT = 0.42;
/** Up, right, down and left of the side in front. */
const BESIDE = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;
/** More dark dots than these are the pattern of something else. */
const MOST_HOLES = 160;

/** The same, or leaning to the other side. */
const leaning = (pose: Pose, way: number): Pose => ({
  ...pose,
  yaw: way * pose.yaw,
  pitch: way * pose.pitch,
});

/** The pose of a side in front, from its middle and the way from a sticker to the next one, right and up. */
function slanted(at: Point, u: Point, v: Point): Pose {
  const up = Math.hypot(v.x, v.y);
  // Up in the picture is less y. Of u: what goes along v and what goes across.
  const along = (u.x * v.x + u.y * v.y) / up;
  const across = Math.abs(u.x * v.y - u.y * v.x) / up;
  const sum = up * up + across * across + along * along;
  const size = Math.sqrt(
    (sum + Math.sqrt(Math.max(0, sum * sum - 4 * (up * across) ** 2))) / 2,
  );
  const pose = {
    x: 0,
    y: 0,
    size: size * (1 - 1.5 * DEPTH),
    yaw: Math.acos(Math.min(1, across / size)) * (along > 0 ? -1 : 1),
    pitch: Math.acos(Math.min(1, up / size)),
    roll: Math.atan2(-v.x, -v.y),
  };
  const middle = project(pose, matrix(pose), 0, 0, 1.5);
  return { ...pose, x: at.x - middle.x, y: at.y - middle.y };
}

/** Lays cubes on a picture and says how well they fit, without knowing their colours. */
export class Fitter {
  private slots: Int32Array;
  private skin: Uint8Array;
  private readonly light: Float32Array;
  private readonly dark: Float32Array;
  /** Pixels that may be white. */
  private readonly pale: Uint8Array;
  /** The holes found, while they are being looked at. */
  private readonly holes: Uint8Array;
  private readonly lower = new Float32Array(12);
  private sum = new Float32Array(6);

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.slots = new Int32Array(width * height);
    this.skin = new Uint8Array(width * height);
    this.light = new Float32Array(width * height);
    this.dark = new Float32Array(width * height);
    this.pale = new Uint8Array(width * height);
    this.holes = new Uint8Array(width * height);
  }

  /** How many pixels have a strong colour that is not skin, in blocks of four. */
  readonly mask = { w: 0, h: 0, on: new Uint8Array(0) };

  load(img: Frame) {
    const d = img.data;
    const [w, h] = [img.width >> 2, img.height >> 2];
    const on = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < this.slots.length; i++, p += 4) {
      const [r, g, b] = [d[p]!, d[p + 1]!, d[p + 2]!];
      this.slots[i] = (((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)) * 6;
      this.light[i] = 0.3 * r + 0.59 * g + 0.11 * b + 8;
      const most = Math.max(r, g, b);
      const strong = most ? (most - Math.min(r, g, b)) / most : 0;
      this.pale[i] = strong < 0.24 ? 1 : 0;
      const warm = r === most && g >= b;
      // An orange sticker is as warm as a hand, but its colour is stronger.
      const skin =
        warm && strong < 0.58 && g > 0.58 * r && g < 0.88 * r && b > 0.3 * r;
      this.skin[i] = skin ? 1 : 0;
      if (most > 40 && strong > 0.33 && !skin) {
        const x = (i % img.width) >> 2;
        const y = ((i / img.width) | 0) >> 2;
        if (x < w && y < h) on[y * w + x]!++;
      }
    }
    Object.assign(this.mask, { w, h, on });
    const { light, dark, width: W } = this;
    for (let i = W + 1; i < light.length - W - 1; i++) {
      let least = light[i]!;
      for (const o of [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1])
        if (light[i + o]! < least) least = light[i + o]!;
      dark[i] = least;
    }
  }

  /** How well a pose fits. With `odds`, also what each sticker looks like. */
  score(p: Pose, area: number, points = FEW, odds?: Float32Array): number {
    const m = matrix(p);
    const { width: W, height: H, slots, skin, sum } = this;
    const S = shades();
    const w = [side(m[6]), side(m[7]), side(m[8])];
    const near = [m[6], m[7], m[8]].map((c) => Math.max(0, c));
    let total = 0;
    let covered = 0;
    let done = 0;
    const { lower } = this;
    lower.fill(0);
    for (let k = 0; k < 27; k++) {
      const weight = w[SIDE[k]!]!;
      if (weight === 0) {
        odds?.fill(0, k * 6, k * 6 + 6);
        continue;
      }
      const pts = points[k]!;
      const n = pts.length / 3;
      sum.fill(0);
      let out = 0;
      let hid = 0;
      for (let i = 0; i < pts.length; i += 3) {
        const [x, y, z] = [pts[i]!, pts[i + 1]!, pts[i + 2]!];
        const f = p.size / (1 - (m[6] * x + m[7] * y + m[8] * z) * DEPTH);
        const px = Math.round(p.x + f * (m[0] * x + m[1] * y + m[2] * z));
        const py = Math.round(p.y - f * (m[3] * x + m[4] * y + m[5] * z));
        if (px < 0 || py < 0 || px >= W || py >= H) {
          out++;
          for (let c = 0; c < 6; c++) sum[c]! += MISS;
          continue;
        }
        const at = py * W + px;
        const s = slots[at]!;
        if (skin[at]) {
          hid++;
          for (let c = 0; c < 6; c++) sum[c]! += MISS;
        } else for (let c = 0; c < 6; c++) sum[c]! += S[s + c]!;
      }
      let best = 0;
      for (let c = 1; c < 6; c++) if (sum[c]! > sum[best]!) best = c;
      const v = Math.max(0, 1 - sum[best]! / n / MISS);
      if (odds)
        for (let c = 0; c < 6; c++)
          odds[k * 6 + c] = Math.max(0, 1 - sum[c]! / n / MISS) * weight;
      let value = v * v * (best === WHITE ? 0.45 : 1);
      if (out === n) value = 0;
      // The colour going on past the edge: the cube is larger than this.
      const rim = RIM[k]!;
      for (let i = 0; i < rim.length; i += 3) {
        const [x, y, z] = [rim[i]!, rim[i + 1]!, rim[i + 2]!];
        const f = p.size / (1 - (m[6] * x + m[7] * y + m[8] * z) * DEPTH);
        const px = Math.round(p.x + f * (m[0] * x + m[1] * y + m[2] * z));
        const py = Math.round(p.y - f * (m[3] * x + m[4] * y + m[5] * z));
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        const s = S[slots[py * W + px]! + best]!;
        value -= 0.6 * v * Math.max(0, 1 - s / MISS);
      }
      const area = near[SIDE[k]!]!;
      total += area * value;
      covered += (area * hid) / n;
      if (LOWER[k])
        for (let c = 0; c < 6; c++) {
          const o = Math.max(0, 1 - sum[c]! / n / MISS);
          lower[(SIDE[k] === 0 ? 6 : 0) + c]! += area * o * o;
        }
      if (k === TOP) {
        const o = Math.max(0, 1 - sum[0]! / n / MISS);
        done += area * o * o;
      }
    }
    let sides = 0;
    for (const [f, r] of PAIRS)
      sides = Math.max(sides, lower[f]! + lower[6 + r]!);
    done += sides;
    let holes = 0;
    const { light, dark } = this;
    for (let s = 0; s < 3; s++) {
      if (near[s]! < 0.2) continue;
      const list = HOLES[s]!;
      for (let q = 0; q < list.length; q += 15) {
        let [least, round] = [0, 0];
        for (let i = q; i < q + 15; i += 3) {
          const [x, y, z] = [list[i]!, list[i + 1]!, list[i + 2]!];
          const f = p.size / (1 - (m[6] * x + m[7] * y + m[8] * z) * DEPTH);
          const px = Math.round(p.x + f * (m[0] * x + m[1] * y + m[2] * z));
          const py = Math.round(p.y - f * (m[3] * x + m[4] * y + m[5] * z));
          if (px < 0 || py < 0 || px >= W || py >= H) {
            least = 1e3;
            break;
          }
          const at = py * W + px;
          if (i === q) least = skin[at] ? 1e3 : dark[at]!;
          else round += light[at]! / 4;
        }
        if (least < round)
          holes +=
            near[s]! *
            Math.min(1, Math.max(0, (1 - least / round - 0.08) / 0.3));
      }
    }
    // What the cube explains against all it takes and all the colour there is: neither too small nor too large.
    const s2 = p.size * p.size;
    const all = near[0]! + near[1]! + near[2]!;
    const full = 9 * all - 0.65 * covered;
    return (
      (2 * s2 * (total + HOLE * holes + DONE * done)) /
      (s2 *
        (full +
          4 * HOLE * all +
          DONE * (6 * (near[0]! + near[2]!) + near[1]!)) +
        area)
    );
  }

  /** Moves a pose a little at a time while it fits better. */
  settle(
    p: Pose,
    area: number,
    points = FEW,
    rounds = 14,
    step = 1,
  ): { pose: Pose; score: number } {
    let pose = p;
    let best = this.score(pose, area, points);
    const steps: Record<keyof Pose, number> = {
      x: 0.35 * p.size * step,
      y: 0.35 * p.size * step,
      size: 0.1 * p.size * step,
      yaw: 0.18 * step,
      pitch: 0.18 * step,
      roll: 0.14 * step,
    };
    const keys = Object.keys(steps) as (keyof Pose)[];
    for (let r = 0; r < rounds; r++) {
      let moved = false;
      for (const k of keys)
        for (const way of [1, -1]) {
          const next = limit(
            { ...pose, [k]: pose[k] + way * steps[k] },
            this.height,
          );
          const s = this.score(next, area, points);
          if (s > best + 1e-4) {
            best = s;
            pose = next;
            moved = true;
            break;
          }
        }
      if (!moved) {
        for (const k of keys) steps[k] *= 0.55;
        if (steps.x < 0.4) break;
      }
    }
    return { pose, score: best };
  }

  /** Where there may be a cube: patches of strong colour. */
  private patches(): Patch[] {
    const { w, h, on } = this.mask;
    const seen = new Uint8Array(on.length);
    const out: Patch[] = [];
    for (let s = 0; s < on.length; s++) {
      if (seen[s] || on[s]! < 9) continue;
      const list = [s];
      seen[s] = 1;
      let [sx, sy] = [0, 0];
      for (let i = 0; i < list.length; i++) {
        const c = list[i]!;
        const [x, y] = [c % w, (c / w) | 0];
        sx += x;
        sy += y;
        for (let b = -2; b <= 2; b++)
          for (let a = -2; a <= 2; a++) {
            const [u, v] = [x + a, y + b];
            if (u < 0 || v < 0 || u >= w || v >= h) continue;
            const q = v * w + u;
            if (seen[q] || on[q]! < 9) continue;
            seen[q] = 1;
            list.push(q);
          }
      }
      if (list.length > 12)
        out.push({
          x: (sx / list.length) * 4 + 2,
          y: (sy / list.length) * 4 + 2,
          area: list.length * 16,
        });
    }
    return out.sort((a, b) => b.area - a.area).slice(0, 3);
  }

  /** The cube where it was a moment ago, or a little further. */
  track(before: Pose): Fit | null {
    const from = (c: Patch) => Math.hypot(c.x - before.x, c.y - before.y);
    const [patch] = this.patches().sort((a, b) => from(a) - from(b));
    if (!patch) return null;
    const { pose } = this.settle(before, patch.area, FULL, 10, 0.5);
    return this.fit(pose, patch.area);
  }

  /** Looks for a cube all over the picture. */
  search(): Fit | null {
    type Try = { pose: Pose; score: number; area: number };
    const list: Try[] = [];
    const patches = this.patches();
    const tries: Try[] = [];
    for (const c of patches)
      for (const grow of [1, 1.3, 1.7])
        for (const pitch of [0.2, 0.55, 0.9])
          for (const yaw of [0.05, 0.4, 0.8, 1.2])
            for (const roll of [-0.4, 0, 0.4])
              for (const [dx, dy] of [
                [0, 0],
                [0, 1],
                [1, 0],
                [-1, 0],
                [0, -1],
              ] as const) {
                const m = matrix({ x: 0, y: 0, size: 1, yaw, pitch, roll });
                const size = Math.sqrt(
                  (c.area * grow) / 9 / (m[6] + m[7] + m[8]),
                );
                const pose = limit(
                  {
                    x: c.x + dx * size * 0.7,
                    y: c.y + dy * size * 0.7,
                    size,
                    yaw,
                    pitch,
                    roll,
                  },
                  this.height,
                );
                tries.push({
                  pose,
                  area: c.area,
                  score: this.score(pose, c.area),
                });
              }
    tries.sort((a, b) => b.score - a.score);
    const kept: Pose[] = [];
    for (const t of tries) {
      if (kept.length > 11) break;
      if (kept.some((k) => near(k, t.pose))) continue;
      kept.push(t.pose);
      list.push({ ...this.settle(t.pose, t.area, FEW, 12), area: t.area });
    }
    list.sort((a, b) => b.score - a.score);
    const fine = list
      .slice(0, 3)
      .map(({ pose, area }) =>
        this.fit(this.settle(pose, area, FULL, 12, 0.5).pose, area),
      );
    return fine.reduce<Fit | null>(
      (a, b) => (a && a.score >= b.score ? a : b),
      null,
    );
  }

  /**
   * The white side when it is the one in front. It has little or no strong colour to look for, so it is found by
   * its shape: four dark holes in a square, slanted if the side is, round a white middle, with a plain sticker on
   * every side of them. What is behind the cube does not matter. Where it was a moment ago less is enough.
   */
  white(before: Pose | null = null): Fit | null {
    const { width: W, holes } = this;
    const list = this.findHoles();
    let best: { at: Point; u: Point; v: Point; value: number } | null = null;
    for (const a of list)
      for (const b of list) {
        const u = { x: b.x - a.x, y: b.y - a.y };
        const d = Math.hypot(u.x, u.y);
        // From left to right, so each square comes once.
        if (d < 9 || d > 75 || u.x < 0.7 * d) continue;
        const reach = Math.ceil(1.15 * d);
        for (const c of list) {
          const v = { x: c.x - a.x, y: c.y - a.y };
          if (v.y >= 0 || -v.y > reach) continue;
          const e = Math.hypot(v.x, v.y);
          const slant = Math.abs(u.x * v.x + u.y * v.y) / (d * e);
          if (e < 9 || e < 0.6 * d || d < 0.6 * e || slant > 0.42) continue;
          const by = Math.max(2, Math.round(0.13 * Math.min(d, e)));
          const far = this.holeNear(b.x + v.x, b.y + v.y, by);
          if (!far) continue;
          const at = {
            x: a.x + (u.x + v.x) / 2,
            y: a.y + (u.y + v.y) / 2,
          };
          const middle = Math.round(at.y) * W + Math.round(at.x);
          if (!this.pale[middle] || this.light[middle]! < 80) continue;
          // The holes of a cube are black; a fold in the clothes is only a shade.
          const black = [a, b, c, far].map(
            (h) => this.light[h.y * W + h.x]! / this.light[middle]!,
          );
          if (Math.max(...black) > 0.68) continue;
          const same =
            before !== null &&
            Math.hypot(at.x - before.x, at.y - before.y) < 1.2 * before.size &&
            Math.abs(Math.max(d, e) / before.size - 1) < 0.35;
          const least = Math.max(best?.value ?? 0, same ? KEPT : FOUND);
          const plain = this.plain(at, u, v);
          if (plain <= least) continue;
          const value = plain * this.smooth(at, u, v);
          if (value > least) best = { at, u, v, value };
        }
      }
    for (const h of list) holes[h.y * W + h.x] = 0;
    if (!best) return null;
    const pose = slanted(best.at, best.u, best.v);
    return { ...this.fit(pose, 0), score: best.value };
  }

  /** The whole cube that fits best where a side was found: that one does not say which way it leans. */
  around(side: Pose): Fit | null {
    const all = [1, -1]
      .flatMap((way) => this.track(leaning(side, way)) ?? [])
      .filter(
        ({ pose: { x, y } }) =>
          Math.hypot(x - side.x, y - side.y) < 1.5 * side.size,
      );
    return all.reduce<Fit | null>(
      (a, b) => (a && a.score >= b.score ? a : b),
      null,
    );
  }

  /**
   * The sides next to the one in front that show a little, by the colour of their middle: up, right, down and left.
   * A side alone does not say which way it leans, so both are tried, and its place is only known to half a sticker:
   * the whole cube that fits best there says it better.
   */
  beside(pose: Pose): (Letter | null)[] {
    const { width: W, height: H, slots, skin } = this;
    const S = shades();
    const found = [0, 1, 2, 3].map(() => ({ c: -1, v: 0.6 }));
    pose = this.around(pose)?.pose ?? pose;
    for (const way of [1, -1]) {
      const p = leaning(pose, way);
      const middle = project(pose, matrix(pose), 0, 0, 1.5);
      const moved = project(p, matrix(p), 0, 0, 1.5);
      p.x += middle.x - moved.x;
      p.y += middle.y - moved.y;
      const m = matrix(p);
      BESIDE.forEach(([x, y], k) => {
        if (m[6] * x + m[7] * y < 0.2) return;
        const sum = new Float32Array(6);
        for (const [s, t] of CROSSED) {
          const q = project(p, m, 1.5 * x + s * y, 1.5 * y + s * x, t);
          const [px, py] = [Math.round(q.x), Math.round(q.y)];
          const at = py * W + px;
          const out = px < 0 || py < 0 || px >= W || py >= H || skin[at];
          for (let c = 0; c < 6; c++)
            sum[c]! += out ? MISS : S[slots[at]! + c]!;
        }
        const top = Math.max(...sum);
        const v = 1 - top / CROSSED.length / MISS;
        if (v > found[k]!.v) found[k] = { c: sum.indexOf(top), v };
      });
    }
    return found.map(({ c }) => LETTERS[c] ?? null);
  }

  /** How much of what is between those stickers is not darker than them, from 0 to 1: in clothes it is folds. */
  private smooth(at: Point, u: Point, v: Point): number {
    const { width: W, height: H, light, dark } = this;
    const spot = (i: number, j: number) => {
      const x = Math.round(at.x + i * u.x + j * v.x);
      const y = Math.round(at.y + i * u.y + j * v.y);
      return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x;
    };
    let good = 0;
    for (const g of [-0.5, 0.5])
      for (const c of [-1, 0, 1])
        for (const e of [c - 0.2, c + 0.2])
          for (const across of [false, true]) {
            const [a, b, m] = [g - 0.3, g + 0.3, g].map((k) =>
              across ? spot(e, k) : spot(k, e),
            ) as [number, number, number];
            if (a < 0 || b < 0 || m < 0) continue;
            if (dark[m]! >= 0.93 * Math.min(light[a]!, light[b]!)) good++;
          }
    return good / 24;
  }

  /** The dark dots with something lighter on their four sides. */
  private findHoles(): Point[] {
    const { width: W, height: H, light, dark, pale, holes } = this;
    const list: Point[] = [];
    for (let y = 9; y < H - 9; y++)
      for (let x = 9; x < W - 9; x++) {
        const i = y * W + x;
        if (light[i]! !== dark[i]! || light[i]! > 160) continue;
        for (const r of [4, 7]) {
          let [least, white] = [1e3, 0];
          for (const o of [-W - 1, -W + 1, W - 1, W + 1]) {
            const at = i + o * r;
            least = Math.min(least, light[at]!);
            if (pale[at] && light[at]! > 80) white++;
          }
          // The middle one is white, whichever the rest are.
          if (!white || light[i]! > 0.78 * least || least - light[i]! < 14)
            continue;
          if (!this.holeNear(x, y, 3)) {
            holes[i] = 1;
            list.push({ x, y });
          }
          break;
        }
        if (list.length === MOST_HOLES) return list;
      }
    return list;
  }

  private holeNear(x: number, y: number, by: number): Point | null {
    const { width: W, height: H, holes } = this;
    const [cx, cy] = [Math.round(x), Math.round(y)];
    for (let j = Math.max(0, cy - by); j <= Math.min(H - 1, cy + by); j++)
      for (let i = Math.max(0, cx - by); i <= Math.min(W - 1, cx + by); i++)
        if (holes[j * W + i]) return { x: i, y: j };
    return null;
  }

  /** How much nine stickers there look like that, from 0 to 1, if the one in the middle is white. */
  private plain(at: Point, u: Point, v: Point): number {
    const { width: W, height: H, slots, skin, light, sum } = this;
    const S = shades();
    let total = 0;
    for (let k = 0; k < 9; k++) {
      // The middle first: it is the one that has to be white.
      const cell = (k + 4) % 9;
      const [i, j] = [(cell % 3) - 1, ((cell / 3) | 0) - 1];
      sum.fill(0);
      let [least, most] = [1e3, 0];
      for (const [s, t] of CROSSED) {
        const x = Math.round(at.x + (i + s) * u.x + (j + t) * v.x);
        const y = Math.round(at.y + (i + s) * u.y + (j + t) * v.y);
        const p = y * W + x;
        if (x < 0 || y < 0 || x >= W || y >= H || skin[p]) {
          for (let c = 0; c < 6; c++) sum[c]! += MISS;
          continue;
        }
        least = Math.min(least, light[p]!);
        most = Math.max(most, light[p]!);
        for (let c = 0; c < 6; c++) sum[c]! += S[slots[p]! + c]!;
      }
      const top = Math.max(...sum);
      if (k === 0 && sum[WHITE]! < top) return 0;
      if (most < 1.4 * least)
        total += Math.max(0, 1 - top / CROSSED.length / MISS) / 9;
    }
    return total;
  }

  private fit(pose: Pose, area: number): Fit {
    const odds = new Float32Array(27 * 6);
    return { pose, score: this.score(pose, area, FULL, odds), odds };
  }
}

const near = (a: Pose, b: Pose) =>
  Math.hypot(a.x - b.x, a.y - b.y) < 0.4 * a.size &&
  Math.abs(a.yaw - b.yaw) < 0.3 &&
  Math.abs(a.pitch - b.pitch) < 0.25 &&
  Math.abs(a.roll - b.roll) < 0.3;

/** A side seen edge-on says nothing. */
const side = (c: number) => Math.max(0, Math.min(1, (c - 0.1) / 0.3));
