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
  CORNERS,
  facing,
  guidePose,
  limit,
  matrix,
  OUTSIDE,
  POINTS,
  project,
  seenIndex,
  SIDE,
  type Pose,
  TRIES,
  type Corner,
} from "./pose";

/** What a cube would show the camera: the colour (index in LETTERS) of each of the 27 seen stickers. */
type Look = Uint8Array;

/** Where a side was seen: the middle of it and the pixels per sticker. */
export type Hint = { x: number; y: number; size: number };

export type Reading = {
  pose: Pose;
  /** 0 to 1: how much of what is seen the best guess explains. */
  quality: number;
  /** The score of each guess, higher is better; a difference of 3 is one clearly different sticker. */
  scores: number[];
};

const N = 27;
const WHITE = LETTERS.indexOf("D");
/** Places finished with care when looking for the cube. */
const KEEP = 10;
/** Pixels per tile of the small copy it is looked for in. */
const TILE = 4;
const TILES_X = 80;
const TILES_Y = 60;
const tile = (x: number, y: number): number => {
  const a = Math.floor(x / TILE);
  const b = Math.floor(y / TILE);
  return a < 0 || b < 0 || a >= TILES_X || b >= TILES_Y
    ? -1
    : (b * TILES_X + a) * 6;
};
// A sticker has to match better than this to help a pose, so a pose off the cube scores below zero.
const BASE = -1.6;
// Just outside the cube a colour this close to the sticker beside it counts against the pose.
const RIM = -2;

/**
 * Finds the cube in each frame given what it may look like. It does not look for edges: it moves a 3D
 * cube over the picture until the colours under its stickers fit one of the guesses, starting from
 * where it was a moment ago, or from everywhere if it has not found it. That is what makes the hidden side count: a turn of the back changes the
 * back row of the top and of the side, and only one guess explains those stickers.
 */
export class Tracker {
  pose: Pose;
  /** True once it has the cube; until then it looks all over the picture. */
  locked = false;
  readonly table: ColorTable;
  /** The corner of the cube in view; it is found with the cube, and kept so a turn of the whole cube can be told. */
  corner: Corner;
  private readonly cell = new Float32Array(N * 6);
  private readonly weight = new Float32Array(N);
  private readonly rim = new Float32Array(OUTSIDE.length * 6);
  private readonly spots = new Int32Array(N);
  private readonly raw = new Float32Array(TILES_X * TILES_Y * 6);
  private readonly tiles = new Float32Array(TILES_X * TILES_Y * 6);
  private turn = 0;
  private lost = 0;
  /** Whether it was ever found. */
  private met = false;
  /** The last pose that surely had the cube: where to look again when a turn drags the pose along. */
  private good: Pose;
  private seed = 1;

  constructor(
    corner: Corner,
    private readonly width: number,
    private readonly height: number,
    refs: Refs = DEFAULT_REFS,
  ) {
    this.corner = corner;
    this.table = new ColorTable(refs);
    this.pose = guidePose(width, height);
    this.good = this.pose;
  }

  look(cube: Cube, corner = this.corner): Look {
    return Uint8Array.from(seenIndex(corner), (i) =>
      LETTERS.indexOf(letterAt(cube, i)),
    );
  }

  /** The cube was turned round as a whole: from now on it is seen from the corner where it looks like `seen`. */
  goRound(cube: Cube, seen: Cube) {
    const want = this.look(seen).join();
    const to = CORNERS.find((c) => this.look(cube, c).join() === want);
    if (to !== undefined) this.corner = to;
  }

