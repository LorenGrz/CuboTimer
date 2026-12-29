import {
  at,
  CENTER,
  LETTERS,
  letterAt,
  NORMAL,
  upright,
  turn,
  type Cube,
  type Letter,
  type Vec,
} from "../cube";
import {
  CELLS,
  facesOf,
  readAnyTurn,
  VIEW,
  type Faces,
  type Problem,
} from "../facelets";
import { DEFAULT_REFS, usual2, type Frame, type Refs } from "./color";
import { findSide, type Found } from "./find";
import { fromLastLayer } from "../lastlayer";
import { Follower, type FollowEvent } from "./follow";
import { depthOf, outlineFrom, outlineOf, type Outline } from "./outline";
import type { Point } from "../draw";
import type { Corner } from "./pose";
import { nameAll, nearest, Sides, Steady, type Side } from "./scan";

export type EyeEvent =
  | FollowEvent
  /** It read the cube again, or for the first time: it is this one now. */
  | { type: "cube"; cube: Cube; refs: Refs }
  /** What is seen is another cube, and not enough of it to say which. */
  | { type: "lost" };

/** A side just read, for the drawing: its name, its nine colours as seen and where they were. */
export type Fresh = { side: Letter; colors: Letter[]; found: Found };

export type Seen = {
  /** The side in view, if there is one. */
  found: Found | null;
  /** The cube in the picture; null if it is not there. */
  outline: Outline | null;
  events: EyeEvent[];
  /** A side read for the first time. */
  fresh: Fresh | null;
};

/** What is known of the cube, to draw it unfolded. */
export type Known = {
  faces: Record<Letter, readonly (Letter | null)[]>;
  /** Sides to be shown: not read yet, or that may have changed unseen. */
  missing: Letter[];
  problem: Problem | null;
  /** False until the whole cube was read once. */
  whole: boolean;
};

type Proof = { letters: Letter[]; side: Side; frame: number };
/** A side seen lately: its stickers, and whether its two lower rows are done. */
export type Lately = { side: Letter; letters: Letter[]; pairs: boolean };
/** Frames a side counts together with others: the time to show three of them. */
const FRESH = 400;

const TURNS = ["U", "D", "R", "L", "F", "B"].flatMap((f) =>
  ["", "'", "2"].map((s) => f + s),
);
const OPPOSITE: Record<string, string> = {
  U: "D",
  D: "U",
  R: "L",
  L: "R",
  F: "B",
  B: "F",
};
/** The four ways to hold a side, as the order of its cells. */
const WAYS: number[][] = [[0, 1, 2, 3, 4, 5, 6, 7, 8]];
for (let k = 0; k < 3; k++)
  WAYS.push([6, 3, 0, 7, 4, 1, 8, 5, 2].map((i) => WAYS.at(-1)![i]!));

/** The way of holding a side seen that looks most like the one of a cube, and how many stickers differ. */
function compare(
  cube: Cube,
  letter: Letter,
  seen: readonly Letter[],
): { off: number; way: number[] } {
  const spot = LETTERS.find((f) => letterAt(cube, CENTER[f]) === letter)!;
  const cells = CELLS[spot];
  let best = { off: 10, way: WAYS[0]! };
  for (const way of WAYS) {
    let off = 0;
    for (let i = 0; i < 9 && off < best.off; i++)
      if (letterAt(cube, cells[i]!) !== seen[way[i]!]) off++;
    if (off < best.off) best = { off, way };
  }
  return best;
}

/**
 * Nine stickers that are not a side but look like one: a row or two of a side and the rest of the next, when an
 * edge of the cube points at the camera. For each way to hold the cube, the positions they have.
 */
const FOLDS: readonly (readonly number[])[] = LETTERS.flatMap((f) => {
  const n = NORMAL[f];
  const { right, up } = VIEW[f];
  const flip = (v: Vec) => v.map((x) => -x) as unknown as Vec;
  const face = (v: Vec) =>
    LETTERS.find((l) => NORMAL[l].every((x, i) => x === v[i]))!;
  return (
    [
      [right, up],
      [up, flip(right)],
      [flip(right), flip(up)],
      [flip(up), right],
    ] as const
  ).flatMap(([r, u]) => {
    const spot = (of: Vec, ...parts: (readonly [number, Vec])[]) =>
      at(
        [0, 1, 2].map(
          (i) => of[i]! + parts.reduce((s, [k, v]) => s + k * v[i]!, 0) || 0,
        ) as unknown as Vec,
        face(of),
      );
    // Six rows from the far edge of the side above to the near one of this.
    const rows = [
      ...[-1, 0, 1].map((d) => [-1, 0, 1].map((c) => spot(u, [c, r], [d, n]))),
      ...[1, 0, -1].map((h) => [-1, 0, 1].map((c) => spot(n, [c, r], [h, u]))),
    ];
    return [rows.slice(1, 4).flat(), rows.slice(2, 5).flat()];
  });
});

