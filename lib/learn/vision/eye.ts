import {
  isOriented,
  LETTERS,
  letterAt,
  STICKERS,
  upright,
  type Cube,
  type Letter,
  type Vec,
} from "../cube";
import type { Point } from "../draw";
import { settle } from "../facelets";
import type { Frame } from "./color";
import { Fitter, type Fit } from "./fit";
import type { Outline } from "./outline";
import { Loose } from "./loose";
import { Plan } from "./plan";
import { WholeReader } from "./whole";
import { matrix, project, SEEN, type Pose, type View } from "./pose";
import { AROUND, TopReader, type Belief } from "./top";

export type EyeEvent =
  /** A move of the plan was made. */
  | { type: "move"; move: string; done: number }
  /** The plan goes on from an earlier place. */
  | { type: "back"; done: number }
  /** It read the cube: it is this one now. */
  | { type: "cube"; cube: Cube }
  /** The plan is done and what came out of it is not known until it is seen. */
  | { type: "open" }
  /** The cube was mixed. */
  | { type: "lost" };

/** A side seen whole for the first time: its name, its colours and where each sticker was in the picture. */
export type Fresh = {
  side: Letter;
  colors: Letter[];
  at: Point[];
  /** Of a sticker, in pixels, and how it leans in the picture, in radians. */
  size: number;
  angle: number;
};

export type Seen = {
  /** The cube in the picture; null if it is not there. */
  outline: Outline | null;
  events: EyeEvent[];
  fresh: Fresh | null;
};

/** A fit this good is drawn and believed; to go on with one already there a little less is enough. */
const HERE = 0.62;
const STILL = 0.54;
/** Frames between two searches all over the picture: while it has nothing, and to check what it has. */
const SEARCH = 3;
const CHECK = 12;
/** Pictures in a row that have to say something else before what was known is dropped. */
const OTHER = 4;
/** The same half way in an algorithm, or if it goes back to an earlier phase: fingers hide a lot by then. */
const OTHER_DOING = 90;
/** Pictures with the pairs done it takes to believe they are: doing them it may look so for a moment. */
const STEADY = 8;
/** Pictures that look like no cube expected it takes to forget what it was, and many more in an algorithm. */
const STRANGE = 60;
/** A fit good enough to say that something is not there. */
const SURE = 0.66;
/** How much the white side has to face the camera to be the one in front, in all it may. */
const AHEAD = 0.75;
/** The middles of the edges of a side, and what is round each side as drawn: up, right, down and left. */
const EDGES = [1, 5, 7, 3];
const AROUND_IT: Record<Letter, string> = {
  U: "BRFL",
  D: "FRBL",
  F: "URDL",
  R: "UBDF",
  B: "ULDR",
  L: "UFDB",
};
/** A fit good enough to note down the colours of a side. */
const CLEAR = 0.74;
/** Pictures without the last layer after which what was read of it is old. */
const OLD = 240;

/**
 * Watches the cube all the time. A cube is fitted to every picture whichever its colours are; if the cross and the
 * pairs are done what is in view of the top layer says which case it is, and while an algorithm is being done the
 * picture says how far it goes.
 */
export class Eye {
  private readonly fitter: Fitter;
  private readonly top = new TopReader();
  private readonly round = new WholeReader();
  /** Follows the cube while it is turned as the solver likes. */
  private free: Loose | null = null;
  /** Pictures that look like no cube expected, less the ones that do. */
  private strange = 0;
  private pose: Pose | null = null;
  private plan: Plan | null = null;
  /** The cube with yellow up and blue in front, once known. */
  private cube: Cube | null = null;
  /** Whether every sticker of it is known, not only its case. */
  whole = false;
  private frame = 0;
  private other = 0;
  private stale = 0;
  /** How much more the pairs look done than not, lately. */
  private steady = 0;
  private gone = 0;
  /** Pictures in a row with another side in front. */
  private turned = 0;
  /** The white side in front: where, for how many pictures and for how many it is not seen. */
  private pale: { pose: Pose; seen: number; missed: number } | null = null;
  private drawn: { pose: Pose; side: number } | null = null;
  private believed: Belief | null = null;
  /** The sides seen whole, each as it was last. */
  readonly sides = new Map<Letter, Letter[]>();
  /** The ones already told as news: seeing them again is not. */
  private readonly told = new Set<Letter>();
  private taking = { key: "", times: 0 };
  /** The side of the cube the solver has in front, if it can be told. */
  facing: Letter | null = null;

  constructor(
    private readonly view: View,
    width: number,
    height: number,
  ) {
    this.fitter = new Fitter(width, height);
  }