  /** Reads a frame. `guesses` are the cubes it may be now; the pose is fitted to whichever fits best. */
  read(
    img: Frame,
    guesses: readonly Cube[],
    /** Where a side was seen, to look only there; null not to look for it in this frame. */
    hint?: Hint | null,
    /** Something was turned out of sight: any guess may be seen from any corner. */
    deep = false,
  ): Reading {
    let looks = guesses.map((c) => this.look(c));
    let best = 0;
    let quality = 0;
    const measure = () => {
      this.sample(img, this.pose);
      best = this.argmax(looks);
      quality = this.quality(looks[best]!);
    };
    if (this.locked) this.refine(img, looks, 90, 1);
    else if (hint !== null && this.search(img, guesses, hint, deep))
      looks = guesses.map((c) => this.look(c));
    measure();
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
    if (
      quality > (this.locked ? 0.62 : 0.74) &&
      (this.locked || this.sure(looks[best]!))
    ) {
      this.locked = true;
      this.met = true;
      this.lost = 0;
      if (quality > 0.8) this.good = this.pose;
    } else if (this.locked && ++this.lost > 10) this.locked = false;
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
    OUTSIDE.forEach(({ at: [x, y, z] }, k) => {
      const q = project(p, m, x, y, z);
      const at = this.table.at(img, q.x, q.y);
      for (let c = 0; c < 6; c++)
        this.rim[k * 6 + c] = at < 0 ? MISS : scores[at + c]!;
    });
  }

  private score(look: Look): number {
    let s = 0;
    OUTSIDE.forEach(({ of }, k) => {
      const same = this.rim[k * 6 + look[of]!]! - RIM;
      if (same > 0) s -= this.weight[of]! * same * 0.7;
    });
    for (let i = 0; i < N; i++)
      s += this.weight[i]! * (this.cell[i * 6 + look[i]!]! - BASE);
    return s;
  }

