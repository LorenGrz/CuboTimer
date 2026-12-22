// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as ScrambleModule from "@/lib/scramble";
import type { Size } from "@/lib/storage";
import { App } from "./App";

// cubing.js runs in a worker: the tests get made-up scrambles of 10 moves per cube size, each one
// different, at once unless `slow` holds them back.
const scrambles = vi.hoisted(() => ({ count: 0, slow: false }));
vi.mock("@/lib/scramble", async (actual) => ({
  ...(await actual<typeof ScrambleModule>()),
  scramble: (n: Size) => {
    if (scrambles.slow) return new Promise<string>(() => {});
    const start = scrambles.count++;
    return Promise.resolve(
      Array.from(
        { length: n * 10 },
        (_, i) => "URFDLB"[(start + i) % 6]! + ["", "'", "2"][i % 3],
      ).join(" "),
    );
  },
}));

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

// jsdom has no pointer events or pointer capture either.
class FakePointerEvent extends MouseEvent {
  pointerId: number;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 0;
  }
}
window.PointerEvent = FakePointerEvent as unknown as typeof PointerEvent;
Element.prototype.setPointerCapture = () => {};

// jsdom has no layout either: every element's box comes from here (jsdom's own answer is 0), except the
// height of the number-and-hands stage when stageHeight is set.
const box = { left: 0, top: 0, width: 0, height: 0 };
let stageHeight: number | null = null;
for (const [prop, key] of [
  ["offsetLeft", "left"],
  ["offsetTop", "top"],
  ["offsetWidth", "width"],
  ["offsetHeight", "height"],
] as const)
  Object.defineProperty(HTMLElement.prototype, prop, {
    configurable: true,
    get(this: HTMLElement) {
      if (
        key === "height" &&
        stageHeight !== null &&
        this.classList.contains("stage")
      )
        return stageHeight;
      return box[key];
    },
  });
const stage = () => document.querySelector<HTMLElement>(".stage")!;

const seed = (saved: object) =>
  localStorage.setItem("cubotimer:v1", JSON.stringify(saved));
const root = () => document.querySelector<HTMLElement>("[data-phase]")!;
const phase = () => root().dataset.phase;

const space = (type: "keyDown" | "keyUp") =>
  act(() => {
    fireEvent[type](window, { code: "Space", key: " " });
  });
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const stored = () =>
  JSON.parse(localStorage.getItem("cubotimer:v1") ?? "{}") as {
    solves?: Record<string, { ms: number; penalty: string }[]>;
  };