  /** The cube now, held as the solver does if there are moves to follow. */
  get now(): Cube | null {
    return this.plan ? this.plan.now : this.cube;
  }
  get id(): number | null {
    return this.plan?.id ?? null;
  }
  get done(): number {
    return this.plan?.done ?? 0;
  }
  /** What the last layer may be, while it is not sure. */
  get belief(): Belief | null {
    return this.steady >= STEADY && this.stale < OLD ? this.believed : null;
  }

  /** Whether the cross is seen to be done, before the cube is known. */
  get crossed(): boolean {
    return this.round.cross > 2;
  }

  /** Knows the cube without reading it, and the moves expected. */
  begin(start: Cube, moves: readonly string[], id: number) {
    const now = this.now;
    const same = now && upright(now).join() === upright(start).join();
    if (!same) this.whole = true;
    this.cube = upright(start);
    this.plan = new Plan(id, start, moves);
    this.other = 0;
    this.strange = 0;
  }

  /** No more moves expected: just the cube where it is. */
  loose() {
    if (this.plan) this.cube = upright(this.plan.now);
    this.plan = null;
  }

  /** Someone says by hand how much of the plan is done. */
  jump(done: number) {
    this.plan?.jump(done);
  }

  forget() {
    this.steady = 0;
    this.cube = null;
    this.plan = null;
    this.top.forget();
    this.round.forget();
    this.believed = null;
    this.other = 0;
    this.strange = 0;
  }

  read(img: Frame): Seen {
    this.frame++;
    const events: EyeEvent[] = [];
    this.fitter.load(img);
    const white = this.white();
    const fit = white ?? (this.pale ? null : this.look());
    // The white side says nothing of the layers: only its own colours are noted down.
    if (fit && !white) this.think(fit, events);
    else this.stale++;
    // It was seen with no cross, and the cross was done since.
    if (!this.now && this.crossed && !crossOn(this.sides.get("D")))
      this.sides.delete("D");
    return {
      outline: this.draw(fit?.pose ?? null),
      events,
      fresh: fit && this.take(fit, white !== null),
    };
  }

  /** Notes down the side in front if it is seen whole; the first time it is news. */
  private take(fit: Fit, white: boolean): Fresh | null {
    // Half on the cube and half on what is behind it, it reads colours that are not there.
    if (!white && fit.score < CLEAR) return null;
    const m = matrix(fit.pose);
    const side = m[8] > m[6] && m[8] > m[7] ? 2 : m[7] > m[6] ? 1 : 0;
    if (m[6 + side]! < 0.6) return null;
    // Rows from the top of the picture and each from the left.
    const places = [1, 0, -1].flatMap((row) =>
      [-1, 0, 1].map((col): Vec =>
        side === 2
          ? [col, row, 1]
          : side === 1
            ? [col, 1, -row]
            : [1, row, -col],
      ),
    );
    const colors: Letter[] = [];
    for (const p of places) {
      const s = SEEN.findIndex((i) => {
        const { p: q, n } = STICKERS[i]!;
        const axis = side === 0 ? 0 : side === 1 ? 1 : 2;
        return n[axis] === 1 && q.every((v, k) => v === p[k]);
      });
      const odds = fit.odds.subarray(s * 6, s * 6 + 6);
      const most = Math.max(...odds);
      if (most < 0.55) return null;
      colors.push(LETTERS[odds.indexOf(most)]!);
    }
    const name = colors[4]!;
    // The white side has its own way to be found.
    if ((name === "D") !== white) return null;
    // The other two sides in view, where they are round this one: up, right, down and left.
    const [right, up, front] = [0, 1, 2].map((s) => middle(fit, s));
    const beside = white
      ? this.fitter.beside(fit.pose)
      : side === 2
        ? [up, right, null, null]
        : side === 1
          ? [null, right, front, null]
          : [up, null, null, front];
    this.straighten(name, colors, beside);
    const key = name + colors.join("");
    this.taking = {
      key,
      times: key === this.taking.key ? this.taking.times + 1 : 1,
    };
    if (this.taking.times !== 5) return null;
    const known = this.told.has(name);
    this.told.add(name);
    this.sides.set(name, colors);
    settle(this.sides)?.forEach((c, f) => this.sides.set(f, [...c]));
    // What was seen of the sides before is of another moment.
    if (name === "D" && !this.now && !crossOn(colors)) this.round.forget();
    if (known) return null;
    const at = places.map((p) => {
      const q = p.map((v, k) => (k === side ? 1.5 : v)) as unknown as Vec;
      return project(fit.pose, m, ...q);
    });
    const [a, b] = [at[3]!, at[5]!];
    return {
      side: name,
      colors,
      at,
      size: Math.hypot(b.x - a.x, b.y - a.y) / 2,
      angle: Math.atan2(b.y - a.y, b.x - a.x),
    };
  }

