// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { openCamera, SLOW_MS } from "@/lib/learn/vision/camera";
import { Watcher } from "@/lib/learn/watcher";
import { Camera } from "./Camera";
import { WatcherProvider } from "./useWatcher";

vi.mock("@/lib/learn/vision/camera", async (original) => ({
  ...(await original<object>()),
  openCamera: vi.fn(() => new Promise(() => {})),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("should ask for the camera again without reloading when it does not answer", () => {
  vi.useFakeTimers();
  render(
    <WatcherProvider value={new Watcher()}>
      <Camera view="facing" id="camera" />
    </WatcherProvider>,
  );
  expect(screen.queryByRole("button")).toBeNull();
  act(() => {
    vi.advanceTimersByTime(SLOW_MS);
  });
  fireEvent.click(screen.getByRole("button", { name: "Probar de nuevo" }));
  expect(openCamera).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("button")).toBeNull();
});
