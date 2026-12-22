# 0012. WCA scrambles with cubing.js, bundled by esbuild

## Status

Accepted

## Date

2026-12-21

## Context

Practice is worth more with the scrambles of a competition: the WCA (TNoodle) uses random-state
scrambles for 2x2, 3x3 and 4x4 (a uniformly random position, solved by a search) and random-move for
5x5 to 7x7 (60, 80 and 100 moves). ADR 0011 left the app on its own random-move scrambles, which
favour some positions. A random-state 4x4 solver is far beyond what this app should write.

cubing.js (`cubing/scramble`, MPL-2.0) generates every WCA event in a web worker. Turbopack does
not bundle that worker: it copies the worker entry as a bare file without the chunks it imports,
so no scramble ever arrives in the static export.

## Decision

- `cubing` gives every scramble, 2x2 to 7x7 (`randomScrambleForEvent("222".."777")`).
- `scripts/bundle-cubing.mjs` bundles it with esbuild (the bundler cubing.js is built with) into
  `public/cubing/` (git-ignored) before `dev` and `build`, with `files.json` listing its files.
  `lib/scramble.ts` loads `cubing.js` from there with a dynamic import the app's bundler ignores;
  only `import type` reaches the app bundle.
- The service worker keeps `public/cubing/*` at install, since the worker loads its files itself
  and the 4x4 solver only when a 4x4 is first chosen.
- `scrambleQueue` (a store for `useSyncExternalStore`) shows one scramble and computes the next in
  the background; nothing is shown and the timer does not start until it is there. A scramble that
  fails (cubing.js not loaded) is asked for again every 3 s. Measured on a
  desktop: the first 2x2/3x3 of a session about 0.1-0.25 s, the first 4x4 about 2-2.5 s, later
  ones mostly ready at once.

## Alternatives considered

- **cubing.js through Turbopack**: the worker ships without its chunks (tried).
- **Copying cubing's `dist/` into `public/`**: its files import bare specifiers (`cubing/alg`,
  `random-uint-below`) a browser cannot resolve.
- **A solver written in `lib/`** (a 2x2 table, Kociemba two-phase for 3x3): no dependency, but much
  more code to trust and the 4x4 would stay random-move.
- **Keep random-move** (ADR 0011): fine for practice, not competition-like.

## Consequences

- Scrambles follow the WCA for every size; times at home still never count officially.
- One more step before `dev` and `build`, two more dependencies (`cubing`, `esbuild`), about 1.3 MB
  more in `out/`, all of it downloaded once by the service worker at install for offline.
- cubing.js answers one scramble at a time: switching cube right after asking for a 4x4 waits for
  that 4x4 (about 2 s on a desktop).
- A cubing.js upgrade must be checked in the browser: its worker and chunk names can change.
- Supersedes the scramble half of ADR 0011; the sticker model there stands.
