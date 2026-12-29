import { LETTERS, letterAt, type Cube } from "../cube";
import {
  ColorTable,
  DEFAULT_REFS,
  distance2,
  labAt,
  MISS,
  type Frame,
  type Lab,
  type Refs,
} from "./color";
import {
  facing,
  guidePose,
  limit,
  matrix,
  POINTS,
  project,
  seenIndex,
  SIDE,
  type Pose,
  type View,
} from "./pose";

/** What a cube would show the camera: the colour (index in LETTERS) of each of the 27 seen stickers. */
type Look = Uint8Array;

export type Reading = {
  pose: Pose;
  /** 0 to 1: how much of what is seen the best guess explains. */
  quality: number;
  /** The score of each guess, higher is better; a difference of 3 is one clearly different sticker. */
  scores: number[];
};

const N = 27;
// A sticker has to match better than this to help a pose, so a pose off the cube scores below zero.
const BASE = -1.6;

/**
 * Finds the cube in each frame given what it may look like. It does not look for edges: it moves a 3D
 * cube over the picture until the colours under its stickers fit one of the guesses, starting from
 * where it was a moment ago. That is what makes the hidden side count: a turn of the back changes the
 * back row of the top and of the side, and only one guess explains those stickers.
 */
export class Tracker {
  pose: Pose;
  /** True once it has the cube; until then it searches round the guide. */
  locked = false;
  readonly table: ColorTable;
  private readonly seen: number[];
  private readonly cell = new Float32Array(N * 6);
  private readonly weight = new Float32Array(N);
  private lost = 0;
  private missed = 0;
  /** The last pose that surely had the cube: where to look again when a turn drags the pose along. */
  private good: Pose;
  private seed = 1;

  constructor(
    readonly view: View,
    private readonly width: number,
    private readonly height: number,
    refs: Refs = DEFAULT_REFS,
  ) {
    this.seen = seenIndex(view);
    this.table = new ColorTable(refs);
    this.pose = guidePose(width, height);
    this.good = this.pose;
  }

  look(cube: Cube): Look {
    return Uint8Array.from(this.seen, (i) =>
      LETTERS.indexOf(letterAt(cube, i)),
    );
  }

  /** Reads a frame. `guesses` are the cubes it may be now; the pose is fitted to whichever fits best. */
  read(img: Frame, guesses: readonly Cube[]): Reading {
    const looks = guesses.map((c) => this.look(c));
    let best = 0;
    let quality = 0;
    const measure = () => {
      this.sample(img, this.pose);
      best = this.argmax(looks);
      quality = this.quality(looks[best]!);
    };
    if (this.locked) this.refine(img, looks, 90, 1);
    else this.acquire(img, looks, guidePose(this.width, this.height), 9, 1);
    measure();
    // Not found with the colours it knows: this cube or this light may be different. Learn them from the
    // picture, trusting that the cube is about where the guide asks and in one of the guessed states.
    if (!this.locked && quality < 0.62 && ++this.missed % 4 === 0) {
      const old = this.table.refs;
      if (this.calibrate(img, looks)) {
        this.acquire(img, looks, this.pose, 5, 0.4);
        measure();
        if (quality < 0.62) this.table.learn(old);
      }
    }
    if (this.locked && quality < 0.75) {
      // A turn can pull the pose with it: look again round the last sure one and keep the better fit.
      const mine = { pose: this.pose, score: this.score(looks[best]!) };
      this.acquire(img, looks, this.good, 4, 0.5);
      measure();
      if (this.score(looks[best]!) < mine.score) {
        this.pose = mine.pose;
        measure();
      }
    }
    if (quality > 0.62 && (this.locked || this.sure(looks[best]!))) {
      this.locked = true;
      this.lost = 0;
      if (quality > 0.8) this.good = this.pose;
    } else if (this.locked && ++this.lost > 25) this.locked = false;
    const scores = looks.map((l) => this.score(l));
    return { pose: this.pose, quality, scores };
  }