  private quality(look: Look): number {
    let good = 0;
    let all = 0;
    let colours = 0;
    for (let i = 0; i < N; i++) {
      all += this.weight[i]!;
      if (this.cell[i * 6 + look[i]!]! <= -1.3) continue;
      good += this.weight[i]!;
      if (look[i] !== WHITE && this.weight[i]! > 0.2) colours++;
    }
    // White alone may be a shirt.
    if (colours < 6) return 0;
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
        this.corner,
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

  /**
   * Looks for the cube all over the picture, at every size and from every corner; then the best few places
   * are finished with care. One lean per frame, so it keeps up with the camera: a few frames see it all.
   * True if it settled somewhere.
   */
  private search(
    img: Frame,
    guesses: readonly Cube[],
    hint?: Hint,
    deep = false,
  ): boolean {
    // Once seen, the next moves too, since the hands went on. They come first: a turn of the whole cube that
    // is in the plan looks just like the cube seen from another corner, and then it is the move.
    const wanted = deep
      ? CORNERS.flatMap((corner) => guesses.map((cube) => ({ cube, corner })))
      : [
          ...(this.met ? guesses.slice(0, 5) : []).map((cube) => ({
            cube,
            corner: this.corner,
          })),
          ...CORNERS.filter((c) => !this.met || c !== this.corner).map(
            (corner) => ({ cube: guesses[0]!, corner }),
          ),
        ];
    const roll = [0, 0.3, -0.3][this.turn++ % 3]!;
    const { height, width } = this;
    this.pool(img);
    const looks = wanted.map((w) => this.look(w.cube, w.corner));
    const top: { score: number; pose: Pose; k: number }[] = [];
    const [cos, sin] = [Math.cos(roll), Math.sin(roll)];
    const spots = this.spots;
    const sizes = hint
      ? [0.85, 1, 1.15].map((k) => k * hint.size)
      : [0.07, 0.088, 0.11, 0.138, 0.172, 0.215].map((k) => k * height);
    for (const size of sizes) {
      const edge = size * 1.8;
      const reach = size * 1.7;
      const [x0, x1, y0, y1] = hint
        ? [
            Math.max(edge, hint.x - reach),
            Math.min(width - edge, hint.x + reach),
            Math.max(edge, hint.y - reach),
            Math.min(height - edge, hint.y + reach),
          ]
        : [edge, width - edge, edge, height - edge];
      const step = size * (hint ? 0.55 : 0.8);
      for (const t of TRIES)
        for (const down of [false, true]) {
          const list = wanted.flatMap((w, k) =>
            w.corner > 3 === down ? [k] : [],
          );
          if (!list.length) continue;
          const s = down ? -size : size;
          const lean = (p: { x: number; y: number }): [number, number] => [
            s * (cos * p.x + sin * p.y),
            s * (cos * p.y - sin * p.x),
          ];
          const at = t.at.map(lean);
          const rim = t.rim.map(lean);
          for (let y = y0; y < y1; y += step)
            for (let x = x0; x < x1; x += step) {
              for (let i = 0; i < N; i++)
                spots[i] = tile(x + at[i]![0], y + at[i]![1]);
              for (const k of list) {
                const look = looks[k]!;
                let v = 0;
                for (let i = 0; i < N; i++) {
                  const q = spots[i]!;
                  v +=
                    t.weight[i]! *
                    ((q < 0 ? MISS : this.tiles[q + look[i]!]!) - BASE);
                }
                if (v < 0) continue;
                OUTSIDE.forEach(({ of }, i) => {
                  const q = tile(x + rim[i]![0], y + rim[i]![1]);
                  const same = (q < 0 ? MISS : this.raw[q + look[of]!]!) - RIM;
                  if (same > 0) v -= t.weight[of]! * same * 0.9;
                });
                if (top.length === KEEP && v <= top.at(-1)!.score) continue;
                // One per place: neighbours of a good one say the same.
                const twin = top.findIndex(
                  (o) =>
                    o.k === k && Math.hypot(o.pose.x - x, o.pose.y - y) < size,
                );
                if (twin !== -1) {
                  if (top[twin]!.score >= v) continue;
                  top.splice(twin, 1);
                }
                top.push({
                  score: v,
                  k,
                  pose: {
                    x,
                    y,
                    size,
                    yaw: t.yaw,
                    pitch: t.pitch,
                    roll: (down ? Math.PI : 0) + roll,
                  },
                });
                top.sort((a, b) => b.score - a.score);
                top.length = Math.min(top.length, KEEP);
              }
            }
        }
    }
    let best: { score: number; pose: Pose; k: number } | null = null;
    const before = { corner: this.corner, pose: this.pose };
    for (const { pose, k } of top) {
      this.corner = wanted[k]!.corner;
      this.pose = pose;
      const score = this.refine(img, [looks[k]!], 60, 1.6);
      if (!best || score > best.score) best = { score, pose: this.pose, k };
    }
    if (!best) {
      this.corner = before.corner;
      this.pose = before.pose;
      return false;
    }
    this.corner = wanted[best.k]!.corner;
    this.pose = best.pose;
    this.refine(img, [looks[best.k]!], 90, 0.9);
    return true;
  }

  /** A small copy of the picture where each tile has the best score of the ones round it, so a place that is a little off still counts. */
  private pool(img: Frame) {
    const { raw } = this;
    const { scores } = this.table;
    for (let y = 0; y < TILES_Y; y++)
      for (let x = 0; x < TILES_X; x++) {
        const at = this.table.at(img, x * TILE + 2, y * TILE + 2);
        const q = (y * TILES_X + x) * 6;
        for (let c = 0; c < 6; c++)
          raw[q + c] = at < 0 ? MISS : scores[at + c]!;
      }
    for (let y = 0; y < TILES_Y; y++)
      for (let x = 0; x < TILES_X; x++)
        for (let c = 0; c < 6; c++) {
          let m = MISS;
          for (
            let b = Math.max(0, y - 1);
            b <= Math.min(TILES_Y - 1, y + 1);
            b++
          )
            for (
              let a = Math.max(0, x - 1);
              a <= Math.min(TILES_X - 1, x + 1);
              a++
            )
              m = Math.max(m, raw[(b * TILES_X + a) * 6 + c]!);
          this.tiles[(y * TILES_X + x) * 6 + c] = m;
        }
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
          this.corner,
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
