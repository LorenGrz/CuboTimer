import { LETTERS, letterAt, turn, type Cube } from "../cube";
import type { Fit } from "./fit";
import { clearOf, FROM, off, type Clear } from "./plan";

const TURNS = ["U", "R", "F", "L", "B", "D"].flatMap((f) =>
  ["", "'", "2"].map((s) => f + s),
);

type Next = { cube: Cube; moves: string[]; looks: Uint8Array[] };

const looksOf = (cube: Cube): Uint8Array[] => {
  const colors = cube.map((_, i) => LETTERS.indexOf(letterAt(cube, i)));
  return FROM.map((from) => Uint8Array.from(from, (spot) => colors[spot]!));
};
const least = (clear: readonly Clear[], looks: readonly Uint8Array[]) =>
  Math.min(...looks.map((l) => off(clear, l)));

/** Pictures in a row that have to say the same. */
const FRAMES = 3;

/**
 * Follows a cube turned as one likes: when what is seen is no longer the cube it was, it is the one a turn or two
 * away that explains it, if there is only one.
 */
export class Loose {
  private looks: Uint8Array[];
  private near: Next[] | null = null;
  private lead = "";
  private led = 0;
  /** Pictures that did not fit the cube, less the ones that did. */
  doubt = 0;

  constructor(public cube: Cube) {
    this.looks = looksOf(cube);
  }

  private around(): Next[] {
    if (this.near) return this.near;
    const one = TURNS.map((m) => ({ cube: turn(this.cube, m), moves: [m] }));
    const seen = new Set([this.cube.join(), ...one.map((n) => n.cube.join())]);
    const two = one.flatMap((n) =>
      TURNS.flatMap((m) => {
        if (m[0] === n.moves[0]![0]) return [];
        const cube = turn(n.cube, m);
        const key = cube.join();
        if (seen.has(key)) return [];
        seen.add(key);
        return [{ cube, moves: [...n.moves, m] }];
      }),
    );
    this.near = [...one, ...two].map((n) => ({ ...n, looks: looksOf(n.cube) }));
    return this.near;
  }

  /** Whether a picture may well be of this cube. */
  like(fit: Fit): boolean {
    const clear = clearOf(fit);
    return clear.length < 9 || least(clear, this.looks) < 3;
  }

  /** Looks at a picture; the cube if it changed. */
  read(fit: Fit): Cube | null {
    const clear = clearOf(fit);
    if (clear.length < 9 || fit.score < 0.66) return null;
    const now = least(clear, this.looks);
    if (now < 1.5) {
      this.doubt = Math.max(0, this.doubt - 2);
      this.led = 0;
      return null;
    }
    this.doubt++;
    // A second turn has to earn it.
    const list = this.around().map((n) => ({
      n,
      cost: least(clear, n.looks) + 0.9 * (n.moves.length - 1),
    }));
    let best = list[0]!;
    for (const l of list) if (l.cost < best.cost) best = l;
    const others = list.filter((l) => l !== best && l.cost < best.cost + 1);
    if (
      best.cost > 1 + clear.length / 14 ||
      now < best.cost + 1.5 ||
      others.length
    ) {
      this.led = 0;
      return null;
    }
    const key = best.n.moves.join();
    this.led = key === this.lead ? this.led + 1 : 1;
    this.lead = key;
    if (this.led < FRAMES) return null;
    this.cube = best.n.cube;
    this.looks = best.n.looks;
    this.near = null;
    this.led = 0;
    this.doubt = 0;
    return this.cube;
  }
}
