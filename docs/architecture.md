# Architecture - CuboTimer

## Overview

A static, client-only Next.js page: one timer screen with two sheets (times and settings), and the learning section behind the book icon. State
is the settings and one list of solves per cube size, kept in localStorage. A hand-written service
worker makes it work offline after the first visit (ADR 0009).

## Modules / boundaries

- `lib/` is pure logic with no React: `cube.ts` (NxN sticker model), `scramble.ts` (WCA scrambles
  from cubing.js, and `scrambleQueue`), `stats.ts`
  (WCA averages and formatting), `timer.ts` (state machine), `storage.ts` (the localStorage
  boundary, validated by `parseSaved`), `wake.ts`, `sound.ts`, `install.ts`.
- `components/` is the UI: `App` owns state and handlers; `useScrambles` reads the scramble queue;
  the others take props.
- `lib/learn/` + `components/learn/` are the learning section (`/aprender`), apart from the timer: they
  share only `ui.tsx`, `Net`, the theme setting and the scrambler.
- `app/` only wires the page and fonts.

## Data model

`Saved = { settings: Settings; solves: Record<2..7, Solve[]> }` in `lib/storage.ts`, key
`cubotimer:v1`. `Solve = { ms, penalty: "none" | "+2" | "dnf", at, scramble }`, oldest first.

`Learn = { view, perDay, cards }` in `lib/learn/progress.ts`, key `cubotimer:learn:v1`; a card is
`{ box, due, first, best }` per case.

## Key flows

- Guided solve (`/aprender`): `Camera` feeds frames to `Watcher`, which holds the live state (cube, phase,
  what was seen of each side, how much is read, the time since the first turn); `nextCoach` picks the next edge
  of the cross, pair or last layer case, always with green in front; `hearNext` moves it with the camera's
  events. `Solver` always draws the same screen: 3D cube, flat drawing, moves, and what is being done and why.
- Studying (`/aprender#estudiar`): `Study` lists `allCases()`; `nextCoach` only asks for cases of that list, with the
  moves of `Case.places` for the side they are done on, and `Solver` links to each.
- Seeing the cube: `Fitter` fits a 3D cube of unknown colours to the picture and gives the odds of every
  sticker in view, and `Place` keeps it from jumping to a sticker or a shirt while hands hide the cube. `Eye` notes down each side seen whole (six of them are a cube) and hands
  the rest to the reader for the stage: `WholeReader` (whole cube, cross done),
  `TopReader` (last layer, only arrangements that exist), `Plan` (which step of a known algorithm explains
  the picture) and `Loose` (a turn or two nobody asked for). A case changes only when the picture no longer
  fits the current one for a while; much longer half way in an algorithm.

- Timing: space or a tap on the screen → `step(phase, press)` → `hold`; a timeout sends `tick`
  after the hold time → `ready`; release → `run`; any key or tap → `done` with the solve, which
  `App` stores with its scramble before drawing a new one; the release → `idle`. Losing window
  focus (alt-tab with the key down, so its keyup never arrives) sends `cancel` in `armed`, `hold`,
  `ready` and `done` (`pressed` in `lib/timer.ts`; a hold during an inspection goes back to it),
  never in `inspect` or `run`.
- Inspection (off by default): the first press and release start a 15 s count; the hold works as
  above; the penalty comes from the time between the start of inspection and the release.
- Focus mode: `data-phase` on `App`'s root; `app/globals.css` fades `.chrome`, paints the hands red
  and green while held and fades them when the inspection is armed and while timing. `Clock` wraps
  the number and the hands in one `.stage`, scaled round the number's centre (`--stage-o`), and
  measures it: held, the stage goes to the middle of the screen with the number at 65% of its width
  (`--stage-x`, `--hold-y/k`); timing, at 75% (`--stage-x`, `--time-y/k`).
- Scrambles: `scrambleQueue` asks cubing.js (in a worker, loaded from `public/cubing/cubing.js`)
  for one and, once it is shown, for the next; a solve, a tap on the scramble or another cube
  moves on, at once when the next is ready. While none is shown the timer does not start (ADR 0012).
- Cube picture: `apply(solved(n), scramble)` rotates the stickers of each move's layers; `Net`
  draws the six faces as a cross.

## External services

None. Fonts are self-hosted by `next/font` at build time; cubing.js is bundled by
`scripts/bundle-cubing.mjs` into `public/cubing/` before `dev` and `build`.

## Env vars

None.

## Deploy

GitHub Pages via `.github/workflows/deploy.yml` on every push to `main` (static export to
`out/`, basePath `/CuboTimer`).
