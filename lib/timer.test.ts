import { describe, expect, it } from "vitest";
import { IDLE, pressed, step, type Config, type Phase } from "./timer";

const plain: Config = { hold: 500, inspection: false };
const inspecting: Config = { hold: 500, inspection: true };

/** Runs events in order and returns the last phase and every finished solve. */
function run(cfg: Config, events: [string, number][]) {
  let phase: Phase = IDLE;
  const done = [];
  for (const [type, t] of events) {
    const out = step(phase, { type: type as "press", t }, cfg);
    phase = out.phase;
    if (out.done) done.push(out.done);
  }
  return { phase, done };
}

describe("timer without inspection", () => {
  it("should go back to idle when released before the hold time", () => {
    const { phase } = run(plain, [
      ["press", 0],
      ["tick", 300],
      ["release", 300],
    ]);
    expect(phase).toEqual(IDLE);
  });

  it("should turn ready when held for the hold time", () => {
    const { phase } = run(plain, [
      ["press", 0],
      ["tick", 500],
    ]);
    expect(phase.k).toBe("ready");
  });

  it("should time from release to the next press when it was ready", () => {
    const { phase, done } = run(plain, [
      ["press", 0],
      ["tick", 500],
      ["release", 800],
      ["press", 10_800],
    ]);
    expect(done).toEqual([{ ms: 10_000, penalty: "none" }]);
    expect(phase.k).toBe("done");
  });

  it("should not start again when the stopping key is released", () => {
    const { phase } = run(plain, [
      ["press", 0],
      ["tick", 500],
      ["release", 600],
      ["press", 5_000],
      ["release", 5_100],
    ]);
    expect(phase).toEqual(IDLE);
  });

  it("should be ready at once when the hold time is zero", () => {
    const out = step(IDLE, { type: "press", t: 0 }, { ...plain, hold: 0 });
    expect(out.phase.k).toBe("ready");
  });
});

describe("timer with inspection", () => {
  const start = (releaseAt: number) =>
    run(inspecting, [
      ["press", 0],
      ["release", 100], // inspection starts
      ["press", releaseAt - 600],
      ["tick", releaseAt - 100],
      ["release", releaseAt],
      ["press", releaseAt + 10_000],
    ]);

  it("should start inspecting when the first press is released", () => {
    const { phase } = run(inspecting, [
      ["press", 0],
      ["release", 100],
    ]);
    expect(phase).toEqual({ k: "inspect", start: 100 });
  });

  it("should keep no penalty when the solve starts within 15 s", () => {
    expect(start(15_000).done).toEqual([{ ms: 10_000, penalty: "none" }]);
  });

  it("should add +2 when the solve starts between 15 and 17 s", () => {
    expect(start(16_000).done).toEqual([{ ms: 10_000, penalty: "+2" }]);
  });

  it("should be a DNF when the solve starts after 17 s", () => {
    expect(start(18_000).done).toEqual([{ ms: 10_000, penalty: "dnf" }]);
  });

  it("should keep inspecting when released before the hold time", () => {
    const { phase } = run(inspecting, [
      ["press", 0],
      ["release", 100],
      ["press", 3_000],
      ["release", 3_200],
    ]);
    expect(phase).toEqual({ k: "inspect", start: 100 });
  });
});

describe("pressed", () => {
  it("should be true only while the pad is held and no solve is running", () => {
    const phases: Phase[] = [
      IDLE,
      { k: "armed" },
      { k: "inspect", start: 0 },
      { k: "hold", since: 0, inspect: null },
      { k: "ready", inspect: 0 },
      { k: "run", start: 0, penalty: "none" },
      { k: "done" },
    ];
    expect(phases.filter(pressed).map((p) => p.k)).toEqual([
      "armed",
      "hold",
      "ready",
      "done",
    ]);
  });
});

describe("cancel", () => {
  it("should keep inspecting when a hold during inspection is cancelled", () => {
    const out = step(
      { k: "ready", inspect: 100 },
      { type: "cancel", t: 5_000 },
      inspecting,
    );
    expect(out).toEqual({ phase: { k: "inspect", start: 100 } });
  });

  it("should go back to idle without a solve when cancelled", () => {
    const out = step(
      { k: "run", start: 0, penalty: "none" },
      { type: "cancel", t: 1 },
      plain,
    );
    expect(out).toEqual({ phase: IDLE });
  });
});
