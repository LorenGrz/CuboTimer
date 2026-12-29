import { PHASES, phasesOf, type PhaseName } from "./coach";
import { centerAt, NORMAL, type Cube, type Letter, type Vec } from "./cube";
import type { Point } from "./draw";
import type { Outline } from "./vision/outline";
import type { Refs, Frame } from "./vision/color";
import {
  Eye,
  type EyeEvent,
  type Fresh,
  type Known,
  type Lately,
  type Seen,
} from "./vision/eye";
import { WORK } from "./vision/camera";
import { cornerOf, type View } from "./vision/pose";

/** Moves somebody wants done: the camera says how they go. */
export type Guide = {
  /** Changes when it starts over. */
  id: number;
  start: Cube;
  plan: readonly string[];
  done: number;
  /** The move to draw an arrow for. */
  next: string | undefined;
  /** An exercise: another cube than the ones of the plan is a mistake, not another start. */
  strict: boolean;
  onEvents: (events: EyeEvent[]) => void;
};

/** What the app knows of the cube right now, wherever in the app. */
export type Live = {
  cube: Cube | null;
  known: Known;
  /** The phase the solve is in. An algorithm undoes some of what is done on its way: that is not going back. */
  phase: PhaseName | null;
  refs: Refs | null;
  /** The sides seen lately while the cube is not known. */
  lately: Lately[];
  /** The last side read, for its flight to the drawing. */
  fresh: (Fresh & { id: number }) | null;
};

/** How long the cube has to stay taken apart, out of any algorithm, to say the solve went back. */
const BACK_MS = 4000;

/**
 * The one eye of the app. The camera hands it every frame; whoever shows the cube listens to `live`, and
 * whoever wants some moves done sets a guide. With no guide it just follows the cube wherever it goes.
 */
export class Watcher {
  private eye: Eye;
  private readonly heard = new Set<() => void>();
  private guide: Guide | null = null;
  private key = "";
  private live: Live;
  private n = 0;
  /** Since when the cube is in an earlier phase than the one reached. */
  private behind: number | null = null;

  constructor(
    view: View,
    private refs: Refs | null,
  ) {
    this.eye = new Eye(cornerOf(view), WORK.width, WORK.height);
    this.live = {
      cube: null,
      known: this.eye.known,
      phase: null,
      lately: [],
      refs,
      fresh: null,
    };
  }

  subscribe = (f: () => void) => {
    this.heard.add(f);
    return () => {
      this.heard.delete(f);
    };
  };
  get = (): Live => this.live;

  get next(): string | undefined {
    return this.guide?.next;
  }
  /** The axes of the cube in the picture, as the solver holds it: what R or U means now. */
  axes(outline: Outline): Pick<Outline, "axes" | "towards"> {
    const { axes, towards } = outline;
    const hold = this.eye.follower?.hold;
    if (!axes || !towards || !hold) return {};
    const own = (f: Letter) => NORMAL[centerAt(hold, f)];
    const [x, y, z] = [own("R"), own("U"), own("F")];
    const part = (v: Vec): Point => ({
      x: v[0] * axes.x.x + v[1] * axes.y.x + v[2] * axes.z.x,
      y: v[0] * axes.x.y + v[1] * axes.y.y + v[2] * axes.z.y,
    });
    const dot = (v: Vec) => v.reduce((s, n, i) => s + n * towards[i]!, 0);
    return {
      axes: { o: axes.o, x: part(x), y: part(y), z: part(z) },
      towards: [dot(x), dot(y), dot(z)],
    };
  }
  get tracker() {
    return this.eye.follower?.tracker;
  }
  /** How sure it is of the side in view while the cube is not known. */
  get progress(): number {
    return this.eye.progress;
  }

  follow(guide: Guide) {
    const { eye } = this;
    eye.strict = guide.strict;
    if (eye.follower?.id !== guide.id || !this.guide)
      eye.begin(guide.start, guide.plan, guide.id, this.refs ?? undefined);
    if (eye.follower?.done !== guide.done) eye.jump(guide.done);
    this.guide = guide;
    this.tell(null);
  }

  release() {
    this.guide = null;
    this.eye.strict = false;
    this.loose();
  }

  /** Somebody says which cube it is. */
  assume(cube: Cube) {
    this.eye.begin(cube, [], 0, this.refs ?? undefined);
    this.guide?.onEvents([{ type: "cube", cube, refs: this.eye.refs }]);
    this.tell(null, true);
  }

  /** Starts from nothing: another cube, or another light. */
  forget() {
    this.eye.forget();
    this.refs = null;
    this.tell(null, true);
  }

  read(img: Frame): Seen {
    const seen = this.eye.read(img);
    const { events, fresh } = seen;
    for (const e of events) if (e.type === "cube") this.refs = e.refs;
    if (events.length)
      if (this.guide) this.guide.onEvents(events);
      else this.loose();
    this.tell(
      fresh,
      events.some((e) => e.type === "lost") ||
        (events.some((e) => e.type === "cube") && !this.live.cube),
    );
    return seen;
  }

  /** With no moves expected, wherever the cube is now is a new start. */
  private loose() {
    const now = this.eye.follower?.now;
    if (now) this.eye.begin(now, [], 0);
  }

  /** The phase to show for a cube: the one reached, unless it was really taken apart. */
  private phaseOf(cube: Cube, anew: boolean): PhaseName {
    const now = phasesOf(cube).now;
    const old = this.live.phase;
    if (anew || !old || PHASES.indexOf(now) >= PHASES.indexOf(old)) {
      this.behind = null;
      return now;
    }
    const t = performance.now();
    this.behind ??= t;
    const { guide } = this;
    const doing = guide && guide.done > 0 && guide.done < guide.plan.length;
    if (doing || t - this.behind < BACK_MS) return old;
    this.behind = null;
    return now;
  }

  private tell(fresh: Fresh | null, anew = false) {
    const { eye } = this;
    const cube = eye.follower?.now ?? null;
    const { known } = eye;
    const lately = cube ? [] : eye.lately;
    // Out of sight half way through an algorithm it is still in that phase, unless it is seen mixed.
    const mixed = lately.filter((l) => !l.pairs).length > 2;
    const { phase: old } = this.live;
    const phase = cube
      ? this.phaseOf(cube, anew)
      : mixed || old === "done"
        ? null
        : old;
    const key = `${lately.map((l) => l.letters.join("")).join("")}|${phase}|${cube?.join() ?? ""}|${known.missing.join("")}|${known.problem?.kind ?? ""}|${Object.values(known.faces).flat().join("")}`;
    if (key === this.key && !fresh) return;
    this.key = key;
    this.live = {
      cube: same(cube, this.live.cube) ? this.live.cube : cube,
      known,
      phase,
      lately,
      refs: this.refs,
      fresh: fresh ? { ...fresh, id: ++this.n } : this.live.fresh,
    };
    this.heard.forEach((f) => f());
  }
}

const same = (a: Cube | null, b: Cube | null) =>
  a === b || (a !== null && b !== null && a.every((s, i) => s === b[i]));
