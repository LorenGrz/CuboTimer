import type { Face } from "./cube";

/** Moves per scramble, cstimer's random-move defaults. */
export const LENGTH: Record<number, number> = {
  2: 11,
  3: 25,
  4: 40,
  5: 60,
  6: 80,
  7: 100,
};

const AXES: Face[][] = [
  ["U", "D"],
  ["R", "L"],
  ["F", "B"],
];
const SUFFIX = ["", "'", "2"];

const pick = <T>(list: readonly T[], rng: () => number): T =>
  list[Math.floor(rng() * list.length)]!;

/**
 * A random-move scramble for an n×n cube in WCA notation. Never the same axis twice in a row,
 * so no move cancels or merges with the one before it. The 2x2 only needs U, R and F.
 */
// shortcut: random moves, not random state; upgrade to a solver if WCA-grade scrambles matter.
export function scramble(n: number, rng: () => number = Math.random): string {
  const length = LENGTH[n] ?? 25;
  const maxWidth = Math.floor(n / 2);
  const moves: string[] = [];
  let last = -1;
  while (moves.length < length) {
    const axis = Math.floor(rng() * 3);
    if (axis === last) continue;
    last = axis;
    const face = n === 2 ? AXES[axis]![0]! : pick(AXES[axis]!, rng);
    const width = 1 + Math.floor(rng() * maxWidth);
    const prefix = width > 2 ? String(width) : "";
    const wide = width > 1 ? "w" : "";
    moves.push(`${prefix}${face}${wide}${pick(SUFFIX, rng)}`);
  }
  return moves.join(" ");
}
