import { describe, expect, it } from "vitest";
import { isIos } from "./install";

describe("isIos", () => {
  it("should detect iPhones and iPads that report a Mac with touch", () => {
    expect(isIos("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)", "iPhone", 5)).toBe(
      true,
    );
    expect(isIos("Mozilla/5.0 (Macintosh)", "MacIntel", 5)).toBe(true);
  });

  it("should not flag Android or a desktop Mac", () => {
    expect(isIos("Mozilla/5.0 (Linux; Android 15)", "Linux", 5)).toBe(false);
    expect(isIos("Mozilla/5.0 (Macintosh)", "MacIntel", 0)).toBe(false);
  });
});
