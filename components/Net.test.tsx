// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { solved } from "@/lib/cube";
import { Net } from "./Net";

// A solved 2x2 whose back face has one white sticker, top left as seen from behind.
const marked = () => {
  const net = solved(2);
  net.B = [
    ["U", "B"],
    ["B", "B"],
  ];
  return net;
};

// B's square in viewBox units (30 per face, 2 between faces): right of R when wide, under D when tall.
const backSquare = (tall: boolean): [number, number] =>
  tall ? [32, 96] : [96, 32];

const whiteOnBack = (tall: boolean) => {
  const { container } = render(<Net net={marked()} tall={tall} />);
  const [bx, by] = backSquare(tall);
  const [rect] = [
    ...container.querySelectorAll('rect[fill="var(--c-U)"]'),
  ].filter((r) => {
    const x = Number(r.getAttribute("x"));
    const y = Number(r.getAttribute("y"));
    return x >= bx && x < bx + 30 && y >= by && y < by + 30;
  });
  return {
    x: Number(rect!.getAttribute("x")),
    y: Number(rect!.getAttribute("y")),
    viewBox: container.querySelector("svg")!.getAttribute("viewBox"),
  };
};

describe("Net", () => {
  it("should put B right of R, upright, when wide", () => {
    const { x, y, viewBox } = whiteOnBack(false);
    expect(viewBox).toBe("0 0 126 94");
    expect([x, y]).toEqual([96 + 0.35, 32 + 0.35]);
  });

  it("should put B under D, half a turn round, when tall", () => {
    const { x, y, viewBox } = whiteOnBack(true);
    expect(viewBox).toBe("0 0 94 126");
    // B's square starts at (32, 96); the top-left sticker lands in its bottom-right cell (15 units each).
    expect([x, y]).toEqual([32 + 15 + 0.35, 96 + 15 + 0.35]);
  });
});
