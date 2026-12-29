import { LETTERS, STICKERS, type Letter, type Vec } from "../cube";
import type { Point } from "../draw";
import { MISS, SIGMA, toLab, usual2, type Frame } from "./color";
import { matrix, OUTSIDE, SEEN, SIDE, type Pose } from "./pose";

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
  size: clamp(p.size, height * 0.045, height * 0.32),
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

/** Lays cubes on a picture and says how well they fit, without knowing their colours. */
export class Fitter {
  private slots: Int32Array;
  private skin: Uint8Array;
  private readonly light: Float32Array;
  private readonly dark: Float32Array;
  /** Pixels that may be white. */
  private readonly pale: Uint8Array;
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
      const skin =
        warm && strong < 0.7 && g > 0.58 * r && g < 0.88 * r && b > 0.3 * r;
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
   * The white side seen straight, which has no colour to look for: four dark holes in a square, with nine flat
   * white stickers round them. Only to draw it: it says nothing of the rest.
   */
  white(): Pose | null {
    const { width: W, height: H, light, dark, pale } = this;
    const holes: Point[] = [];
    for (let y = 8; y < H - 8; y++)
      for (let x = 8; x < W - 8; x++) {
        const i = y * W + x;
        if (light[i]! !== dark[i]! || light[i]! > 150) continue;
        for (const r of [5, 8]) {
          let [least, most] = [1e3, 0];
          for (const o of [-W - 1, -W + 1, W - 1, W + 1]) {
            const at = i + o * r;
            const v = pale[at] ? light[at]! : 0;
            least = Math.min(least, v);
            most = Math.max(most, v);
          }
          if (least < 90 || most > 1.25 * least || light[i]! > 0.72 * least)
            continue;
          if (!holes.some((h) => Math.hypot(h.x - x, h.y - y) < 6))
            holes.push({ x, y });
          break;
        }
        if (holes.length > 60) return null;
      }
    const near = (x: number, y: number, by: number) =>
      holes.find((h) => Math.hypot(h.x - x, h.y - y) < by);
    for (const a of holes)
      for (const b of holes) {
        const [ux, uy] = [b.x - a.x, b.y - a.y];
        const d = Math.hypot(ux, uy);
        // From left to right, so each square comes once.
        if (d < 11 || d > 75 || ux < 0.75 * d) continue;
        const c = near(a.x - uy, a.y + ux, 0.2 * d);
        const e = near(b.x - uy, b.y + ux, 0.2 * d);
        if (!c || !e) continue;
        const [x, y] = [
          (a.x + b.x + c.x + e.x) / 4,
          (a.y + b.y + c.y + e.y) / 4,
        ];
        let sum = 0;
        const all: number[] = [];
        for (const i of [-1, 0, 1])
          for (const j of [-1, 0, 1])
            for (const [s, t] of [
              [0, 0.25],
              [0.25, 0],
              [-0.25, 0],
              [0, -0.25],
            ] as const) {
              const px = Math.round(x + (i + s) * ux - (j + t) * uy);
              const py = Math.round(y + (i + s) * uy + (j + t) * ux);
              const at = py * W + px;
              const ok = px >= 0 && py >= 0 && px < W && py < H && pale[at];
              all.push(ok ? light[at]! : 0);
              sum += all.at(-1)! / 36;
            }
        // A finger may hide a corner.
        if (all.filter((v) => Math.abs(v - sum) > 0.22 * sum).length > 5)
          continue;
        return {
          x,
          y,
          size: d * (1 - 1.5 * DEPTH),
          yaw: 0,
          pitch: 0,
          roll: -Math.atan2(uy, ux),
        };
      }
    return null;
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
