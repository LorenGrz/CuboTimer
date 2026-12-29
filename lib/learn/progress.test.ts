import { describe, expect, it } from "vitest";
import { DEFAULT_REFS } from "./vision/color";
import {
  emptyLearn,
  grade,
  known,
  mastered,
  parseLearn,
  PATH,
  session,
} from "./progress";

describe("progress", () => {
  it("should fall back to defaults when storage holds nothing useful", () => {
    for (const raw of [
      null,
      3,
      "x",
      [],
      { cards: { o1: { box: "a" } }, refs: { U: 1 } },
    ])
      expect(parseLearn(raw)).toEqual(emptyLearn);
  });

  it("should keep a saved state as it was", () => {
    const l = {
      view: "mine" as const,
      refs: DEFAULT_REFS,
      perDay: 5,
      cards: { p1: { box: 2, due: 10, first: 7, best: 1800 } },
    };
    expect(parseLearn(JSON.parse(JSON.stringify(l)))).toEqual(l);
  });

  it("should wait longer each time a case goes well and start over when it fails", () => {
    let card = grade(undefined, "good", 3000, 100);
    expect(card).toEqual({ box: 1, due: 101, first: 100, best: 3000 });
    card = grade(card, "good", 2500, 101);
    card = grade(card, "good", 2800, 104);
    expect(card).toMatchObject({ box: 3, due: 111, best: 2500 });
    expect(known(card)).toBe(true);
    expect(grade(card, "bad", 900, 111)).toMatchObject({
      box: 0,
      due: 111,
      best: 2500,
    });
  });

  it("should learn every last-layer case once, the two-look ones first", () => {
    expect(PATH).toHaveLength(78);
    expect(new Set(PATH).size).toBe(78);
    expect(session(emptyLearn, 1).map((c) => c.id)).toEqual([
      "o10",
      "o9",
      "o16",
    ]);
  });

  it("should review what is due before new cases, up to the daily number of new ones", () => {
    const cards = {
      o10: { box: 1, due: 5, first: 5, best: null },
      p1: { box: 2, due: 4, first: 1, best: null },
      p2: mastered(undefined, 5),
    };
    const ids = session({ ...emptyLearn, cards }, 5).map((c) => c.id);
    expect(ids.slice(0, 2)).toEqual(["o10", "p1"]);
    expect(ids).toHaveLength(4);
    expect(ids).not.toContain("p2");
  });
});
