// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { f2lCases } from "@/lib/learn/f2l";
import { emptyLearn } from "@/lib/learn/progress";
import { Study } from "./Cases";

// jsdom has no modal dialogs, no canvas and no sizes.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
  HTMLCanvasElement.prototype.getContext = () => null;
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});

const study = (set?: string, id?: string, side?: string) =>
  render(
    <Study
      learn={emptyLearn}
      onLearn={() => {}}
      onPractice={() => {}}
      set={set}
      id={id}
      side={side}
    />,
  );

describe("Study", () => {
  afterEach(cleanup);

  it.each([
    [undefined, 23],
    ["f2l", 41],
    ["oll", 57],
    ["pll", 21],
  ])("should list every case when the phase is %s", (set, many) => {
    study(set);
    expect(screen.getByText(`Sabés 0 de ${many}`)).toBeDefined();
  });

  it("should open the case of a guided solve with the moves of its side", () => {
    const c = f2lCases()[4]!;
    study("f2l", c.id, "2");
    const picked = screen.getAllByRole("radio", { checked: true });
    expect(picked.at(-1)!.textContent).toBe("azul-rojo");
    const moves = screen.getByRole("list", { name: "Algoritmo" });
    expect(moves.textContent!.replace(/\s/g, "")).toBe(
      c.places![2]!.replace(/\s/g, ""),
    );
  });

  it("should show how to read the moves when the topic is the notation", () => {
    study("notacion");
    expect(
      screen.getByRole("img", { name: "El cubo después de R'" }),
    ).toBeDefined();
    expect(screen.queryByText(/^Sabés/)).toBeNull();
  });

  it("should go to the phase that is picked", () => {
    study();
    fireEvent.click(screen.getByRole("radio", { name: "PLL" }));
    expect(window.location.hash).toBe("#estudiar/pll");
  });
});