/** Whether a reading is only two sides of this same cube seen as one. */
const folded = (cube: Cube, seen: readonly Letter[]): boolean =>
  FOLDS.some((cells) => {
    let off = 0;
    for (let i = 0; i < 9 && off <= SLIP; i++)
      if (letterAt(cube, cells[i]!) !== seen[i]) off++;
    return off <= SLIP;
  });

type Hit = { cube: Cube; path: string[] };

/** The cubes the fewest turns away that show every side seen; more than one if they cannot be told apart. */
function reach(
  from: Cube,
  seen: readonly (readonly [Letter, readonly Letter[]])[],
  most: number,
  slip = SLIP,
): Hit[] {
  for (let depth = 0; depth <= most; depth++) {
    let least = Infinity;
    let hits: Hit[] = [];
    const walk = (cube: Cube, path: string[]) => {
      if (path.length < depth) {
        const [a, b] = [path.at(-1)?.[0], path.at(-2)?.[0]];
        for (const m of TURNS) {
          // Never the same side twice, and opposite sides in one order only.
          if (
            m[0] === a ||
            (OPPOSITE[m[0]!] === a && (m[0]! < a! || m[0] === b))
          )
            continue;
          walk(turn(cube, m), [...path, m]);
        }
        return;
      }
      let off = 0;
      for (const [l, letters] of seen) {
        const d = compare(cube, l, letters).off;
        if (d > slip) return;
        off += d;
      }
      if (off > least) return;
      if (off < least) hits = [];
      least = off;
      hits.push({ cube, path });
    };
    walk(from, []);
    if (hits.length)
      return [...new Map(hits.map((h) => [h.cube.join(), h])).values()];
  }
  return [];
}

const middleOf = ({ cells, right, down }: Found) => ({
  ...cells[4]!.at,
  size: (Math.hypot(right.x, right.y) + Math.hypot(down.x, down.y)) / 2,
});

/** Frames a white side may come after the cube was last seen for sure. */
const RECENT = 15;

/** Nine squares of the colours of a cube, not a window, tiles or a shirt. */
export function plausible(
  found: Found | null,
  /** Where the cube was a moment ago. */
  before: Found | null,
): Found | null {
  if (!found) return null;
  const far = found.cells.filter(
    ({ color }) => Math.min(...LETTERS.map((l) => usual2(color, l))) > 45 ** 2,
  ).length;
  if (far > 2) return null;
  if (found.vivid > 2 || found.gaps) return found;
  // Nearly all white. A finished white side looks just like that, and so does a shirt: it is the cube only
  // if the cube was there, as big, and just turned.
  if (!before) return null;
  const size = (f: Found) => Math.hypot(f.right.x, f.right.y);
  const [a, b] = [found.cells[4]!.at, before.cells[4]!.at];
  const k = size(found) / size(before);
  return k > 0.75 &&
    k < 1.33 &&
    Math.hypot(a.x - b.x, a.y - b.y) < 2 * size(before)
    ? found
    : null;
}

/** Whether the two lower rows of a side, held some way, are of its own colour. */
const twoRows = (letters: readonly Letter[], side: Letter): boolean =>
  WAYS.some((way) => way.slice(3).every((i) => letters[i] === side));

/** Stickers that may differ in a side that is right: a finger, a glare. */
const SLIP = 1;

/**
 * Watches the cube all the time. First it reads its sides as they come by; from then on it follows every
 * turn, and each side that comes into view is checked against the cube it believes in. When one does not
 * fit, turns were made unseen: it looks for the few turns that explain what is seen, and if there are
 * none it reads the sides again as they are shown, without stopping or asking to start over.
 */
