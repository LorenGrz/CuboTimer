import { describe, expect, it } from "vitest";
import { Place } from "./place";

const cube = { x: 160, y: 120, size: 24 };
const followed = () => {
  const place = new Place();
  for (let i = 0; i < 10; i++) place.see(cube);
  return place;
};

describe("where the cube is", () => {
  it("should not be a sticker of it when fingers hide the rest", () => {
    const place = followed();
    for (let i = 0; i < 20; i++) {
      place.see(null);
      expect(place.admits({ ...cube, size: 11 }, true)).toBe(false);
    }
  });

  it("should not be somewhere else at once", () => {
    expect(followed().admits({ x: 20, y: 217, size: 22 }, false)).toBe(false);
  });

  it("should be somewhere else when it is seen there time after time", () => {
    const place = followed();
    const there = { x: 40, y: 60, size: 24 };
    const said = [1, 2, 3, 4].map(() => place.admits(there, false));
    expect(said).toEqual([false, false, false, true]);
  });

  it("should be the whole cube when a sticker was taken for it", () => {
    const place = new Place();
    for (let i = 0; i < 10; i++) place.see({ ...cube, size: 14 });
    expect(place.admits({ x: 170, y: 125, size: 25 }, true)).toBe(true);
  });
});
