# CuboTimer - Repository Context

<!-- Keep this file <= 60 lines: AGENTS.md tells every session to read it first, so keep it short. -->

## Purpose

Minimal speedcubing timer for 2x2 to 7x7: hold to arm, scrambles, the scrambled cube as a cross, WCA averages. Live: https://lorengrz.github.io/CuboTimer/

## Stack

Next.js 16 static export (basePath `/CuboTimer`), React 19, Tailwind v4, Vitest 5 (Node 22), pnpm.

## Commands

See AGENTS.md for the full table (dev/test/lint/typecheck/format/format:check).

## Architecture

- `lib/cube.ts` (NxN sticker model: `solved`, `apply`, `parseMove`), `lib/scramble.ts` (random-move, never the same axis twice), `lib/stats.ts` (`effective`, `average`/`bestAverage` with the WCA trim, `mean`, `summary`, `format`), `lib/timer.ts` (`step`: idle → armed → inspect → hold → ready → run → done), `lib/storage.ts` (`parseSaved`, key `cubotimer:v1`: settings + one solve list per size), `lib/wake.ts`, `lib/sound.ts`, `lib/install.ts`.
- `components/App.tsx`: state, keys and pointer, `data-phase` for the focus mode; `Clock` (rAF, inspection colours), `Hands`, `Net`, `Notation` (notation guide), `Times` (`StatsSummary`, `StatsTable`, `TimesList`, `SolveActions`), `Settings`, `ui.tsx` (`Sheet`, `Segmented`, `Switch`, `IconButton`).
- `public/sw.js` + `manifest.webmanifest`: installable and offline (ADR 0009).

## Conventions

See the stack conventions section in AGENTS.md for stack-specific rules.

## Known issues

- Random-move scrambles, not random-state (ADR 0011).
- Offline needs one online visit first.

## Repo facts

- Owner: LorenGrz
- Base branch: main (light flow, ADR 0008) — rules: "Workflow contract" in AGENTS.md
- Deploy: GitHub Pages via `.github/workflows/deploy.yml` on push to main

Last validated: 2026-12-17
