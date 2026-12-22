# 0011. Random-move scrambles and an NxN sticker model

## Status

Scrambles superseded by [0012](./0012-wca-scrambles.md); the sticker model stands.

## Date

2026-12-17

## Context

The timer needs scrambles for 2x2 to 7x7 and a picture of the scrambled cube. WCA scrambles are
random-state for 2x2 and 3x3 (a random position solved by a search), which needs a solver such as
cubing.js, a large dependency with workers.

## Decision

- Random moves written in the app (`lib/scramble.ts`): cstimer's lengths (11, 25, 40, 60, 80, 100),
  never the same axis twice in a row so no move cancels the one before; the 2x2 uses U, R and F;
  wide moves up to half the cube (`Rw`, `3Rw`).
- One sticker model for every size (`lib/cube.ts`): each sticker has a position and a normal; a
  move rotates the stickers of its layers a quarter turn at a time. The cross is a projection.

## Alternatives considered

- cubing.js random-state: WCA-grade for 2x2/3x3, but a heavy dependency for practice scrambles.
- A facelet permutation table per move: faster, but one table per size and harder to check.

## Consequences

- Scrambles are fine for practice, not for official-like 2x2/3x3 states. Upgrade path: a
  random-state generator behind the same `scramble(n)` signature.
- A 7x7 scramble (294 stickers × 100 moves) costs well under a millisecond.
