# Handoff - CuboTimer

<!--
First file a new session reads after AGENTS.md when work is mid-flight. Update it before stopping,
not after (see AGENTS.md "Documentation rules"). Replace sections instead of only appending: stale
beats missing, but wrong is worse than either.
-->

Last updated: 2026-12-17

## Current state

<!-- One or two sentences: what's built/working right now, and what isn't yet. -->

First version merged (PR #1) and live at https://lorengrz.github.io/CuboTimer/: timer, scrambles 2x2–7x7, cube cross, stats, settings, notation guide, offline. Landing in `LorenGrz/landing-cubotimer`.

## Active plan

<!-- Name the spec this work is following, e.g. `.scratch/auth-flow/spec.md` (local, never committed). Clear it when the work merges. -->

None yet - no plan in progress.

## Pending work

<!-- Concrete next steps, in order. Delete items when done instead of checking them off. -->

- Minor, open from the review: the desktop stats aside also renders (hidden) on phones, and the stats summary is recomputed on every render; measure before changing.

## How to resume

1. Read `AGENTS.md`, then `.agents/CONTEXT.md`.
2. Read the active plan above (if any): its spec and tickets in `.scratch/<slug>/`, on the machine that has them.
3. Check `docs/decisions/` for any ADR relevant to the area you're about to touch.
4. Pick up "Pending work" from the top.
