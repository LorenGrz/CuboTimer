// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

// jsdom has no modal dialogs and no media queries.
window.matchMedia = (query: string) =>
  ({ matches: false, media: query }) as MediaQueryList;
HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
  this.open = false;
  this.dispatchEvent(new Event("close"));
};

const space = (type: "keyDown" | "keyUp") =>
  act(() => {
    fireEvent[type](window, { code: "Space", key: " " });
  });
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const stored = () =>
  JSON.parse(localStorage.getItem("cubotimer:v1") ?? "{}") as {
    solves?: Record<string, { ms: number; penalty: string }[]>;
  };
const scrambleText = () =>
  screen.getByText(/^[URFDLB0-9w'2 ]{20,}$/).textContent!;

/** Holds space for `hold` ms, lets go, waits `solve` ms and stops. */
async function solve(hold: number, ms: number) {
  space("keyDown");
  await wait(hold);
  space("keyUp");
  await wait(ms);
  space("keyDown");
  space("keyUp");
}

describe("App", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "clearTimeout",
        "performance",
        "requestAnimationFrame",
        "cancelAnimationFrame",
        "Date",
      ],
    });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("should time a solve when space is held half a second and released", async () => {
    render(<App />);
    await solve(500, 8000);
    const solves = stored().solves?.["3"] ?? [];
    expect(solves).toHaveLength(1);
    expect(solves[0]).toMatchObject({ ms: 8000, penalty: "none" });
    expect(screen.getByText("8.00", { selector: "p" })).toBeTruthy();
  });

  it("should not start when space is let go before half a second", async () => {
    render(<App />);
    space("keyDown");
    await wait(300);
    space("keyUp");
    await wait(2000);
    expect(screen.getByText("0.00", { selector: "p" })).toBeTruthy();
    expect(stored().solves?.["3"] ?? []).toHaveLength(0);
  });

  it("should give a new scramble after a solve", async () => {
    render(<App />);
    const before = scrambleText();
    await solve(500, 1000);
    expect(scrambleText()).not.toBe(before);
  });

  it("should mark the last solve +2 when its chip is tapped", async () => {
    render(<App />);
    await solve(500, 5000);
    fireEvent.click(screen.getByRole("button", { name: "+2" }));
    expect(stored().solves?.["3"]?.[0]?.penalty).toBe("+2");
    expect(screen.getByText("7.00+", { selector: "p" })).toBeTruthy();
  });

  it("should switch to a 40-move scramble when 4x4 is chosen", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("radio", { name: "4x4" }));
    expect(scrambleText().split(" ")).toHaveLength(40);
  });

  it("should keep each cube's times apart", async () => {
    render(<App />);
    await solve(500, 3000);
    fireEvent.click(screen.getByRole("radio", { name: "2x2" }));
    expect(stored().solves?.["3"]).toHaveLength(1);
    expect(stored().solves?.["2"]).toHaveLength(0);
  });
});