  /** Moves the reference colours a little towards what is seen where `cube` is surely right. */
  adapt(img: Frame, cube: Cube, rate = 0.08) {
    const look = this.look(cube);
    const m = matrix(this.pose);
    const sum = LETTERS.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < N; i++) {
      const c = look[i]!;
      if (this.cell[i * 6 + c]! < -1.2 || !this.weight[i]) continue;
      for (const [x, y, z] of POINTS[i]!) {
        const at = project(this.pose, m, x, y, z);
        const lab = labAt(img, at.x, at.y);
        if (!lab) continue;
        const s = sum[c]!;
        s[0]! += lab[0];
        s[1]! += lab[1];
        s[2]! += lab[2];
        s[3]! += 1;
      }
    }
    const refs = { ...this.table.refs };
    LETTERS.forEach((l, c) => {
      const [a, b, d, n] = sum[c]! as [number, number, number, number];
      if (n < 8) return;
      const mean: Lab = [a / n, b / n, d / n];
      const old = refs[l];
      refs[l] = [0, 1, 2].map(
        (k) => old[k]! + rate * (mean[k]! - old[k]!),
      ) as unknown as Lab;
    });
    // Two references that end up together (red and orange in warm light) would make them one colour.
    const close = LETTERS.some((a, i) =>
      LETTERS.some((b, j) => j > i && distance2(refs[a], refs[b]) < 16 ** 2),
    );
    if (!close) this.table.learn(refs);
  }

  /**
   * Finds the pose where stickers that should share a colour do, and the six colours differ, whatever
   * they are; then takes those colours as the reference. False if nothing in the picture is like that.
   */
  private calibrate(img: Frame, looks: readonly Look[]): boolean {
    const g = guidePose(this.width, this.height);
    let best: { score: number; pose: Pose; means: (Lab | null)[] } | null =
      null;
    const look = looks[0]!;
    const consider = (pose: Pose) => {
      const found = this.contrast(img, pose, look);
      if (found && (!best || found.score > best.score))
        best = { ...found, pose };
    };
    const near = (p: Pose, k: number): Pose =>
      limit(
        {
          x: p.x + this.gauss() * g.size * 0.6 * k,
          y: p.y + this.gauss() * g.size * 0.6 * k,
          size: p.size * (1 + this.gauss() * 0.14 * k),
          yaw: p.yaw + this.gauss() * 0.2 * k,
          pitch: p.pitch + this.gauss() * 0.18 * k,
          roll: p.roll + this.gauss() * 0.12 * k,
        },
        this.height,
      );
    for (let k = 0; k < 250; k++) consider(k ? near(g, 1) : g);
    for (let k = 0; k < 250; k++)
      consider(
        near((best as { pose: Pose } | null)?.pose ?? g, 0.35 * (1 - k / 300)),
      );
    const top = best as {
      score: number;
      pose: Pose;
      means: (Lab | null)[];
    } | null;
    if (!top || top.score < 1.6) return false;
    // A colour that is not in view moves as the others did, on average.
    const seen = LETTERS.flatMap((l, i) => {
      const m = top.means[i];
      return m ? [[0, 1, 2].map((k) => m[k]! - this.table.refs[l][k]!)] : [];
    });
    const shift = [0, 1, 2].map(
      (k) => seen.reduce((s, v) => s + v[k]!, 0) / seen.length,
    );
    this.table.learn(
      Object.fromEntries(
        LETTERS.map((l, i) => [
          l,
          top.means[i] ??
            this.table.refs[l].map((v, k) => v + (k ? 0.5 : 1) * shift[k]!),
        ]),
      ) as unknown as Refs,
    );
    this.pose = top.pose;
    return true;
  }

  /** How far apart the colours are compared with how much each one varies, at a pose. */
  private contrast(
    img: Frame,
    pose: Pose,
    look: Look,
  ): { score: number; means: (Lab | null)[] } | null {
    const m = matrix(pose);
    const w = facing(m);
    const groups: Lab[][] = LETTERS.map(() => []);
    for (let i = 0; i < N; i++) {
      if (w[SIDE[i]!]! < 0.3) continue;
      for (const [x, y, z] of POINTS[i]!) {
        const q = project(pose, m, x, y, z);
        const lab = labAt(img, q.x, q.y);
        if (!lab) return null;
        groups[look[i]!]!.push(lab);
      }
    }
    // Medians, so a finger over a few stickers does not count.
    const means = groups.map((l): Lab | null =>
      l.length < 5
        ? null
        : ([0, 1, 2].map(
            (k) => l.map((v) => v[k]!).sort((a, b) => a - b)[l.length >> 1]!,
          ) as unknown as Lab),
    );
    const known = means.filter((v): v is Lab => v !== null);
    if (known.length < 3) return null;
    let inside = 0;
    let n = 0;
    groups.forEach((l, c) => {
      const mean = means[c];
      if (!mean) return;
      for (const v of l) inside += Math.min(30, Math.sqrt(distance2(v, mean)));
      n += l.length;
    });
    let apart = Infinity;
    known.forEach((a, i) => {
      known.slice(i + 1).forEach((b) => {
        apart = Math.min(apart, Math.sqrt(distance2(a, b)));
      });
    });
    return { score: Math.min(40, apart) / (6 + inside / n), means };
  }

  /** The average look of each seen sticker at a pose. */
  private sample(img: Frame, p: Pose) {
    const m = matrix(p);
    const w = facing(m);
    const { scores } = this.table;
    this.cell.fill(0);
    for (let i = 0; i < N; i++) {
      const wi = w[SIDE[i]!]!;
      this.weight[i] = wi;
      if (!wi) continue;
      const pts = POINTS[i]!;
      for (const [x, y, z] of pts) {
        const q = project(p, m, x, y, z);
        const at = this.table.at(img, q.x, q.y);
        for (let c = 0; c < 6; c++)
          this.cell[i * 6 + c]! +=
            (at < 0 ? MISS : scores[at + c]!) / pts.length;
      }
    }
  }

  private score(look: Look): number {
    let s = 0;
    for (let i = 0; i < N; i++)
      s += this.weight[i]! * (this.cell[i * 6 + look[i]!]! - BASE);
    return s;
  }

  private quality(look: Look): number {
    let good = 0;
    let all = 0;
    for (let i = 0; i < N; i++) {
      all += this.weight[i]!;
      if (this.cell[i * 6 + look[i]!]! > -1.3) good += this.weight[i]!;
    }
    // With a side almost out of view fewer stickers are explained: that is a worse reading, not a better one.
    return good / Math.max(all, 25);
  }

  /** To say it has the cube, the three sides have to be in view and each has to fit: one flat side can fit many poses. */
  private sure(look: Look): boolean {
    const good = [0, 0, 0];
    for (let i = 0; i < N; i++) {
      if (this.weight[i]! < 0.4) return false;
      if (this.cell[i * 6 + look[i]!]! > -1.3) good[SIDE[i]!]!++;
    }
    return good.every((n) => n >= 5);
  }

  private best(looks: readonly Look[]): number {
    let top = -Infinity;
    for (const l of looks) top = Math.max(top, this.score(l));
    return top;
  }

  private argmax(looks: readonly Look[]): number {
    const s = looks.map((l) => this.score(l));
    return s.indexOf(Math.max(...s));
  }

  private random(): number {
    this.seed = (this.seed * 1103515245 + 12345) % 2147483648;
    return this.seed / 2147483648;
  }
  private gauss(): number {
    return (
      Math.sqrt(-2 * Math.log(1 - this.random())) *
      Math.cos(2 * Math.PI * this.random())
    );
  }

  /** Random steps that shrink, keeping each one that fits better. */
  private refine(
    img: Frame,
    looks: readonly Look[],
    tries: number,
    reach: number,
  ) {
    let cur = this.pose;
    this.sample(img, cur);
    let top = this.best(looks);
    for (let k = 0; k < tries; k++) {
      const s = reach * (1 - (0.85 * k) / tries);
      const u = cur.size;
      const next = limit(
        {
          x: cur.x + this.gauss() * u * 0.22 * s,
          y: cur.y + this.gauss() * u * 0.22 * s,
          size: u * (1 + this.gauss() * 0.035 * s),
          yaw: cur.yaw + this.gauss() * 0.07 * s,
          pitch: cur.pitch + this.gauss() * 0.07 * s,
          roll: cur.roll + this.gauss() * 0.05 * s,
        },
        this.height,
      );
      this.sample(img, next);
      const v = this.best(looks);
      if (v > top) {
        top = v;
        cur = next;
      }
    }
    this.pose = cur;
    return top;
  }

  /** Searches round a pose: several starts, then a finer search from the best. */
  private acquire(
    img: Frame,
    looks: readonly Look[],
    g: Pose,
    starts: number,
    reach: number,
  ) {
    let best = this.pose;
    let top = -Infinity;
    for (let k = 0; k < starts; k++) {
      if (k)
        this.pose = limit(
          {
            x: g.x + this.gauss() * g.size * 0.8 * reach,
            y: g.y + this.gauss() * g.size * 0.8 * reach,
            size: g.size * (1 + (0.5 * this.random() - 0.2) * reach),
            yaw: g.yaw + this.gauss() * 0.25 * reach,
            pitch: g.pitch + this.gauss() * 0.2 * reach,
            roll: g.roll + this.gauss() * 0.15 * reach,
          },
          this.height,
        );
      else this.pose = g;
      const v = this.refine(img, looks, 40, 1.6 * reach);
      if (v > top) {
        top = v;
        best = this.pose;
      }
    }
    this.pose = best;
    this.refine(img, looks, 60, 0.8);
  }
}
