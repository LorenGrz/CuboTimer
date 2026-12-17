# 0002. Frontend architecture

## Status

Accepted

## Date

2026-12-17

## Context

Decided in the project-init interview for CuboTimer.

## Decision

simple. A one-screen timer with two sheets: pure logic (scramble, cube model, stats, timer state machine) in lib, UI in components.

## Alternatives considered

- feature-sliced: more structure than one screen needs

## Consequences

<!-- Fill in: what gets easier or harder, and what to revisit. -->
