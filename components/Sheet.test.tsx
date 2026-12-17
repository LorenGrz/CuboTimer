// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Sheet } from "./ui";

// jsdom has no modal dialogs.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
});

const sheet = (open: boolean, text = "Contenido") => (
  <Sheet open={open} onClose={() => {}} title={`Título ${text}`}>
    {text}
  </Sheet>
);

describe("Sheet", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("should open as a modal when shown", () => {
    const { container } = render(sheet(true));
    expect(container.querySelector("dialog")?.open).toBe(true);
  });

  it("should close when the X is tapped", () => {
    const onClose = vi.fn();
    render(
      <Sheet open onClose={onClose} title="Ajustes">
        x
      </Sheet>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("should stay mounted until the slide ends when closed", () => {
    vi.useFakeTimers();
    const { container, rerender } = render(sheet(true));
    rerender(sheet(false));
    const dialog = container.querySelector("dialog");
    expect(dialog?.open).toBe(false);
    expect(dialog?.textContent).toContain("Contenido");
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(container.querySelector("dialog")).toBeNull();
  });

  it("should keep its last content and ignore taps when what it shows changes as it closes", () => {
    vi.useFakeTimers();
    const { container, rerender } = render(sheet(true, "Ganó Nos"));
    rerender(sheet(false, "0 a 0"));
    const dialog = container.querySelector("dialog");
    expect(dialog?.textContent).toContain("Ganó Nos");
    expect(dialog?.textContent).not.toContain("0 a 0");
    expect(dialog?.getAttribute("aria-label")).toBe("Título Ganó Nos");
    expect(dialog?.hasAttribute("inert")).toBe(true);
  });

  it("should stay open when shown again while sliding down", () => {
    vi.useFakeTimers();
    const { container, rerender } = render(sheet(true));
    rerender(sheet(false));
    rerender(sheet(true));
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(container.querySelector("dialog")?.open).toBe(true);
  });
});
