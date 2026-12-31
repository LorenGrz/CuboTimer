# AGENTS.md

Single source of truth for humans and AI agents (Codex, Cursor, Claude, others) working on **CuboTimer**. If this file and the code disagree, the code wins - fix this file.

## Documentation map (read this instead of the code)

A new session should understand this project from these files alone, in this order:

1. `AGENTS.md` (this file) - map, how we work, engineering standards.
2. `.agents/CONTEXT.md` - current stack/architecture snapshot and repo facts.
3. `docs/plans/HANDOFF.md` - current state and how to resume, read first if work is mid-flight.
4. `docs/architecture.md` - overview, modules, data model, key flows, external services, env, deploy.
5. `docs/decisions/` - ADRs: why a non-trivial trade-off was decided the way it was.
6. `.scratch/<slug>/` - spec (`spec.md`) and tickets (`issues/NN-<slug>.md`) of the work in progress; local and gitignored, never committed.
7. `docs/prompts.md` - every AI prompt the app sends (verbatim, where it lives, history and lessons). Only if the app calls an AI model.

Read `.agents/CONTEXT.md` before exploring the code: it holds the current state.

## Critical rules

<!-- baseline:start -->

Non-negotiable for every agent and model working in this repo (source: agents-config `baseline.md`):

1. **Secrets**: never in the repo, logs or prompts. Keep `.env` ignored; assume the repo may be public.
2. **Verify before "done"**: run the smallest check that covers the change (test, lint, typecheck, build) and report what ran and what did not.
3. **Least privilege**: IAM, DB and tokens with minimum scope; production data read-only by default.
4. **Safe git**: no force-push to shared branches, no destructive commands unless explicitly asked, never overwrite someone else's changes.
5. **Critical decisions** (architecture, data, auth, deploy): ask, don't assume, and record them in an ADR.
6. **Outbound actions** (push, publish, deploy, create remote repos): confirm first.
7. **Org policy that replaces a base practice**: record it in a project ADR.

<!-- baseline:end -->

## Purpose

Minimal speedcubing timer (Spanish UI, almost no text): hold half a second to arm, release to start, any key or tap to stop. WCA scrambles for 2x2 to 7x7 (cubing.js: random-state 2x2 to 4x4), the scrambled cube drawn as an unfolded cross, WCA averages (ao5, ao12, ao100), optional 15 s inspection, installable and offline. Static site on GitHub Pages: https://lorengrz.github.io/CuboTimer/

It also teaches Fridrich at `/aprender`: "Practicar", solves guided by the camera, and "Estudiar", every case of the four phases (the same ones a solve is guided with), lessons and spaced practice (ADR 0013).

## Stack

- Next.js 16 (App Router, `output: "export"`, `basePath: "/CuboTimer"`), React 19, TypeScript, Tailwind v4
- cubing.js for scrambles, bundled by esbuild into `public/cubing/` (`scripts/bundle-cubing.mjs`, run by `dev` and `build`; ADR 0012)
- Vitest 5 + Testing Library (jsdom) - needs Node 22 (CI); on Node 20 run `npx -p node@22 node node_modules/vitest/vitest.mjs run`
- Package manager: pnpm

## Commands

| Command             | Purpose                                   |
| ------------------- | ----------------------------------------- |
| `pnpm dev`          | Run the app at `localhost:3000/CuboTimer` |
| `pnpm test`         | Run the test suite                        |
| `pnpm lint`         | Lint (`--max-warnings 0` in CI)           |
| `pnpm typecheck`    | Type-check without emitting               |
| `pnpm format`       | Auto-format                               |
| `pnpm format:check` | Check formatting without writing          |
| `pnpm build`        | Static export to `out/`                   |

<!-- agents-index:start -->

## Skills and commands by keyword

Before implementing, read the skill for what you are touching.

