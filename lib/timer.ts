import type { Penalty } from "./stats";

export type Config = {
  /** How long the press must last before the timer may start (ms). */
  hold: number;
  inspection: boolean;
};

/** `inspect` holds when the inspection began, or null without one. */
export type Phase =
  | { k: "idle" }
  | { k: "armed" } // pressed to start the inspection; it begins on release
  | { k: "inspect"; start: number }
  | { k: "hold"; since: number; inspect: number | null }
  | { k: "ready"; inspect: number | null }
  | { k: "run"; start: number; penalty: Penalty }
  | { k: "done" }; // stopped; the stopping key is still down

export type Event = {
  type: "press" | "release" | "tick" | "cancel";
  t: number;
};

export const IDLE: Phase = { k: "idle" };

/** A key or a finger is down on the pad (not counting a running solve): what losing focus lets go. */
export function pressed(phase: Phase): boolean {
  return (
    phase.k === "armed" ||
    phase.k === "hold" ||
    phase.k === "ready" ||
    phase.k === "done"
  );
}

/** WCA inspection: 15 s free, +2 until 17 s, DNF after. */
export function inspectionPenalty(elapsed: number): Penalty {
  if (elapsed <= 15_000) return "none";
  return elapsed <= 17_000 ? "+2" : "dnf";
}

/** One step of the timer. `done` carries the solve the moment the timer stops. */
export function step(
  phase: Phase,
  e: Event,
  cfg: Config,
): { phase: Phase; done?: { ms: number; penalty: Penalty } } {
  if (e.type === "cancel") {
    // Cancelling a hold during inspection keeps the inspection running; a second cancel ends it.
    if ((phase.k === "hold" || phase.k === "ready") && phase.inspect !== null)
      return { phase: { k: "inspect", start: phase.inspect } };
    return { phase: IDLE };
  }
  const holdFrom = (inspect: number | null): Phase =>
    cfg.hold === 0
      ? { k: "ready", inspect }
      : { k: "hold", since: e.t, inspect };

  switch (phase.k) {
    case "idle":
      if (e.type !== "press") return { phase };
      return { phase: cfg.inspection ? { k: "armed" } : holdFrom(null) };
    case "armed":
      return e.type === "release"
        ? { phase: { k: "inspect", start: e.t } }
        : { phase };
    case "inspect":
      return e.type === "press" ? { phase: holdFrom(phase.start) } : { phase };
    case "hold":
      if (e.type === "release")
        return {
          phase:
            phase.inspect === null
              ? IDLE
              : { k: "inspect", start: phase.inspect },
        };
      if (e.type === "tick" && e.t - phase.since >= cfg.hold)
        return { phase: { k: "ready", inspect: phase.inspect } };
      return { phase };
    case "ready":
      if (e.type !== "release") return { phase };
      return {
        phase: {
          k: "run",
          start: e.t,
          penalty:
            phase.inspect === null
              ? "none"
              : inspectionPenalty(e.t - phase.inspect),
        },
      };
    case "run":
      if (e.type !== "press") return { phase };
      return {
        phase: { k: "done" },
        done: { ms: e.t - phase.start, penalty: phase.penalty },
      };
    case "done":
      return e.type === "release" ? { phase: IDLE } : { phase };
  }
}
