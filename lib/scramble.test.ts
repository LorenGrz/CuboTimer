import { describe, expect, it, vi } from "vitest";
import { parseMove } from "./cube";
import { scramble, scrambleQueue, type Search } from "./scramble";
import type { Size } from "./storage";

describe("scramble", () => {
  // In the app cubing.js loads from public/cubing/; here straight from the package.
  const search: Promise<Search> = Promise.all([
    import("cubing/scramble"),
    import("cubing/search"),
  ]).then(([{ randomScrambleForEvent }, { setSearchDebug }]) => {
    setSearchDebug({ logPerf: false });
    return { randomScrambleForEvent, setSearchDebug };
  });
  // Real cubing.js scrambles: 5x5 to 7x7 are random-move of a fixed length, as at the WCA.
  const LENGTH: Partial<Record<Size, number>> = { 5: 60, 6: 80, 7: 100 };
  for (const n of [2, 3, 4, 5, 6, 7] as const) {
    it(`should give only moves the cross can draw when the cube is ${n}x${n}`, async () => {
      const moves = (await scramble(n, search)).split(" ");
      for (const m of moves) expect(parseMove(m), m).not.toBeNull();
      if (LENGTH[n]) expect(moves).toHaveLength(LENGTH[n]);
    }, 20_000);
  }
});

/** A scramble maker whose answers the test hands out one by one. */
function manual() {
  const calls: { cube: Size; resolve: (text: string) => void }[] = [];
  const make = vi.fn(
    (cube: Size) =>
      new Promise<string>((resolve) => calls.push({ cube, resolve })),
  );
  return { make, calls };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("scrambleQueue", () => {
  it("should show the first scramble when it arrives and then compute the next", async () => {
    const { make, calls } = manual();
    const q = scrambleQueue(3, make);
    expect(q.get()).toBeNull();
    calls[0]!.resolve("R U");
    await flush();
    expect(q.get()).toEqual({ cube: 3, text: "R U" });
    expect(make).toHaveBeenCalledTimes(2);
  });

  it("should show the precomputed scramble at once when moving on", async () => {
    const { make, calls } = manual();
    const q = scrambleQueue(3, make);
    calls[0]!.resolve("R U");
    await flush();
    calls[1]!.resolve("F D");
    await flush();
    q.next(3);
    expect(q.get()).toEqual({ cube: 3, text: "F D" });
  });

  it("should keep the newer cube's scramble when an older one arrives late", async () => {
    const { make, calls } = manual();
    const q = scrambleQueue(4, make);
    q.next(3);
    calls[1]!.resolve("R U");
    await flush();
    calls[0]!.resolve("Rw U");
    await flush();
    expect(q.get()).toEqual({ cube: 3, text: "R U" });
  });

  it("should ask again after a while when a scramble fails", async () => {
    vi.useFakeTimers();
    try {
      const make = vi
        .fn<(n: Size) => Promise<string>>()
        .mockRejectedValueOnce(new Error("offline"))
        .mockResolvedValue("R U");
      const q = scrambleQueue(3, make, 3000);
      await vi.advanceTimersByTimeAsync(2999);
      expect(q.get()).toBeNull();
      await vi.advanceTimersByTimeAsync(1);
      expect(q.get()).toEqual({ cube: 3, text: "R U" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("should tell its listeners when the scramble changes", async () => {
    const { make, calls } = manual();
    const q = scrambleQueue(2, make);
    const listener = vi.fn();
    q.subscribe(listener);
    calls[0]!.resolve("R U");
    await flush();
    expect(listener).toHaveBeenCalled();
  });
});