| When                                                   | Use              |
| ------------------------------------------------------ | ---------------- |
| Build a page, screen or component from a design        | `ui-builder`     |
| Review UI that was built (a11y, responsive, dark mode) | `ui-review`      |
| Write or complete unit tests for components and hooks  | `vitest-rtl`     |
| Run or screenshot the app, smoke-test a change         | `run-app`        |
| Group my changes into commits                          | `/smart-commit`  |
| Write the PR description                               | `/pr-message`    |
| Commit, push and open the PR                           | `/ship-pr`       |
| Summarize the session to resume later                  | `/smart-compact` |

<!-- agents-index:end -->

## How we work

1. Big `feat`/`refactor` work (several modules or a design decision): `grilling` interview -> spec or plan in `.scratch/<slug>/`. Small changes go straight to step 2 (they still ship with tests).
2. `fix` work: `diagnosing-bugs` first.
3. Branch from `main`: `git checkout -b feat|fix|refactor/<slug> origin/main`, test first, atomic Conventional Commits.
4. Review (Standards and Spec), push the branch, `gh pr create --base main`, wait for CI, merge with a merge commit, delete the branch.
5. Every merge to `main` deploys to GitHub Pages (`.github/workflows/deploy.yml`).

### Workflow contract (where each rule is enforced)

Light flow (ADR 0008): no `dev` branch, no Project board. Changing a rule below means updating every row in the same PR, plus an ADR.

| Rule                                      | Documented         | Enforced by                                                   |
| ----------------------------------------- | ------------------ | ------------------------------------------------------------- |
| No direct commits/pushes to `main`        | this section       | `.claude/hooks/guard-branch.sh`, `.githooks/pre-push`         |
| PR to `main`, merge commit, delete branch | this section       | manual (`gh pr merge --merge --delete-branch`)                |
| Conventional Commit PR titles             | this section       | `.github/workflows/pr-title.yml`                              |
| Lint/typecheck/test/build must pass       | Definition of done | `.github/workflows/ci.yml`                                    |
| Deploy on merge to `main`                 | this section       | `.github/workflows/deploy.yml` (Pages source: GitHub Actions) |

GitHub-side settings (Pages source, merge strategy) are not in the repo: change them with `gh` and record the change in an ADR. CI warns (`scripts/docs-check.sh`) when a PR touches an enforcement file without touching `AGENTS.md`.

## Engineering standards

Mechanical rules live in `eslint.config.*`, `tsconfig*.json`, and `.github/workflows/ci.yml` - this section is what no linter catches.

- **TypeScript**: strict mode, no `any` (`unknown` + narrow at untrusted boundaries); discriminated unions for state/result variants; keep DTOs separate from domain types. Deeper: `typescript-code-quality`.
- **Validation**: validate every external input (HTTP, env, storage, third-party) at the boundary before it reaches business logic; never trust a shared type as runtime validation.
- **Errors**: typed result objects or domain-specific error classes; preserve cause when wrapping; never leak stack traces or internals through a public API.
- **API contracts**: request/response DTOs at the boundary, consistent machine-readable error shapes, backward-compatible changes. Deeper: `api-contract-design`.
- **Persistence**: repositories persist/retrieve only, no business decisions; migrations for schema changes; transaction boundaries in the application layer, never spanning an external call. Deeper: `database-persistence-patterns`.
- **Security & secrets**: every repo here is public - never commit `.env`, keys, or credentials; read secrets from env vars; authorize from the authenticated principal server-side, never a client-supplied id. Deeper: `auth-security-basics`.
- **LLM-facing code** (only if this app sends untrusted text to an LLM): separate instructions from data, validate model output against a schema, least-privilege tools, human approval for high-risk actions. Deeper: `prompt-injection-defense`.
- **Testing**: behavior over implementation, name by `should <expected> when <condition>`, mock at the boundary, cover happy path + edge cases + errors. Deeper: `unit-test-generator` to write, `execute-test-suite` to run and fix.
- **Commits**: Conventional Commits (`type(scope): subject`), one logical change per commit. Deeper: `conventional-commit-generator`.

## Stack conventions

