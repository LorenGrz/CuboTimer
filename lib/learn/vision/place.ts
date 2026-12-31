import type { Pose } from "./pose";

/** Pictures in a row it takes to trust where the cube is, and without it to forget that. */
const TRUST = 5;
const FORGET = 45;
/** How much smaller or larger it may look from one moment to the next. */
const SMALLER = 0.7;
const LARGER = 1.45;
/** How far it may go in one picture, and how much more for each one it was not seen in, in stickers. */
const REACH = 1.8;
const DRIFT = 0.4;
/** Times something has to be seen in another place for the cube to be there after all. */
const INSIST = 4;

type Spot = Pick<Pose, "x" | "y" | "size">;
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Where the cube is, from one picture to the next. Hands hide it and it moves fast, and then a sticker, a shirt or
 * what is behind may look like a cube for a moment: but the real one does not change its size or jump.
 */
export class Place {
  private kept: Spot | null = null;
  private times = 0;
  private away = 0;
  private rival: { at: Spot; times: number } | null = null;

  /** Whether the cube may be there now. */
  allows(p: Spot): boolean {
    const { kept } = this;
    if (!kept || this.times < TRUST) return true;
    const grown = p.size / kept.size;
    const far = (REACH + DRIFT * this.away) * kept.size;
    return grown > SMALLER && grown < LARGER && apart(p, kept) < far;
  }

  /** The same for something found looking all over: a whole cube seen well or time after time is it too. */
  admits(p: Spot, sure: boolean): boolean {
    if (this.allows(p)) return true;
    const grown = p.size / this.kept!.size;
    // A piece of the cube looks like a smaller one for as long as the rest is hidden.
    if (grown < SMALLER) return false;
    const { rival } = this;
    const again = rival && apart(rival.at, p) < p.size;
    this.rival = { at: p, times: again ? rival.times + 1 : 1 };
    if (!(sure && grown > LARGER) && this.rival.times < INSIST) return false;
    this.kept = this.rival = null;
    return true;
  }

  /** Where it was seen in this picture, if it was. */
  see(p: Spot | null) {
    if (!p) {
      if (++this.away > FORGET) this.kept = null;
      return;
    }
    const { kept } = this;
    this.times = kept ? this.times + 1 : 1;
    this.away = 0;
    const size = kept ? kept.size + 0.2 * (p.size - kept.size) : p.size;
    this.kept = { x: p.x, y: p.y, size };
  }
}