export class Eye {
  follower: Follower | null = null;
  refs: Refs = DEFAULT_REFS;
  private sides = new Sides();
  private steady = new Steady();
  /** The sides seen while the cube is not known, newest last. */
  private recent = new Map<Letter, Proof>();
  /** What was seen since the cube was last sure, newest last. */
  private proof = new Map<Letter, Proof>();
  /** The last sure cube. */
  private base: Cube | null = null;
  private doubt = false;
  /** The cube was changed for one not yet confirmed. */
  private guessed = false;
  private problem: Problem | null = null;
  private last: Found | null = null;
  /** The last side with colours, and when. */
  private sureOf: Found | null = null;
  private sureAt = 0;
  private depth: Point | null = null;
  /** Frames since the cube was last seen. */
  private gone = 0;
  private shape: Outline | null = null;
  /** Sides already shown as read. */
  private shown = new Set<string>();
  private frame = 0;
  private calm = 0;

  constructor(
    private readonly corner: Corner,
    private readonly width: number,
    private readonly height: number,
    /** Only the cubes of the plan count (an exercise), or any cube does (a solve). */
    public strict = false,
  ) {}

  /** How sure it is of the side in view, 0 to 1. */
  get progress(): number {
    return this.follower ? this.steady.progress(3) : this.sides.progress;
  }

  /** Knows the cube without reading it, and the moves expected. */
  begin(start: Cube, plan: readonly string[], id: number, refs?: Refs) {
    if (refs) this.refs = refs;
    if (this.follower) {
      const same = this.follower.now.every((s, i) => s === upright(start)[i]);
      this.follower.setPlan(start, plan, id);
      if (!same) this.settle();
      else if (!this.doubt) this.base = this.follower.now;
    } else {
      this.follower = new Follower(
        start,
        plan,
        this.corner,
        this.width,
        this.height,
        this.refs,
      );
      this.follower.id = id;
      this.settle();
    }
  }

  /** Someone says by hand how much of the plan is done. */
  jump(done: number) {
    this.follower?.jump(done);
    this.settle();
  }

  forget() {
    this.follower = null;
    this.sides = new Sides();
    this.recent.clear();
    this.shown.clear();
    this.settle();
  }

  private settle() {
    this.base = this.follower?.now ?? null;
    this.proof.clear();
    this.doubt = false;
    this.guessed = false;
    this.problem = null;
  }

  get known(): Known {
    const now = this.follower?.now;
    if (!now) {
      const { faces } = this.sides.read();
      const empty = Object.fromEntries(
        LETTERS.map((f) => [
          f,
          Array.from({ length: 9 }, (_, i) => (i === 4 ? f : null)),
        ]),
      ) as unknown as Known["faces"];
      return {
        faces: { ...empty, ...faces },
        missing: LETTERS.filter((l) => !faces[l]),
        problem: this.problem,
        whole: false,
      };
    }
    return { faces: facesOf(now), missing: [], problem: null, whole: true };
  }

  read(img: Frame): Seen {
    this.frame++;
    const out: Seen = { found: null, outline: null, events: [], fresh: null };
    const f = this.follower;
    if (f) this.track(f, img, out);
    else this.first(img, out);
    // A blur of a few frames does not take the outline away.
    if (out.outline) {
      this.shape = out.outline;
      this.gone = 0;
    } else if (++this.gone > 3) {
      this.shape = null;
      this.depth = null;
    }
    out.outline = this.shape;
    return out;
  }

  /** Looks for a side, starting from where it was; every so often all over the picture. */
  private look(img: Frame, out: Seen): Found | null {
    const before = this.last;
    if (this.frame - this.sureAt > RECENT) this.sureOf = null;
    const found = plausible(
      findSide(img, this.frame % 4 ? this.last : null),
      this.sureOf,
    );
    this.last = found;
    if (found && found.vivid > 2) {
      this.sureOf = found;
      this.sureAt = this.frame;
    }
    out.found = found;
    if (found) this.depth = depthOf(found, img, this.depth);
    // Only a side seen whole and still there in the next frame: better nothing than a cube where there is none.
    const again =
      found &&
      before &&
      Math.hypot(
        found.cells[4]!.at.x - before.cells[4]!.at.x,
        found.cells[4]!.at.y - before.cells[4]!.at.y,
      ) < Math.hypot(found.right.x, found.right.y);
    if (found && again && found.seen > 7 && !out.outline)
      out.outline = {
        ...outlineFrom(found),
        ...this.held(found, this.depth!),
      };
    return found;
  }

