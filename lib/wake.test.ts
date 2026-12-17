// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { keepAwake } from "./wake";

function fakeWakeLock() {
  const release = vi.fn(() => Promise.resolve());
  let resolve: (l: unknown) => void = () => {};
  const request = vi.fn(
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  Object.defineProperty(navigator, "wakeLock", {
    value: { request },
    configurable: true,
  });
  const sentinel = { release, addEventListener: vi.fn() };
  return { request, release, grant: () => resolve(sentinel) };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

// jsdom reports a hidden page unless told otherwise.
Object.defineProperty(document, "visibilityState", {
  value: "visible",
  configurable: true,
});

describe("keepAwake", () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, "wakeLock");
  });

  it("should do nothing when the browser has no wake lock", () => {
    expect(() => keepAwake(true)()).not.toThrow();
  });

  it("should ask for a screen lock when on and release it when stopped", async () => {
    const wl = fakeWakeLock();
    const stop = keepAwake(true);
    expect(wl.request).toHaveBeenCalledWith("screen");
    wl.grant();
    await flush();
    stop();
    expect(wl.release).toHaveBeenCalled();
  });

  it("should release a lock that arrives after it was switched off", async () => {
    const wl = fakeWakeLock();
    const stop = keepAwake(true);
    stop();
    wl.grant();
    await flush();
    expect(wl.release).toHaveBeenCalled();
  });
});
