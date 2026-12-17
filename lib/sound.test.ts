// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { buzz } from "./sound";

describe("buzz", () => {
  it("should vibrate when the browser can and do nothing when it can't", () => {
    expect(() => buzz(10)).not.toThrow();
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, "vibrate", {
      value: vibrate,
      configurable: true,
    });
    buzz([200, 100]);
    expect(vibrate).toHaveBeenCalledWith([200, 100]);
  });
});
