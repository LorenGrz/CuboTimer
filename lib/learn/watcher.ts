import { facesOf } from "./facelets";
import { PHASES, phasesOf, type PhaseName } from "./coach";
import {
  hasCross,
  isOriented,
  isSolved,
  LETTERS,
  upright,
  type Cube,
  type Letter,
} from "./cube";
import { WORK } from "./vision/camera";
import { reflect, type Frame } from "./vision/color";
import { Eye, type EyeEvent, type Fresh, type Seen } from "./vision/eye";

/** Moves somebody wants done: the camera says how they go. */
export type Guide = {
  /** Changes when it starts over. */
  id: number;
  start: Cube;
  plan: readonly string[];
  done: number;
  onEvents: (events: EyeEvent[]) => void;
};

/** The cube unfolded with yellow up; null where it is not known. */
export type Net = Record<Letter, readonly (Letter | null)[]>;

/** What the app knows of the cube right now, wherever in the app. */
export type Live = {
  cube: Cube | null;
  /** The last one known, not solved yet: what to go on showing while it is read again. */
  before: Cube | null;
  /** Whether all of it was seen or worked out, not only the case it has. */
  whole: boolean;
  net: Net;
  /** The last side seen for the first time, for its flight to the drawing. */
  fresh: (Fresh & { id: number }) | null;
  /** The phase the solve is in. An algorithm undoes some of what is done on its way: that is not going back. */
  phase: PhaseName | null;
  /** While the cube is not known, the last layers it can be, one for each case. */
  options: readonly Cube[];
  /** With the cross done and the cube not known yet, how much of it was read, in tenths. */
  part: number;
  /** How long the last solve took, in ms, from its first turn. */
  time: number | null;
  /** Whether it was seen solved, and not only worked out from the moves. */
  solved: boolean;
  /** Whether the camera gives its picture already mirrored. */
  reflected: boolean;
};

const EMPTY = Object.fromEntries(
  LETTERS.map((f) => [
    f,
    Array.from({ length: 9 }, (_, i) => (i === 4 ? f : null)),
  ]),
) as unknown as Net;

/** How long the cube has to stay taken apart, out of any algorithm, to say the solve went back. */
const BACK_MS = 4000;
/** Pictures the list of cases has to stay the same to be shown. */
const CALM = 10;

/**
 * The one eye of the app. The camera hands it every frame; whoever shows the cube listens to `live`, and
 * whoever wants some moves done sets a guide. With no guide it just looks at the cube.
 */
export class Watcher {
  private readonly eye = new Eye(WORK.width, WORK.height);
  /** The camera gives its picture mirrored: it is read the other way round. */
  private reflected = false;
  private readonly heard = new Set<() => void>();
  private guide: Guide | null = null;
  private key = "";
  private flights = 0;
  private live: Live = {
    cube: null,
    before: null,
    whole: false,
    net: EMPTY,
    fresh: null,
    phase: null,
    options: [],
    part: 0,
    time: null,
    solved: false,
    reflected: false,
  };
  private coming = { key: "", options: [] as readonly Cube[], frames: 0 };
  /**
   * When the solve started. With the mixed cube known (`read`) that is its first turn; if the cube was only seen
   * with the cross done, when it was first seen mixed.
   */
  private clock: { at: number; read: string | null } | null = null;
  private time: number | null = null;
  /** When it seemed to be solved. */
  private ended: number | null = null;
  /** Since when the cube is in an earlier phase than the one reached. */
  private behind: number | null = null;

  subscribe = (f: () => void) => {
    this.heard.add(f);
    return () => {
      this.heard.delete(f);
    };
  };
  get = (): Live => this.live;

  follow(guide: Guide) {
    const { eye } = this;
    if (eye.id !== guide.id || !this.guide)
      eye.begin(guide.start, guide.plan, guide.id);
    if (eye.done !== guide.done) eye.jump(guide.done);
    this.guide = guide;
    this.tell();
  }

  release() {
    this.guide = null;
    this.eye.loose();
  }

