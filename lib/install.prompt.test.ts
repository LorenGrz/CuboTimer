// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { canPrompt, promptInstall, subscribeInstall } from "./install";

describe("install prompt", () => {
  it("should keep the browser's install event, notify, and use it only once", async () => {
    const listener = vi.fn();
    subscribeInstall(listener);
    expect(canPrompt()).toBe(false);

    const prompt = vi.fn(() => Promise.resolve());
    const event = Object.assign(
      new Event("beforeinstallprompt", { cancelable: true }),
      { prompt },
    );
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(canPrompt()).toBe(true);
    expect(listener).toHaveBeenCalled();

    await promptInstall();
    expect(prompt).toHaveBeenCalledOnce();
    expect(canPrompt()).toBe(false);
  });
});