  /**
   * Turns what was read of a side as in the drawing, however the cube was held: by a side next to it (up, right, down
   * and left in the picture). With none in view `settle` finds out.
   */
  private straighten(
    name: Letter,
    colors: Letter[],
    beside: readonly (Letter | null | undefined)[],
  ) {
    const round = [...AROUND_IT[name]] as Letter[];
    const k = beside.findIndex((c) => c && round.includes(c));
    if (k === -1) return;
    const turned = quarters(colors, (k - round.indexOf(beside[k]!) + 4) % 4);
    colors.splice(0, 9, ...turned);
  }

  /** The white side, if it is the one in front. Twice in a row, so a shirt is not taken for it. */
  private white(): Fit | null {
    const { pale } = this;
    const fit = this.fitter.white(pale && pale.seen > 1 ? pale.pose : null);
    if (fit && matrix(fit.pose)[8] > AHEAD) {
      const near =
        pale !== null &&
        Math.hypot(fit.pose.x - pale.pose.x, fit.pose.y - pale.pose.y) <
          pale.pose.size;
      const seen = near ? pale.seen + 1 : 1;
      this.pale = { pose: fit.pose, seen, missed: 0 };
      this.pose = null;
      return seen > 1 ? fit : null;
    }
    if (pale && (pale.seen < 2 || ++pale.missed > 3)) this.pale = null;
    return null;
  }

  private look(): Fit | null {
    let fit = this.pose && this.fitter.track(this.pose);
    if (this.frame % (fit && fit.score > HERE ? CHECK : SEARCH) === 0) {
      const anew = this.fitter.search();
      // What it has stays unless the other is clearly better.
      if (anew && anew.score > (fit ? fit.score + 0.02 : 0)) fit = anew;
    }
    const good = fit && fit.score > (this.pose ? STILL : HERE) ? fit : null;
    this.pose = good?.pose ?? null;
    return good;
  }

  private think(fit: Fit, events: EyeEvent[]) {
    const { plan } = this;
    const centre = this.round.front(fit);
    if (centre !== null && fit.score > SURE) this.round.add(fit, centre);
    const doing =
      plan !== null && plan.done > 0 && plan.done < plan.moves.length;
    // Half way in an algorithm the centres may be anywhere.
    if (!doing && centre !== null) this.face(fit, centre);
    const now = this.now;
    if (now && !pairs(plan?.all[0] ?? now)) this.pair(fit, events);
    else this.lastLayer(fit, doing, events);
    if (!this.now) this.meet(events);
  }

  /** A cube just seen all round, whatever state it is in. */
  private meet(events: EyeEvent[]) {
    if (this.frame % 5) return;
    const { cube } = this.round;
    if (!cube) return;
    this.become(cube, true);
    events.push({ type: "cube", cube });
  }

  /** It is this cube from now on. */
  private become(cube: Cube, whole: boolean) {
    this.cube = cube;
    this.whole = whole;
    this.plan = null;
    this.other = 0;
    this.strange = 0;
    if (whole && pairs(cube)) this.top.know(cube);
  }

  /** Between the cross and the last layer: the pairs are put in as told or in any other way. */
  private pair(fit: Fit, events: EyeEvent[]) {
    const { plan } = this;
    if (plan) {
      const from = plan.done;
      plan
        .read(fit)
        .forEach((move, k) =>
          events.push({ type: "move", move, done: from + k + 1 }),
        );
      if (plan.done < from) events.push({ type: "back", done: plan.done });
      if (events.length) {
        this.stepped(events);
        return;
      }
      if (plan.explains(fit, 1 / 16) !== null) {
        this.strange = 0;
        return;
      }
    }
    const now = upright(this.now!);
    if (this.free?.cube.join() !== now.join()) this.free = new Loose(now);
    const free = this.free!;
    const next = free.read(fit);
    if (next) {
      this.become(next, true);
      events.push({ type: "cube", cube: next });
      return;
    }
    if (free.doubt < STRANGE) return;
    // Too much was turned out of sight: the cube as seen since, if it was seen all round.
    const seen = this.round.cube;
    if (seen) {
      this.become(seen, true);
      events.push({ type: "cube", cube: seen });
    } else if (free.doubt > 3 * STRANGE) {
      this.forget();
      events.push({ type: "open" });
    }
  }

