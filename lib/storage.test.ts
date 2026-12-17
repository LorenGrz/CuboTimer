import { describe, expect, it } from "vitest";
import { defaultSettings, parseSaved } from "./storage";

describe("parseSaved", () => {
  it("should fall back to defaults when storage holds nothing useful", () => {
    for (const raw of [null, 3, "x", [], {}]) {
      const saved = parseSaved(raw);
      expect(saved.settings).toEqual(defaultSettings);
      expect(saved.solves[3]).toEqual([]);
    }
  });

  it("should keep valid settings and drop unknown values when settings are mixed", () => {
    const { settings } = parseSaved({
      settings: {
        cube: 5,
        hold: 300,
        theme: "claro",
        decimals: 3,
        inspection: true,
      },
    });
    expect(settings).toMatchObject({
      cube: 5,
      hold: 300,
      theme: "claro",
      decimals: 3,
      inspection: true,
    });
    const bad = parseSaved({ settings: { cube: 9, hold: 250, theme: "neon" } });
    expect(bad.settings).toMatchObject({ cube: 3, hold: 500, theme: "oscuro" });
  });

  it("should keep valid solves per cube and drop broken ones when lists are mixed", () => {
    const { solves } = parseSaved({
      solves: {
        3: [
          { ms: 12_340, penalty: "+2", at: 1, scramble: "R U" },
          { ms: -1 },
          { ms: "fast" },
          { ms: 9_000, penalty: "maybe" },
        ],
        8: [{ ms: 1 }],
      },
    });
    expect(solves[3]).toEqual([
      { ms: 12_340, penalty: "+2", at: 1, scramble: "R U" },
      { ms: 9_000, penalty: "none", at: 0, scramble: "" },
    ]);
    expect(Object.keys(solves)).toEqual(["2", "3", "4", "5", "6", "7"]);
  });
});
