# 0008. Light git flow: PRs to main, no dev branch

## Status

Accepted

## Date

2026-12-15

## Context

project-init scaffolds a `dev` base branch, a GitHub Project board, labels, branch protection and `scripts/gh-flow.sh`. AnotadorTruco is a small personal app; Loren asked for it to be set up like ImpostorGame, which uses this lighter flow.

## Decision

`main` is the only long-lived branch. Work happens on `feat|fix|refactor/<slug>` branches, goes to `main` through a PR (merge commit) after CI, and every push to `main` deploys to GitHub Pages. No `dev`, no Project, no labels, no `gh-flow.sh`. The local guards (`.githooks/pre-push`, `.claude/hooks/guard-branch.sh`) still block direct pushes and commits to `main`.

## Alternatives considered

- Full project-init flow (dev + release PRs + Project): more ceremony than a one-screen score keeper needs.
- Committing straight to main: no CI gate before the deploy.

## Consequences

- A merge to `main` is a release; CI on the PR is the only gate.
- Branch protection is not set on GitHub; the local hooks are the guard. Revisit if someone else starts contributing.