  /** The last layer: its case is read, and then its algorithm followed. */
  private lastLayer(fit: Fit, doing: boolean, events: EyeEvent[]) {
    const { plan } = this;
    const front = this.top.front(fit);
    // Half way in an algorithm a finger over what was turned can make it look like another last layer.
    const step = plan?.explains(fit) ?? null;
    const onWay = step !== null && step > plan!.done;
    if (plan) {
      const from = plan.done;
      plan
        // With the pairs in their place it can only be one of the few cubes of the list that have them.
        .read(fit, typeof front === "number" && !onWay ? pairs : undefined)
        .forEach((move, k) =>
          events.push({ type: "move", move, done: from + k + 1 }),
        );
      if (plan.done < from) events.push({ type: "back", done: plan.done });
      if (events.length) this.stepped(events);
    }
    if (step !== null) {
      this.other = 0;
      this.strange = 0;
    }
    if (onWay) return;
    // With nothing known, a sticker out of its place in the lower rows is enough to see that it is not there yet.
    const early = !this.now && this.round.apart;
    if (typeof front !== "number" || early || !this.top.add(fit, front)) {
      this.stale++;
      if (early) {
        this.top.forget();
        this.believed = null;
      }
      if (front !== null) this.steady = Math.max(0, this.steady - 3);
      if (front === "mixed" || (step === null && fit.score > SURE))
        this.odd(fit, doing, events);
      return;
    }
    this.steady = Math.min(2 * STEADY, this.steady + 1);
    this.strange = Math.max(0, this.strange - 3);
    this.stale = 0;
    if (doing) this.face(fit, front);
    const belief = this.top.belief;
    this.believed = belief;
    this.check(belief, events);
  }

  /** Something that is neither the cube it was nor one on its way: after a while, it was mixed. */
  private odd(fit: Fit, doing: boolean, events: EyeEvent[]) {
    const now = this.now;
    if (now) {
      if (this.free?.cube.join() !== upright(now).join())
        this.free = new Loose(upright(now));
      if (this.free!.like(fit)) return;
    }
    const patience = doing ? 20 : this.plan?.moves.length ? 5 : 1;
    if (++this.strange < patience * STRANGE) return;
    this.strange = 0;
    this.top.forget();
    this.believed = null;
    if (!now) return;
    this.forget();
    this.sides.clear();
    this.told.clear();
    events.push({ type: "lost" });
  }

  /** The side the solver has in front, once it lasts. */
  private face(fit: Fit, front: number) {
    const facing = this.towards(fit, front);
    this.turned = facing === this.facing ? 0 : this.turned + 1;
    if (this.turned > (this.facing ? 8 : 1)) {
      this.facing = facing;
      this.turned = 0;
    }
  }

  /** The moves went on: what was read of the top is of another cube. */
  private stepped(events: EyeEvent[]) {
    const plan = this.plan!;
    this.cube = upright(plan.now);
    if (this.whole && pairs(this.cube)) this.top.know(this.cube);
    else this.top.forget();
    this.believed = null;
    this.other = 0;
    if (plan.moves.length && plan.done === plan.moves.length && !this.whole) {
      this.forget();
      events.push({ type: "open" });
    }
  }

  /** What was read of the last layer against the cube it should be. */
  private check(belief: Belief | null, events: EyeEvent[]) {
    const { plan, cube } = this;
    if (!belief || (!cube && this.steady < STEADY)) return;
    if (cube && this.top.fits(upright(plan?.now ?? cube))) {
      this.other = 0;
      // The same case, and now the rest of it is known too.
      if (belief.whole && belief.sure && !this.whole) {
        this.whole = true;
        if (!plan) this.cube = belief.cube;
      }
      return;
    }
    const now = plan?.now ?? cube;
    // The yellows do not come undone by themselves: that takes longer to believe.
    const undone = now && isOriented(upright(now)) && !isOriented(belief.cube);
    const doing = plan && plan.done > 0 && plan.done < plan.moves.length;
    if (cube && ++this.other < (undone || doing ? OTHER_DOING : OTHER)) return;
    if (!belief.sure) {
      // Surely not that one any more, and which one it is takes another side.
      const turned = belief.yellow && now && !alike(upright(now), belief);
      if (cube && (turned ? this.other > 20 : this.other > 45)) {
        this.cube = null;
        this.plan = null;
        this.other = 0;
        events.push({ type: "open" });
      }
      return;
    }
    if (plan) {
      // Another place of the same list: it was done out of sight, or started over.
      const spots = plan.all.flatMap((c, n) =>
        alike(upright(c), belief) ? [n] : [],
      );
      const to = spots.find((n) => n > plan.done) ?? spots[0];
      if (to !== undefined) {
        const from = plan.done;
        plan.jump(to);
        for (let k = from; k < to; k++)
          events.push({ type: "move", move: plan.moves[k]!, done: k + 1 });
        if (to < from) events.push({ type: "back", done: to });
        this.stepped(events);
        return;
      }
    }
    this.other = 0;
    this.cube = belief.cube;
    this.whole = belief.whole;
    this.plan = null;
    events.push({ type: "cube", cube: belief.cube });
  }

