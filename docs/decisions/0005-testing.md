# 0005. Testing

## Status

Accepted

## Date

2026-12-17

## Context

Decided in the project-init interview for CuboTimer.

## Decision

Vitest unit tests for scrambles, the NxN cube model, WCA averages and the timer state machine; component tests for the timer flow; manual desktop and mobile browser check. The rules that can break silently are pure and cheap to test.

## Alternatives considered

- Playwright e2e: more setup than this app needs now

## Consequences

<!-- Fill in: what gets easier or harder, and what to revisit. -->