  /** How the cube is held, from one side: which it is and which way up says where the others are. */
  private held(found: Found, w: Point): Pick<Outline, "axes" | "towards"> {
    const now = this.follower?.now;
    if (!now) return {};
    const letters = found.cells.map((c) => nearest(c.color, this.refs));
    const { off, way } = compare(now, letters[4]!, letters);
    if (off > SLIP) return {};
    const side = LETTERS.find((f) => letterAt(now, CENTER[f]) === letters[4])!;
    const cell = (i: number) => found.cells[way[i]!]!.at;
    const from = cell(4);
    const parts: [Vec, Point][] = [
      [VIEW[side].right, { x: cell(5).x - from.x, y: cell(5).y - from.y }],
      [VIEW[side].up, { x: cell(1).x - from.x, y: cell(1).y - from.y }],
      [NORMAL[side], { x: -w.x, y: -w.y }],
    ];
    // Each axis of the cube is one of those three, or the opposite.
    const axis = (k: 0 | 1 | 2): Point => {
      const [v, p] = parts.find(([v]) => v[k] !== 0)!;
      return { x: p.x * v[k], y: p.y * v[k] };
    };
    return {
      axes: {
        o: { x: from.x + 1.5 * w.x, y: from.y + 1.5 * w.y },
        x: axis(0),
        y: axis(1),
        z: axis(2),
      },
      towards: NORMAL[side],
    };
  }

  private track(f: Follower, img: Frame, out: Seen) {
    // A side first: it says where to look for the whole. Once the whole is held there is little to check.
    const was = f.tracker.locked;
    const found = was && this.frame % 4 ? null : this.look(img, out);
    const { reading, events } = f.read(
      img,
      // Looking for it takes long: every other frame, or now and then all over if no side is seen.
      found && this.frame % 2
        ? middleOf(found)
        : this.frame % 6
          ? null
          : undefined,
    );
    out.events.push(...events);
    const { locked, pose, corner } = f.tracker;
    const sure = locked && reading.quality > 0.8;
    if (locked && reading.quality > 0.72)
      out.outline = outlineOf(f.now, pose, corner);
    if (events.length) {
      this.calm = 0;
      this.settle();
    }
    this.refs = f.tracker.table.refs;
    // Three sides that fit for a while are proof enough.
    if (sure && ++this.calm > 6) this.settle();
    if (!sure) this.calm = 0;
    if (was && this.frame % 4) return;
    const side = this.steady.push(found);
    if (
      !found ||
      !side ||
      this.steady.count < (sure ? 2 : found.vivid > 2 ? 3 : 10)
    )
      return;
    this.check(out, {
      letters: side.map((l) => nearest(l, this.refs)),
      side,
      frame: this.frame,
    });
  }

  /** The first reading: six sides, in any order. */
  private first(img: Frame, out: Seen) {
    const found = this.look(img, out);
    const fresh = this.sides.push(found);
    if (fresh === null || !found) return;
    if (this.fromTop(out, found)) return;
    const { list } = this.sides;
    const { place, faces } = this.sides.read();
    // The one in view is the last of the list.
    const side = place.at(-1)!;
    if (fresh && !this.shown.has(side))
      out.fresh = { side, colors: faces[side]!, found };
    this.shown = new Set(place);
    // The averages move a little with each frame: they are looked at again now and then.
    if (list.length < 6 || (!fresh && ++this.calm % 15)) return;
    // Each sticker by itself first; all of them together if that does not add up.
    const all = nameAll(list);
    let read = readAnyTurn(faces as Faces);
    if (!read.cube) read = readAnyTurn(all.faces as Faces);
    this.problem = read.problem;
    if (read.cube) this.adopt(out, read.cube, all.refs);
    else this.sides.drop();
  }

  /** With the cross and the pairs done, the yellow side and two more say it all: no need to see the six. */
  private fromTop(out: Seen, found: Found): boolean {
    const side = found.cells.map((c) => c.color);
    const letters = side.map((l) => nearest(l));
    this.recent.delete(letters[4]!);
    this.recent.set(letters[4]!, { letters, side, frame: this.frame });
    const cube = this.topOf(this.recent);
    if (!cube) return false;
    this.adopt(
      out,
      cube,
      nameAll([...this.recent.values()].map((p) => p.side)).refs,
    );
    this.settle();
    return true;
  }

  private topOf(seen: ReadonlyMap<Letter, Proof>): Cube | null {
    return fromLastLayer(
      new Map(
        [...seen]
          .filter(([, p]) => this.frame - p.frame < FRESH)
          .map(([l, p]) => [l, p.letters]),
      ),
    );
  }