/** Renders the app and lets its first scramble arrive. */
async function show() {
  render(<App />);
  await act(async () => {});
}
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
    Object.assign(box, { left: 0, top: 0, width: 0, height: 0 });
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
    await show();
    await solve(500, 8000);
    const solves = stored().solves?.["3"] ?? [];
    expect(solves).toHaveLength(1);
    expect(solves[0]).toMatchObject({ ms: 8000, penalty: "none" });
    expect(screen.getByText("8.00", { selector: "p" })).toBeTruthy();
  });

  it("should not start when space is let go before half a second", async () => {
    await show();
    space("keyDown");
    await wait(300);
    space("keyUp");
    await wait(2000);
    expect(screen.getByText("0.00", { selector: "p" })).toBeTruthy();
    expect(stored().solves?.["3"] ?? []).toHaveLength(0);
  });

  it("should give a new scramble when a solve ends", async () => {
    await show();
    const before = scrambleText();
    await solve(500, 1000);
    expect(scrambleText()).not.toBe(before);
  });

  it("should mark the last solve +2 when its chip is tapped", async () => {
    await show();
    await solve(500, 5000);
    fireEvent.click(screen.getByRole("button", { name: "+2" }));
    expect(stored().solves?.["3"]?.[0]?.penalty).toBe("+2");
    expect(screen.getByText("7.00+", { selector: "p" })).toBeTruthy();
  });

  it("should switch to a 4x4 scramble when 4x4 is chosen", async () => {
    await show();
    fireEvent.click(screen.getByRole("radio", { name: "4x4" }));
    await act(async () => {});
    expect(scrambleText().split(" ")).toHaveLength(40);
  });

  it("should keep each cube's times apart when the cube changes", async () => {
    await show();
    await solve(500, 3000);
    fireEvent.click(screen.getByRole("radio", { name: "2x2" }));
    expect(stored().solves?.["3"]).toHaveLength(1);
    expect(stored().solves?.["2"]).toHaveLength(0);
  });

  it("should time a solve when the screen is held and released", async () => {
    await show();
    act(() => {
      fireEvent.pointerDown(root(), { button: 0, pointerId: 1 });
    });
    expect(phase()).toBe("hold");
    await wait(500);
    expect(phase()).toBe("ready");
    act(() => {
      fireEvent.pointerUp(root(), { pointerId: 1 });
    });
    expect(phase()).toBe("run");
    await wait(4000);
    act(() => {
      fireEvent.pointerDown(root(), { button: 0, pointerId: 1 });
      fireEvent.pointerUp(root(), { pointerId: 1 });
    });
    expect(phase()).toBe("idle");
    expect(stored().solves?.["3"]?.[0]?.ms).toBe(4000);
  });

  it("should not start from a tap on a button when the timer is at rest", async () => {
    await show();
    act(() => {
      fireEvent.pointerDown(screen.getByRole("radio", { name: "5x5" }), {
        button: 0,
        pointerId: 1,
      });
    });
    expect(phase()).toBe("idle");
  });

  it("should mark the last solve DNF and then delete it when its chips are tapped", async () => {
    await show();
    await solve(500, 5000);
    fireEvent.click(screen.getByRole("button", { name: "DNF" }));
    expect(stored().solves?.["3"]?.[0]?.penalty).toBe("dnf");
    expect(screen.getByText("DNF", { selector: "p" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Borrar tiempo" }));
    expect(stored().solves?.["3"]).toHaveLength(0);
  });

  it("should clear the list only when Borrar todo is tapped twice", async () => {
    seed({ solves: { 3: [{ ms: 9000 }, { ms: 11000 }] } });
    await show();
    fireEvent.click(screen.getByRole("button", { name: "Ver tiempos" }));
    const sheet = within(screen.getByRole("dialog", { name: "Tiempos" }));
    fireEvent.click(sheet.getByRole("button", { name: "Borrar todo" }));
    expect(stored().solves?.["3"]).toHaveLength(2);
    fireEvent.click(sheet.getByRole("button", { name: "¿Borrar todo?" }));
    expect(stored().solves?.["3"]).toHaveLength(0);
  });

  it("should count down and add +2 when inspection runs past 15 s", async () => {
    seed({ settings: { inspection: true } });
    await show();
    space("keyDown");
    space("keyUp");
    expect(phase()).toBe("inspect");
    expect(screen.getByText("15", { selector: "p" })).toBeTruthy();
    await wait(15_500);
    expect(screen.getByText("+2", { selector: "p" })).toBeTruthy();
    await solve(500, 6000);
    expect(stored().solves?.["3"]?.[0]).toMatchObject({
      ms: 6000,
      penalty: "+2",
    });
  });

  it("should show a pulse instead of the time when the running time is hidden", async () => {
    seed({ settings: { showRunning: false } });
    await show();
    space("keyDown");
    await wait(500);
    space("keyUp");
    await wait(2000);
    expect(phase()).toBe("run");
    expect(document.querySelector(".pulse")).not.toBeNull();
    expect(screen.queryByText(/^\d+\.\d\d$/, { selector: "p" })).toBeNull();
  });

  it("should change the hold time when another one is chosen in Configuración", async () => {
    await show();
    fireEvent.click(screen.getByRole("button", { name: "Configuración" }));
    fireEvent.click(screen.getByRole("radio", { name: "1 s" }));
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    space("keyDown");
    await wait(600);
    expect(phase()).toBe("hold");
    await wait(400);
    expect(phase()).toBe("ready");
  });

  it("should not start the timer when the scramble is not there yet", async () => {
    scrambles.slow = true;
    await show();
    space("keyDown");
    await wait(600);
    expect(phase()).toBe("idle");
    scrambles.slow = false;
  });

  it("should draw a new scramble when the scramble is tapped", async () => {
    await show();
    const before = scrambleText();
    fireEvent.click(
      screen.getByRole("button", { name: `Otro scramble: ${before}` }),
    );
    expect(scrambleText()).not.toBe(before);
  });

  it("should open the notation guide when the book icon is tapped", async () => {
    await show();
    fireEvent.click(
      screen.getByRole("button", { name: "Cómo leer el scramble" }),
    );
    const sheet = within(screen.getByRole("dialog", { name: "Notación" }));
    expect(
      sheet.getByRole("img", { name: "El cubo después de R'" }),
    ).toBeTruthy();
  });

  it("should turn the countdown orange at 8 s and red at 12 s when inspecting", async () => {
    seed({ settings: { inspection: true } });
    await show();
    space("keyDown");
    space("keyUp");
    const clock = () => screen.getByText(/^\d+$/, { selector: "p" });
    expect(clock().className).not.toMatch(/--c-[LR]/);
    await wait(8_500);
    expect(clock().className).toContain("--c-L");
    await wait(4_000);
    expect(clock().className).toContain("--c-R");
  });

  it("should send the number to the middle of the screen at 75% of its width when running", async () => {
    // jsdom's window is 1024x768; the number sits at (100, 50), 200x100.
    Object.assign(box, { left: 100, top: 50, width: 200, height: 100 });
    await show();
    expect(stage().style.getPropertyValue("--time-k")).toBe("");
    space("keyDown");
    await wait(500);
    space("keyUp");
    expect(phase()).toBe("run");
    expect(stage().dataset.focus).toBe("time");
    expect(stage().style.getPropertyValue("--stage-x")).toBe("312px");
    expect(stage().style.getPropertyValue("--time-y")).toBe("284px");
    // 75% of 1024 / 200 = 3.84, 55% of 768 / 100 = 4.22: the width wins.
    expect(Number(stage().style.getPropertyValue("--time-k"))).toBeCloseTo(
      3.84,
    );
    // Scaled round the number's centre, so the hands under it keep their place against it.
    expect(stage().style.getPropertyValue("--stage-o")).toBe("50px");
  });

  it("should centre the number and the hands, the number at 65% of the width, when space is held", async () => {
    Object.assign(box, { left: 100, top: 50, width: 200, height: 100 });
    await show();
    space("keyDown");
    expect(stage().dataset.focus).toBe("hold");
    // The hands ride in the stage, so they grow and move with the number.
    expect(stage().querySelector(".hands")).not.toBeNull();
    expect(stage().style.getPropertyValue("--stage-x")).toBe("312px");
    // 65% of 1024 / 200 = 3.33, 85% of 768 / 100 = 6.53: the width wins.
    expect(Number(stage().style.getPropertyValue("--hold-k"))).toBeCloseTo(
      3.328,
    );
    expect(stage().style.getPropertyValue("--hold-y")).toBe("284px");
  });

  it("should hold the number and hands at 65% when space is held during the inspection", async () => {
    seed({ settings: { inspection: true } });
    Object.assign(box, { left: 100, top: 50, width: 200, height: 100 });
    await show();
    space("keyDown");
    space("keyUp");
    expect(stage().dataset.focus).toBe("time");
    space("keyDown");
    expect(phase()).toBe("hold");
    expect(stage().dataset.focus).toBe("hold");
    expect(stage().querySelector(".hands")).not.toBeNull();
    expect(Number(stage().style.getPropertyValue("--hold-k"))).toBeCloseTo(
      (0.65 * 1024) / 200,
    );
  });

  it("should shrink the held number and hands to fit the height when they are tall", async () => {
    Object.assign(box, { left: 100, top: 50, width: 200, height: 100 });
    stageHeight = 300; // the number plus 200 of gap and hands
    try {
      await show();
      space("keyDown");
      // 85% of 768 / 300 = 2.18 beats 3.33; the stage's centre, 100 under the number's, lands mid-screen.
      const k = (0.85 * 768) / 300;
      expect(Number(stage().style.getPropertyValue("--hold-k"))).toBeCloseTo(k);
      expect(stage().style.getPropertyValue("--hold-y")).toBe(
        `${384 - 100 - k * 100}px`,
      );
    } finally {
      stageHeight = null;
    }
  });

  it("should measure the number again when the running time reaches 10 s", async () => {
    Object.assign(box, { left: 100, top: 50, width: 200, height: 1 });
    await show();
    space("keyDown");
    await wait(500);
    space("keyUp");
    const k = () => Number(stage().style.getPropertyValue("--time-k"));
    expect(k()).toBeCloseTo((0.75 * 1024) / 200);
    box.width = 250; // "10.00" is a character wider than "9.99"
    await wait(5_000);
    expect(k()).toBeCloseTo((0.75 * 1024) / 200);
    await wait(5_500);
    expect(k()).toBeCloseTo((0.75 * 1024) / 250);
  });

  it("should leave the number in place when the first press only arms the inspection", async () => {
    seed({ settings: { inspection: true } });
    Object.assign(box, { left: 100, top: 50, width: 200, height: 100 });
    await show();
    space("keyDown");
    expect(phase()).toBe("armed");
    expect(stage().dataset.focus).toBeUndefined();
    expect(stage().style.getPropertyValue("--time-k")).toBe("");
    space("keyUp");
    expect(phase()).toBe("inspect");
    expect(stage().dataset.focus).toBe("time");
    expect(stage().style.getPropertyValue("--time-k")).not.toBe("");
  });

  it("should go back to rest when a touch is cancelled during a hold", async () => {
    await show();
    act(() => {
      fireEvent.pointerDown(root(), { button: 0, pointerId: 1 });
      fireEvent.pointerCancel(root(), { pointerId: 1 });
    });
    expect(phase()).toBe("idle");
  });

  it("should let go of a held space when the window loses focus", async () => {
    await show();
    space("keyDown");
    await wait(600);
    expect(phase()).toBe("ready");
    act(() => {
      fireEvent.blur(window);
    });
    expect(phase()).toBe("idle");
    expect(stored().solves?.["3"] ?? []).toHaveLength(0);
  });

  it("should not start an inspection when the window loses focus with the first press down", async () => {
    seed({ settings: { inspection: true } });
    await show();
    space("keyDown");
    expect(phase()).toBe("armed");
    act(() => {
      fireEvent.blur(window);
    });
    space("keyUp");
    expect(phase()).toBe("idle");
  });

  it("should keep the solve and go back to rest when the window loses focus with the stopping key down", async () => {
    await show();
    space("keyDown");
    await wait(500);
    space("keyUp");
    await wait(3000);
    space("keyDown");
    expect(phase()).toBe("done");
    act(() => {
      fireEvent.blur(window);
    });
    expect(phase()).toBe("idle");
    expect(stored().solves?.["3"]?.[0]).toMatchObject({ ms: 3000 });
  });

  it("should keep the inspection and a running solve when the window loses focus", async () => {
    seed({ settings: { inspection: true } });
    await show();
    space("keyDown");
    space("keyUp");
    space("keyDown");
    act(() => {
      fireEvent.blur(window);
    });
    expect(phase()).toBe("inspect");
    act(() => {
      fireEvent.blur(window);
    });
    expect(phase()).toBe("inspect");
    space("keyDown");
    await wait(500);
    space("keyUp");
    act(() => {
      fireEvent.blur(window);
    });
    expect(phase()).toBe("run");
  });

  it("should keep a running solve when a touch is cancelled", async () => {
    await show();
    space("keyDown");
    await wait(500);
    space("keyUp");
    act(() => {
      fireEvent.pointerCancel(root(), { pointerId: 1 });
    });
    expect(phase()).toBe("run");
  });

  it("should still turn ready when the hold timer fires a hair early", async () => {
    const now = performance.now.bind(performance);
    const spy = vi.spyOn(performance, "now");
    await show();
    space("keyDown");
    // The first tick reads a clock one millisecond behind.
    spy.mockImplementationOnce(() => now() - 1);
    await wait(500);
    expect(phase()).toBe("hold");
    await wait(5);
    expect(phase()).toBe("ready");
    spy.mockRestore();
  });
});
