# CuboTimer - Repository Context

<!-- Keep this file <= 60 lines: AGENTS.md tells every session to read it first, so keep it short. -->

## Purpose

Minimal speedcubing timer for 2x2 to 7x7: hold to arm, scrambles, the scrambled cube as a cross, WCA averages. Live: https://lorengrz.github.io/CuboTimer/

## Stack

Next.js 16 static export (basePath `/CuboTimer`), React 19, Tailwind v4, Vitest 5 (Node 22), pnpm. cubing.js scrambles, bundled by esbuild into `public/cubing/` before dev/build (ADR 0012).

## Commands

See AGENTS.md for the full table (dev/test/lint/typecheck/format/format:check).

## Architecture

- `lib/cube.ts` (NxN sticker model: `solved`, `apply`, `parseMove`), `lib/scramble.ts` (`scramble`: WCA scrambles from cubing.js loaded from `public/cubing/`; `scrambleQueue`: current + next in the background), `lib/stats.ts` (`effective`, `average`/`bestAverage` with the WCA trim, `mean`, `summary`, `format`), `lib/timer.ts` (`step`: idle → armed → inspect → hold → ready → run → done), `lib/storage.ts` (`parseSaved`, key `cubotimer:v1`: settings + one solve list per size), `lib/wake.ts`, `lib/sound.ts`, `lib/install.ts`.
- `components/useScrambles.ts` (the queue through `useSyncExternalStore`); `components/App.tsx`: state, keys and pointer, `data-phase` for the focus mode; `Clock` (rAF, inspection colours), `Hands`, `Net`, `Times` (`StatsSummary`, `StatsTable`, `TimesList`, `SolveActions`), `Settings`, `ui.tsx` (`Sheet`, `Segmented`, `Switch`, `IconButton`).
- `/aprender` (`app/aprender`, `components/learn/`): `LearnApp` (the shell: tabs Practicar and Estudiar, in the address as `#estudiar/<set>/<case>/<side>`), `Cases` (`Study`, the list), `Notation` (how to read the moves, `#estudiar/notacion`), `Solver` (guided solve, always the same screen), `Camera`, `Fly` (stickers from the picture to the drawing), `Cube3D`, `Flat`, `Diagram`, `Run` (exercises). `lib/learn/`: `cube`, `cases`, `cross` (23 cases and the best cross, by table), `f2l` (41 cases by search), `solve` (CFOP), `facelets` (colours to cube), `coach` (progress through steps), `progress` (spaced repetition, key `cubotimer:learn:v1`), `watcher` (live state), `vision/` (`fit`, `eye`, `whole`, `top`, `plan`; ADR 0013).
- `public/sw.js` + `manifest.webmanifest`: installable and offline (ADR 0009); the worker also keeps `public/cubing/*` (from `files.json`) at install.

## Conventions

See the stack conventions section in AGENTS.md for stack-specific rules.

## Known issues

- The first 4x4 scramble of a session takes ~2 s on a desktop (more on a phone), and cubing.js answers one at a time: a cube switch right after it waits too.
- Offline needs one online visit first.

## Repo facts

- Owner: LorenGrz
- Base branch: main (light flow, ADR 0008) — rules: "Workflow contract" in AGENTS.md
- Deploy: GitHub Pages via `.github/workflows/deploy.yml` on push to main

Last validated: 2026-12-31
