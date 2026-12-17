import { describe, expect, it } from "vitest";
import {
  average,
  bestAverage,
  effective,
  format,
  mean,
  summary,
  type Solve,
} from "./stats";

const s = (ms: number, penalty: Solve["penalty"] = "none"): Solve => ({
  ms,
  penalty,
  at: 0,
  scramble: "",
});

describe("effective", () => {
  it("should add two seconds when the solve has +2", () => {
    expect(effective(s(10_000, "+2"))).toBe(12_000);
  });

  it("should be infinite when the solve is a DNF", () => {
    expect(effective(s(10_000, "dnf"))).toBe(Infinity);
  });
});

describe("average", () => {
  it("should drop the best and the worst when it is an ao5", () => {
    const times = [10, 20, 30, 40, 1000].map((t) => s(t * 1000));
    expect(average(times, 5)).toBe(30_000);
  });

  it("should take only the last k solves when there are more", () => {
    const times = [99, 10, 20, 30, 40, 50].map((t) => s(t * 1000));
    expect(average(times, 5)).toBe(30_000);
  });

  it("should drop a single DNF as the worst", () => {
    const times = [s(10_000), s(20_000), s(30_000), s(40_000), s(1, "dnf")];
    expect(average(times, 5)).toBe(30_000);
  });

  it("should be a DNF when two solves of an ao5 are DNF", () => {
    const times = [s(10_000), s(20_000), s(30_000), s(1, "dnf"), s(1, "dnf")];
    expect(average(times, 5)).toBe(Infinity);
  });

  it("should drop five on each side when it is an ao100", () => {
    const times = Array.from({ length: 100 }, (_, i) => s((i + 1) * 1000));
    // 6..95 seconds remain: their mean is 50.5 s.
    expect(average(times, 100)).toBe(50_500);
  });

  it("should be null when there are fewer solves than the window", () => {
    expect(average([s(1000)], 5)).toBeNull();
  });
});

describe("bestAverage", () => {
  it("should find the lowest window when several averages exist", () => {
    const times = [50, 50, 50, 50, 50, 10, 10, 10, 50].map((t) => s(t * 1000));
    expect(bestAverage(times, 5)).toBe(23_333);
  });
});

describe("mean", () => {
  it("should leave DNFs out when it takes the mean", () => {
    expect(mean([s(10_000), s(20_000), s(1, "dnf")])).toBe(15_000);
  });

  it("should be null when no solve counts", () => {
    expect(mean([])).toBeNull();
    expect(mean([s(1, "dnf")])).toBeNull();
  });
});

describe("summary", () => {
  it("should give current and best per row when there are solves", () => {
    const rows = summary([s(12_000), s(10_000)]);
    expect(rows.find((r) => r.label === "single")).toEqual({
      label: "single",
      current: 10_000,
      best: 10_000,
    });
    expect(rows.find((r) => r.label === "ao5")).toEqual({
      label: "ao5",
      current: null,
      best: null,
    });
  });
});

describe("format", () => {
  it("should show seconds with the chosen decimals when under a minute", () => {
    expect(format(9_876, 2)).toBe("9.87");
    expect(format(9_876, 3)).toBe("9.876");
  });

  it("should show minutes when the time passes one", () => {
    expect(format(62_340, 2)).toBe("1:02.34");
  });

  it("should show DNF and a dash when there is no number", () => {
    expect(format(Infinity, 2)).toBe("DNF");
    expect(format(null, 2)).toBe("–");
  });
});