  /** The sides seen lately while the cube is not known, and whether each has its pairs done. */
  get lately(): Lately[] {
    return [...this.recent]
      .filter(([, p]) => this.frame - p.frame < FRESH)
      .map(([side, { letters }]) => ({
        side,
        letters,
        pairs: side === "U" || side === "D" || twoRows(letters, side),
      }));
  }

  private adopt(out: Seen, cube: Cube, refs = this.refs) {
    this.refs = refs;
    const id = this.follower?.id ?? 0;
    if (this.follower) {
      this.follower.setPlan(cube, [], id);
      this.follower.tracker.table.learn(refs);
    } else this.begin(cube, [], id);
    out.events.push({ type: "cube", cube, refs });
  }

  /** A single turn that is not in the plan, seen in one side. */
  private accept(out: Seen, move: string) {
    const f = this.follower!;
    f.miss(move);
    out.events.push({ type: "wrong", move: f.called(move) });
    this.settle();
  }

  /** A side in view against the cube it should be. */
  private check(out: Seen, proof: Proof) {
    const f = this.follower!;
    const { letters } = proof;
    const centre = letters[4]!;
    const { off } = compare(f.now, centre, letters);
    const before = this.proof.get(centre);
    // Read again every frame it is in view; only what changes matters.
    if (before && letters.every((l, i) => l === before.letters[i])) {
      before.frame = this.frame;
      if (this.steady.count !== 20) return;
    }
    if (off <= SLIP && !this.doubt) {
      // One sticker off is a finger, or a turn that happens to change little: it is one if it lasts and fits.
      if (off && this.steady.count > 7) {
        const [hit, more] = reach(f.now, [[centre, letters]], 1, 0);
        if (hit && !more) this.accept(out, hit.path[0]!);
      }
      return;
    }
    if (
      off > SLIP &&
      (folded(f.now, letters) || this.steady.count < 6 || this.steady.anew < 2)
    )
      return;
    this.proof.delete(centre);
    this.proof.set(centre, proof);
    if (off <= SLIP) {
      // It fits after all. Once enough sides do, there is nothing left to doubt.
      const fits = [...this.proof].every(
        ([l, p]) => compare(f.now, l, p.letters).off <= SLIP,
      );
      if (fits && (!this.guessed || this.proof.size > 2)) this.settle();
      return;
    }
    this.doubt = true;

    const all = [...this.proof].map(([l, p]) => [l, p.letters] as const);
    // Further on in the plan? Fast hands do a few turns between two looks. One side says so if all of it fits and
    // it is near; to go further it takes two, since a side of one colour fits many cubes.
    const fits = (c: Cube, slip: number) =>
      all.every(([l, seen]) => compare(c, l, seen).off <= slip);
    const ahead =
      all.length > 1
        ? f.find((c) => fits(c, SLIP))
        : f.find((c) => fits(c, 0), 6);
    if (ahead !== null) {
      for (let k = f.done; k < ahead; k++)
        out.events.push({ type: "move", move: f.plan[k]!, done: k + 1 });
      f.jump(ahead);
      this.settle();
      return;
    }

    // One side alone can tell a turn, if all of it fits; for more it takes two.
    const near =
      all.length > 1
        ? reach(this.base ?? f.now, all, 2)
        : reach(this.base ?? f.now, all, 1, 0);
    const hit = near.length === 1 ? near[0] : undefined;
    if (hit?.path.length === 1 && this.base === f.now) {
      this.accept(out, hit.path[0]!);
      return;
    }
    if (hit && !this.strict) {
      // Good enough to go on with, and still to be confirmed by the other sides.
      this.adopt(out, hit.cube);
      this.guessed = true;
      for (const [l, p] of this.proof)
        if (compare(hit.cube, l, p.letters).off > SLIP) this.proof.delete(l);
      if (this.proof.size > 2) this.settle();
      return;
    }
    // The pairs done out of sight, or a case after another.
    const top = this.topOf(this.proof);
    if (top) {
      this.adopt(out, top);
      this.settle();
      return;
    }
    // Two sides that nothing explains, or one looked at for long: it is another cube by now.
    const against = [...this.proof].filter(
      ([l, p]) => compare(f.now, l, p.letters).off > 2,
    );
    if (against.length < 2 && (off < 3 || this.steady.count < 20)) return;
    const seen = new Map(against);
    this.forget();
    this.recent = seen;
    out.events.push({ type: "lost" });
  }
}
