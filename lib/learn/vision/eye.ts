import {
  isOriented,
  isSolved,
  LETTERS,
  letterAt,
  NORMAL,
  STICKERS,
  upright,
  type Cube,
  type Letter,
  type Vec,
} from "../cube";
import type { Point } from "../draw";
import { facesOf, readAnyTurn, settle, type Faces } from "../facelets";
import type { Frame } from "./color";
import { Fitter, type Fit } from "./fit";
import type { Outline } from "./outline";
import { Loose } from "./loose";
import { Place } from "./place";
import { clearOf, least, looksOf, Plan } from "./plan";
import { WholeReader } from "./whole";
import { matrix, project, SEEN, SIDE, type Pose } from "./pose";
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
/** Pictures the outline stays with the cube out of sight, behind the fingers. */
const LINGER = 8;
/** Pictures in a row that have to say something else before what was known is dropped. */
const OTHER = 10;
/** The same half way in an algorithm, or if it goes back to an earlier phase: fingers hide a lot by then. */
const OTHER_DOING = 90;
/** What a picture counts of those if the case explains it better than any step of the algorithm. */
const NO_STEP = 3;
/** Pictures with the pairs done and a sure case to believe that they were finished in another way than told. */
const FINISHED = 12;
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
/** How much better than any other cube the white side has to explain the picture. */
const PLAIN = 0.6;
/** Pictures in a row with the same colours it takes to note them down. */
const TAKEN = 5;
/** Stickers of a side out of place for it to be of another cube, and how many such sides say it was mixed. */
const FAR = 4;
const MIXED = 2;
/** Pictures for which a side read apart says that the last layer is still far. */
const LATELY = 250;
/** How much it has to be seen solved: a few pictures with two sides, or many with only one. */
const PROVEN = 24;
const TWO = 6;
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
  private readonly place = new Place();
  private plan: Plan | null = null;
  /** The cube with yellow up and blue in front, once known. */
  private cube: Cube | null = null;
  /** Whether every sticker of it is known, not only its case. */
  whole = false;
  private frame = 0;
  private other = 0;
  /** Pictures that say the last pairs were done out of the plan. */
  private ahead = 0;
  private stale = 0;
  /** How much more the pairs look done than not, lately. */
  private steady = 0;
  private gone = 0;
  /** The white side in front: where, for how many pictures and for how many it is not seen. */
  private pale: { pose: Pose; seen: number; missed: number } | null = null;
  private drawn: { pose: Pose; side: number } | null = null;
  /** How much it was seen solved. */
  private sight = 0;
  private believed: Belief | null = null;
  /** The sides seen whole, each as it was last. */
  readonly sides = new Map<Letter, Letter[]>();
  /** The ones already told as news: seeing them again is not. */
  private readonly told = new Set<Letter>();
  /** The ones seen since that the cube known cannot have. */
  private readonly wrong = new Set<Letter>();
  /** The last picture where a side was seen with other colours in it than the last layer leaves. */
  private apart = -LATELY;
  /** Whether what it is given turned out to be the reflection of a cube, as some webcams give it. */
  reflected = false;
  /** The side in front, however it is turned, for how many pictures, and how each of them says it is held. */
  private taking = {
    key: "",
    times: 0,
    held: new Map<string, number>(),
    noted: false,
  };
  constructor(width: number, height: number) {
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

  /** Whether a cube that has to be solved was seen to be. */
  get proven(): boolean {
    return this.sight >= PROVEN;
  }

  /** Somebody says whether it is. */
  vouch(solved: boolean) {
    this.sight = solved ? PROVEN : 0;
  }

  /** How much of the cube was seen since the cross was done, from 0 to 1. */
  get part(): number {
    return this.round.part;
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
    this.sides.clear();
    this.wrong.clear();
  }

  read(img: Frame): Seen {
    this.frame++;
    const events: EyeEvent[] = [];
    this.fitter.load(img);
    const white = this.white();
    const fit = white ?? (this.pale ? null : this.look());
    this.place.see(fit?.pose ?? null);
    // The white side says nothing of the layers: only its own colours are noted down.
    if (fit && !white) this.think(fit, events);
    else this.stale++;
    const { now } = this;
    if (!now || !isSolved(now)) this.sight = 0;
    else if (fit && !white) this.sight += evenly(fit);
    // It was seen with no cross, and the cross was done since.
    if (!this.now && this.crossed && !crossOn(this.sides.get("D")))
      this.sides.delete("D");
    const fresh = fit && this.take(fit, white !== null, events);
    return { outline: this.draw(fit?.pose ?? null), events, fresh };
  }

  /** Notes down the side in front if it is seen whole; the first time it is news. */
  private take(fit: Fit, white: boolean, events: EyeEvent[]): Fresh | null {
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
    const key = [0, 1, 2, 3]
      .map((n) => name + quarters(colors, n).join(""))
      .sort()[0]!;
    if (key !== this.taking.key)
      this.taking = { key, times: 0, held: new Map(), noted: false };
    const { held } = this.taking;
    if (this.taking.noted) return null;
    const times = ++this.taking.times;
    // The other two sides in view, where they are round this one: up, right, down and left.
    const [right, up, front] = [0, 1, 2].map((s) => middle(fit, s));
    const beside = white
      ? this.fitter.beside(fit.pose)
      : side === 2
        ? [up, right, null, null]
        : side === 1
          ? [null, right, front, null]
          : [up, null, null, front];
    if (this.straighten(name, colors, beside)) {
      const way = colors.join("");
      held.set(way, (held.get(way) ?? 0) + 1);
    }
    const [way, second] = [...held].sort((a, b) => b[1] - a[1]);
    // What is next to the white side is seen badly: some more pictures if they do not agree, and if it matters.
    const agreed =
      !white ||
      quarters(colors, 1).join() === colors.join() ||
      (way?.[1] ?? 0) - (second?.[1] ?? 0) > 1;
    if (times < (agreed ? TAKEN : 2 * TAKEN)) return null;
    this.taking.noted = true;
    if (way) colors.splice(0, 9, ...([...way[0]] as Letter[]));
    const known = this.told.has(name);
    this.told.add(name);
    this.sides.set(name, colors);
    const whole = settle(this.sides);
    whole?.forEach((c, f) => this.sides.set(f, [...c]));
    const own = colors.filter((c) => c === name).length;
    if (name !== "U" && own < (white ? 9 : 6)) this.apart = this.frame;
    if (this.now) this.compare(name, events);
    else if (this.sides.size === 6) {
      const read = (turned: (side: Letter[]) => Letter[]) =>
        readAnyTurn(
          Object.fromEntries(
            [...this.sides].map(([f, c]) => [f, turned(c)]),
          ) as Faces,
        ).cube;
      let cube = read((c) => c);
      if (!cube) {
        cube = read((c) => [2, 1, 0, 5, 4, 3, 8, 7, 6].map((i) => c[i]!));
        this.reflected = cube !== null;
      }
      if (cube) {
        this.become(cube, true);
        events.push({ type: "cube", cube });
      }
    }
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

  /** Whether the side just read may be of the cube known, now or in any step of what is being done. */
  private compare(name: Letter, events: EyeEvent[]) {
    const colors = this.sides.get(name)!;
    const cubes = this.plan?.all ?? [this.cube!];
    const off = Math.min(
      ...cubes.flatMap((c) => {
        const is = facesOf(upright(c))[name];
        return [0, 1, 2, 3].map(
          (n) => quarters(is, n).filter((l, i) => l !== colors[i]).length,
        );
      }),
    );
    if (off < 2) this.wrong.clear();
    if (off < FAR) return;
    this.wrong.add(name);
    if (this.wrong.size < MIXED) return;
    // It was seen all round since: no need to ask for it again.
    const seen = this.round.cube;
    if (seen) {
      this.become(seen, true);
      events.push({ type: "cube", cube: seen });
      return;
    }
    // Those are of the new cube: they are the first ones of it.
    const kept = [...this.wrong].map((f) => [f, this.sides.get(f)!] as const);
    this.forget();
    this.told.clear();
    kept.forEach(([f, c]) => this.sides.set(f, c));
    events.push({ type: "lost" });
  }

  /**
   * Turns what was read of a side as in the drawing, however the cube was held: by a side next to it (up, right, down
   * and left in the picture). False with none in view: `settle` finds out.
   */
  private straighten(
    name: Letter,
    colors: Letter[],
    beside: readonly (Letter | null | undefined)[],
  ): boolean {
    const round = [...AROUND_IT[name]] as Letter[];
    const k = beside.findIndex((c) => c && round.includes(c));
    if (k === -1) return false;
    const turned = quarters(colors, (k - round.indexOf(beside[k]!) + 4) % 4);
    colors.splice(0, 9, ...turned);
    return true;
  }

  /** The white side, if it is the one in front. Twice in a row, so a shirt is not taken for it. */
  private white(): Fit | null {
    const { pale } = this;
    const found = this.fitter.white(pale && pale.seen > 1 ? pale.pose : null);
    const fit = found && this.place.admits(found.pose, false) ? found : null;
    const again = !pale || this.frame % CHECK === 0;
    if (fit && again && !this.plainly(fit)) this.pale = null;
    else if (fit && matrix(fit.pose)[8] > AHEAD) {
      const near =
        pale !== null &&
        Math.hypot(fit.pose.x - pale.pose.x, fit.pose.y - pale.pose.y) <
          pale.pose.size;
      const seen = near ? pale.seen + 1 : 1;
      this.pale = { pose: fit.pose, seen, missed: 0 };
      this.pose = null;
      return seen > 1 ? fit : null;
    }
    if (this.pale && (this.pale.seen < 2 || ++this.pale.missed > 3))
      this.pale = null;
    return null;
  }

  /**
   * Whether that is not a white sticker at the edge of another side with something white behind it: then a cube as
   * large fits there with its own colour in the middle.
   */
  private plainly({ pose, score }: Fit): boolean {
    const other = this.pose
      ? this.fitter.track(this.pose)
      : this.fitter.search();
    if (!other || other.score < SURE) return true;
    const m = matrix(other.pose);
    const front = m[8] > m[6];
    const own = middle(other, front ? 2 : 0);
    if (own === null || own === "D") return true;
    // Another cube much smaller than the side is only a piece of what is there.
    const like = other.pose.size / pose.size;
    if (like < 0.8 || like > 1.25) return true;
    // Both may be: the one it was following, or else the one that explains more of the picture.
    if (this.pose && other.score > CLEAR) return false;
    const there = this.fitter.around(pose)?.score ?? 0;
    return score + there - other.score > PLAIN;
  }

  private look(): Fit | null {
    let fit = this.pose && this.fitter.track(this.pose);
    if (fit && !this.place.allows(fit.pose)) fit = null;
    if (this.frame % (fit && fit.score > HERE ? CHECK : SEARCH) === 0) {
      const anew = this.fitter.search();
      // What it has stays unless the other is clearly better.
      if (
        anew &&
        anew.score > (fit ? fit.score + 0.02 : HERE) &&
        this.place.admits(anew.pose, anew.score > SURE)
      )
        fit = anew;
    }
    const good = fit && fit.score > (this.pose ? STILL : HERE) ? fit : null;
    this.pose = good?.pose ?? null;
    return good;
  }

  private think(fit: Fit, events: EyeEvent[]) {
    const { plan } = this;
    const centre = this.round.front(fit);
    if (centre !== null && fit.score > SURE) this.round.add(fit, centre);
    const doing = plan?.busy ?? false;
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
    // They were of the cube before: what is seen from now on is compared with this one.
    this.sides.clear();
    this.wrong.clear();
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
    if (this.finished(fit, now, free.like(fit), events)) return;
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

  /**
   * The last pairs, done in another way than told: the picture is not of the cube known, its lower rows are done and
   * the top is surely a case. Not if the slot out of sight was open: nobody saw it done.
   */
  private finished(
    fit: Fit,
    now: Cube,
    expected: boolean,
    events: EyeEvent[],
  ): boolean {
    const front = expected ? null : this.top.front(fit);
    if (
      typeof front !== "number" ||
      !slotDone(now, AROUND[(front + 2) % 4]!, AROUND[(front + 3) % 4]!) ||
      !this.top.add(fit, front)
    ) {
      if (expected && this.ahead) {
        this.ahead = 0;
        this.top.forget();
      }
      return false;
    }
    if (!this.ahead) {
      this.top.forget();
      this.top.add(fit, front);
    }
    this.ahead++;
    const { belief } = this.top;
    if (this.ahead < FINISHED || !belief?.sure) return false;
    this.ahead = 0;
    this.become(belief.cube, belief.whole);
    events.push({ type: "cube", cube: belief.cube });
    return true;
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
      // Before it starts, the top turned by hand looks nearly the same: the case itself has to say so.
      if (doing && typeof front !== "number") this.other = 0;
      this.strange = 0;
    }
    if (onWay) return;
    // With nothing known, a sticker out of its place in the lower rows is enough to see that it is not there yet.
    const early =
      !this.now && (this.round.apart || this.frame - this.apart < LATELY);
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
    const belief = this.top.belief;
    this.believed = belief;
    // A step may look nearly like it by chance: the case has to explain the picture better.
    const astray =
      belief !== null &&
      (step === null ||
        plan!.misses(fit) > least(clearOf(fit), looksOf(belief.cube)) + 1);
    if (doing && !astray) this.other = 0;
    this.check(belief, astray, events);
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
    this.told.clear();
    events.push({ type: "lost" });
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
  private check(belief: Belief | null, astray: boolean, events: EyeEvent[]) {
    const { plan, cube } = this;
    if (!belief || (!cube && this.steady < STEADY)) return;
    // Half way in an algorithm the top may be as in the case and the rows below not.
    const other = astray && (plan?.busy ?? false);
    if (cube && !other && this.top.fits(upright(plan?.now ?? cube))) {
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
    const slow = undone || plan?.busy;
    this.other += slow && astray && belief.sure ? NO_STEP : 1;
    if (cube && this.other < (slow ? OTHER_DOING : OTHER)) return;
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
    } else if (++this.gone > LINGER) this.drawn = null;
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

/** The pair that goes between those sides, in its place; the cube with yellow up. */
const slotDone = (cube: Cube, a: Letter, b: Letter): boolean =>
  STICKERS.every(({ p, f }, i) => {
    const mine = [a, b].every((l) =>
      NORMAL[l].every((v, k) => k === 1 || v === 0 || v === p[k]),
    );
    return !mine || p[1] === 1 || letterAt(cube, i) === f;
  });

/** How much a picture says that the cube is solved: every side of one colour, as far as fingers let see. */
function evenly(fit: Fit): number {
  const sides = [0, 1, 2].map((s) =>
    clearOf(fit).flatMap(([k, c]) => (SIDE[k] === s ? [c] : [])),
  );
  if (sides.some((s) => s.some((c) => c !== s[0]))) return 0;
  // With two of them whole there is no other cube it can be.
  if (sides.filter((s) => s.length > 5).length > 1) return TWO;
  return sides.some((s) => s.length > 7) ? 1 : 0;
}