  /** The side the solver has in front: the one the camera sees, or the one behind it if the camera is across. */
  private towards({ pose }: Fit, front: number): Letter {
    const near = Math.sin(pose.yaw) > Math.cos(pose.yaw) ? front + 1 : front;
    return AROUND[(near + (this.view === "facing" ? 2 : 0)) % 4]!;
  }

  /** The side that faces the camera most. */
  private draw(seen: Pose | null): Outline | null {
    if (seen) {
      const m = matrix(seen);
      const near = [m[6], m[7], m[8]];
      const best = near.indexOf(Math.max(...near));
      const old = this.drawn?.side;
      // Another side only if it is clearly nearer, so it does not jump from one to the other.
      const side =
        old !== undefined && near[old]! > near[best]! - 0.15 ? old : best;
      const { pose: a } = this.drawn ?? { pose: seen };
      const b = seen;
      const close =
        Math.hypot(a.x - b.x, a.y - b.y) < b.size &&
        Math.abs(a.yaw - b.yaw) < 0.4 &&
        Math.abs(a.pitch - b.pitch) < 0.4;
      // A little at a time, so it does not shake.
      const pose = close
        ? (Object.fromEntries(
            (Object.keys(b) as (keyof Pose)[]).map((k) => [
              k,
              a[k] + 0.5 * (b[k] - a[k]),
            ]),
          ) as Pose)
        : b;
      this.drawn = { pose, side };
      this.gone = 0;
    } else if (++this.gone > 3) this.drawn = null;
    if (!this.drawn) return null;
    const { pose, side } = this.drawn;
    const m = matrix(pose);
    const [u, v] = [0, 1, 2].filter((k) => k !== side) as [number, number];
    const square = (x: number, y: number, h: number): Point[] =>
      (
        [
          [-h, -h],
          [h, -h],
          [h, h],
          [-h, h],
        ] as const
      ).map(([i, j]) => {
        const p = [0, 0, 0];
        p[side] = 1.5;
        p[u] = x + i;
        p[v] = y + j;
        return project(pose, m, p[0]!, p[1]!, p[2]!);
      });
    const out: Outline = {
      edge: square(0, 0, 1.5),
      cells: [-1, 0, 1].flatMap((y) =>
        [-1, 0, 1].map((x) => square(x, y, 0.43)),
      ),
    };
    return out;
  }
}

const MIDDLES = [0, 1, 2].map((axis) =>
  SEEN.findIndex((i) => {
    const { p, n } = STICKERS[i]!;
    return n[axis] === 1 && p.every((v, k) => v === (k === axis ? 1 : 0));
  }),
);
/** The colour of the middle of a side in view (right, up or front), if it is seen well. */
const middle = ({ odds }: Fit, side: number): Letter | null => {
  const at = MIDDLES[side]! * 6;
  const all = odds.subarray(at, at + 6);
  const most = Math.max(...all);
  return most > 0.6 ? LETTERS[all.indexOf(most)]! : null;
};

/** Nine colours turned that many quarters against the clock. */
const quarters = (colors: readonly Letter[], n: number): Letter[] => {
  let out = [...colors];
  for (let k = 0; k < n; k++)
    out = [2, 5, 8, 1, 4, 7, 0, 3, 6].map((i) => out[i]!);
  return out;
};

/** Whether the white side has its cross, for all that was seen of it. */
const crossOn = (white: readonly Letter[] | undefined): boolean =>
  !white || EDGES.every((i) => white[i] === "D");

/** Whether a cube is the one believed in, in all that is known of that one. */
const alike = (cube: Cube, { cube: seen, whole }: Belief): boolean =>
  STICKERS.every((_, i) => {
    const [a, b] = [letterAt(cube, i), letterAt(seen, i)];
    return whole ? a === b : (a === "U") === (b === "U");
  });

/** The two lower rows done, however it is held: the only cubes the top can be read of. */
const pairs = (cube: Cube): boolean => {
  const c = upright(cube);
  return STICKERS.every((s, i) => s.p[1] === 1 || letterAt(c, i) === s.f);
};