  /** Somebody says which cube it is. */
  assume(cube: Cube) {
    this.eye.forget();
    this.eye.begin(cube, [], 0);
    this.eye.loose();
    this.eye.vouch(isSolved(cube));
    this.guide?.onEvents([{ type: "cube", cube }]);
    this.tell(true);
  }

  /** Starts from nothing. */
  forget() {
    this.eye.forget();
    this.live = { ...this.live, before: null };
    this.key = "";
    this.tell(true);
  }

  read(img: Frame): Seen {
    const seen = this.eye.read(this.reflected ? reflect(img) : img);
    if (this.eye.reflected) {
      this.reflected = !this.reflected;
      this.eye.reflected = false;
    }
    const { events } = seen;
    if (events.length) this.guide?.onEvents(events);
    this.tell(
      events.some((e) => e.type === "lost") ||
        (events.some((e) => e.type === "cube") && !this.live.cube),
      seen.fresh,
    );
    return seen;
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

  /** The cases it can be, changed only when they last: they come and go while the cube moves. */
  private calm(options: readonly Cube[]): readonly Cube[] {
    const key = options.map((c) => c.join()).join("/");
    if (key !== this.coming.key) this.coming = { key, options, frames: 0 };
    return ++this.coming.frames > CALM ? options : this.live.options;
  }

  private tick(cube: Cube | null) {
    const at = performance.now();
    if (!cube) {
      if (!this.eye.sides.size || this.clock) return;
      this.clock = { at, read: null };
      this.time = null;
      return;
    }
    if (isSolved(cube)) {
      this.ended ??= at;
      if (!this.eye.proven) return;
      if (this.clock) this.time = this.ended - this.clock.at;
      this.clock = null;
      return;
    }
    this.ended = null;
    const now = upright(cube).join();
    const mixed = !this.live.cube && !hasCross(cube);
    if (!this.clock || mixed) {
      this.clock = { at, read: mixed ? now : null };
      this.time = null;
    } else if (this.clock.read !== null && this.clock.read !== now)
      this.clock = { at, read: null };
  }

  /** All that is known, as the cube unfolded. */
  private net(cube: Cube | null): Net {
    const { sides, whole } = this.eye;
    const faces = cube && facesOf(upright(cube));
    return Object.fromEntries(
      LETTERS.map((f) => [
        f,
        Array.from({ length: 9 }, (_, i) => {
          const sure = faces?.[f][i];
          // Of a last layer known only by its case, the yellows and the rows below.
          if (sure && (whole || sure === "U" || (f !== "U" && i > 2)))
            return sure;
          return i === 4 ? f : cube ? null : (sides.get(f)?.[i] ?? null);
        }),
      ]),
    ) as unknown as Net;
  }

  private tell(anew = false, fresh: Fresh | null = null) {
    const { eye } = this;
    const cube = eye.now;
    const options = cube ? [] : this.calm(eye.belief?.options ?? []);
    const [first] = options;
    const solved = cube !== null && isSolved(cube) && eye.proven;
    const reached = cube
      ? this.phaseOf(cube, anew)
      : first
        ? isOriented(first)
          ? "pll"
          : "oll"
        : eye.crossed
          ? "f2l"
          : null;
    const phase = reached === "done" && !solved ? "pll" : reached;
    const { whole } = eye;
    this.tick(cube);
    const { time } = this;
    const part = cube ? 0 : Math.round(eye.part * 10);
    const net = this.net(cube);
    const key = `${whole}|${Object.values(net).join("/")}|${phase}|${cube?.join() ?? ""}|${options.map((c) => c.join()).join("/")}|${time}|${part}|${solved}|${this.reflected}`;
    if (key === this.key && !fresh) return;
    this.key = key;
    this.live = {
      before: !cube ? this.live.before : isSolved(cube) ? null : cube,
      cube: same(cube, this.live.cube) ? this.live.cube : cube,
      whole,
      net,
      fresh: fresh ? { ...fresh, id: ++this.flights } : this.live.fresh,
      phase,
      options,
      part,
      time,
      solved,
      reflected: this.reflected,
    };
    this.heard.forEach((f) => f());
  }
}

const same = (a: Cube | null, b: Cube | null) =>
  a === b || (a !== null && b !== null && a.every((s, i) => s === b[i]));