- Pure logic lives in `lib/` (no React, fully unit-tested); UI in `components/`; `app/` only wires the page.
- The app is client-only (`components/AppLoader.tsx` uses `dynamic(..., { ssr: false })`): it reads `localStorage` on first render.
- The timer is a pure state machine (`lib/timer.ts` `step`). `App` keeps the current phase in a ref too, because a key and a pointer event can arrive before React re-renders; timers (hold, inspection warnings) start in the event handler that enters the phase.
- The focus mode is CSS plus one measurement: `App` sets `data-phase` on its root and `app/globals.css` fades `.chrome`, and the hands when the inspection is armed and while timing; `Clock` wraps the number and the hands in one `.stage`, measures it at rest and sets `--stage-x/o`, `--hold-y/k` and `--time-y/k` on it: held (hold, ready) the stage goes to the middle of the screen with the number at 65% of its width and red or green hands; timing (inspection, run) the number alone at 75%; arming the inspection and stopping leave it in place. No animation library.
- `useEffect` only for outside systems (window keys, the service worker, `<html data-theme>`, the wake lock, animation frames and the layout measurement in `Clock`).
- Little text by design (ADR 0010): no hints or explanations; state reads through colour, size and motion.
- localStorage is an untrusted boundary: `lib/storage.ts` `parseSaved` narrows it.
- Scrambles are async (cubing.js in a worker): `lib/scramble.ts` `scrambleQueue` shows one and computes the next; `useScrambles` reads it with `useSyncExternalStore`. The timer does not start while it is null. Tests mock `scramble` in `@/lib/scramble`.

- Learning (`lib/learn`, `components/learn`, route `/aprender`) has its own cube model: stickers with an identity, held yellow up and blue in front. `lib/cube.ts` stays for the timer's NxN cross.
- The OLL and PLL algorithms are the ones of the reference video; without the `U` some start or end with (`core` in `cases.ts`), as it cancelled with the turn that lines the top up; `lib/learn/solve.test.ts` runs each one. Do not "improve" them.
- The camera code is pure (`lib/learn/vision`): `Tracker` fits the pose, `Follower` decides the move. `scene.ts` is a fake camera for tests only; tune against it and then with a real cube (ADR 0013).

## Documentation rules

- Spec and tickets live in `.scratch/<slug>/` (gitignored, never committed) only while the work runs: it is the issue tracker of mattpocock-skills (`spec.md`, `issues/NN-<slug>.md` with `Status:` and `Blocked by:` lines; there is no Project board, ADR 0008). Copy an approved plan (a Claude plan-mode plan lives in `~/.claude/plans`) into `.scratch/<slug>/plan.md` before implementing (`spec.md` is only `to-spec`'s). What must outlive them goes to an ADR before the PR that finishes the work.
- If the app sends prompts to an AI model, every prompt lives in `docs/prompts.md`: a verbatim copy, the file/function that owns it (the code stays the source of truth), and a short history of what was tried and why it changed. Update it in the same PR as any prompt change.
- Any decision with a real trade-off (architecture, a hard-to-reverse library/service choice, data model, security trade-off) gets a new ADR in `docs/decisions/` - copy `docs/decisions/0000-template.md`.
- When work pauses mid-flight, update `docs/plans/HANDOFF.md` before stopping, not after.
- A PR that changes architecture, env vars, commands, or deploy updates `AGENTS.md`, `.agents/CONTEXT.md`, and `docs/architecture.md` in the same PR.
- Keep this file short (~150 lines max) - details belong in `docs/`.

## Definition of done

- [ ] `pnpm lint` passes with `--max-warnings 0`
- [ ] `pnpm typecheck` passes
- [ ] `pnpm test` passes, and new behavior shipped with a test
- [ ] `pnpm build` passes
- [ ] `AGENTS.md` / `.agents/CONTEXT.md` / `docs/architecture.md` updated if stack, scripts, or architecture changed
- [ ] No secrets, keys, or credentials in the diff

## Known issues

- A cubing.js upgrade must be checked in the browser (`pnpm build`, then a scramble per size): its worker and chunk names can change (ADR 0012).

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
