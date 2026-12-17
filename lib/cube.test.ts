import { describe, expect, it } from "vitest";
import { apply, FACES, parseMove, solved, type Net } from "./cube";

const isSolved = (net: Net) =>
  FACES.every((f) => net[f].every((row) => row.every((c) => c === f)));

const column = (net: Net, face: keyof Net, col: number) =>
  net[face].map((row) => row[col]);

describe("parseMove", () => {
  it("should read face, width and turn when given WCA notation", () => {
    expect(parseMove("R")).toEqual({ face: "R", width: 1, turns: 1 });
    expect(parseMove("U'")).toEqual({ face: "U", width: 1, turns: 3 });
    expect(parseMove("F2")).toEqual({ face: "F", width: 1, turns: 2 });
    expect(parseMove("Rw")).toEqual({ face: "R", width: 2, turns: 1 });
    expect(parseMove("3Lw'")).toEqual({ face: "L", width: 3, turns: 3 });
  });

  it("should return null when the move is not notation", () => {
    expect(parseMove("X")).toBeNull();
    expect(parseMove("R3")).toBeNull();
  });
});

describe("apply", () => {
  it("should leave every face one colour when nothing is applied", () => {
    for (let n = 2; n <= 7; n++) expect(isSolved(solved(n))).toBe(true);
  });

  it("should return to solved when a move is undone", () => {
    expect(isSolved(apply(solved(3), "R R'"))).toBe(true);
    expect(isSolved(apply(solved(5), "3Rw 3Rw'"))).toBe(true);
  });

  it("should return to solved when a face turns four times", () => {
    for (const m of ["R", "U", "F", "L", "D", "B"])
      expect(isSolved(apply(solved(3), `${m} ${m} ${m} ${m}`))).toBe(true);
  });

  it("should return to solved when the sexy move is done six times", () => {
    expect(isSolved(apply(solved(3), "R U R' U' ".repeat(6)))).toBe(true);
  });

  it("should carry front to up, up to back, back to down and down to front when R turns", () => {
    const net = apply(solved(3), "R");
    expect(column(net, "U", 2)).toEqual(["F", "F", "F"]);
    expect(column(net, "B", 0)).toEqual(["U", "U", "U"]);
    expect(column(net, "D", 2)).toEqual(["B", "B", "B"]);
    expect(column(net, "F", 2)).toEqual(["D", "D", "D"]);
    expect(column(net, "F", 0)).toEqual(["F", "F", "F"]);
  });

  it("should move the right face's top row to the front when U turns", () => {
    const net = apply(solved(3), "U");
    expect(net.F[0]).toEqual(["R", "R", "R"]);
    expect(net.L[0]).toEqual(["F", "F", "F"]);
    expect(net.F[1]).toEqual(["F", "F", "F"]);
  });

  it("should turn the two outer layers when a wide move is applied", () => {
    const net = apply(solved(4), "Rw");
    expect(column(net, "U", 3)).toEqual(["F", "F", "F", "F"]);
    expect(column(net, "U", 2)).toEqual(["F", "F", "F", "F"]);
    expect(column(net, "U", 1)).toEqual(["U", "U", "U", "U"]);
  });

  it("should give the known picture when a 3x3 scramble is applied", () => {
    // F then R: the front's right column goes up, carrying the left face's colour F put there.
    const net = apply(solved(3), "F R");
    expect(net.U).toEqual([
      ["U", "U", "F"],
      ["U", "U", "F"],
      ["L", "L", "F"],
    ]);
  });
});
