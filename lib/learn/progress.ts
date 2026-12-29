import { LAST_LAYER, type Case } from "./cases";
import { LETTERS } from "./cube";
import { f2lCases } from "./f2l";
import type { Refs } from "./vision/color";
import type { View } from "./vision/pose";

/** What is remembered of a case: how well it is known (`box`), when to see it again and the best time. */
export type Card = {
  box: number;
  /** Day (see `today`) to practise it again. */
  due: number;
  /** Day it was first learnt. */
  first: number;
  best: number | null;
};

export type Learn = {
  view: View;
  /** How the colours of this cube look in this light, learnt when its sides were read. */
  refs: Refs | null;
  perDay: number;
  cards: Record<string, Card>;
};

export type Grade = "bad" | "doubt" | "good";

const KEY = "cubotimer:learn:v1";
/** Days until the next look at each box. */
const WAIT = [0, 1, 3, 7, 16, 35];
export const KNOWN = 3;

export const emptyLearn: Learn = {
  view: "facing",
  refs: null,
  perDay: 3,
  cards: {},
};

/** A day number in the local calendar. */
export function today(now = new Date()): number {
  return Math.round(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 864e5,
  );
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null;
const num = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);

function parseRefs(v: unknown): Refs | null {
  if (!isRecord(v)) return null;
  const ok = LETTERS.every((l) => {
    const c = v[l];
    return Array.isArray(c) && c.length === 3 && c.every(num);
  });
  return ok ? (v as Refs) : null;
}

/** Narrows what is in storage; anything unknown falls back to the default. */
export function parseLearn(raw: unknown): Learn {
  const r = isRecord(raw) ? raw : {};
  const cards: Record<string, Card> = {};
  for (const [id, v] of Object.entries(isRecord(r.cards) ? r.cards : {})) {
    if (!isRecord(v) || !num(v.box) || !num(v.due) || !num(v.first)) continue;
    cards[id] = {
      box: Math.max(0, Math.min(WAIT.length - 1, Math.round(v.box))),
      due: v.due,
      first: v.first,
      best: num(v.best) ? v.best : null,
    };
  }
  return {
    view: r.view === "mine" ? "mine" : "facing",
    refs: parseRefs(r.refs),
    perDay: num(r.perDay) && r.perDay > 0 ? r.perDay : emptyLearn.perDay,
    cards,
  };
}

export function loadLearn(): Learn {
  try {
    return parseLearn(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    // corrupted or blocked storage: start fresh
    return emptyLearn;
  }
}

export function saveLearn(l: Learn): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(l));
  } catch {
    // storage full or blocked: progress just isn't kept
  }
}

/** The card after a try: what fails comes back today, what goes well waits longer each time. */
export function grade(
  old: Card | undefined,
  g: Grade,
  ms: number | null,
  day: number,
): Card {
  const box =
    g === "bad"
      ? 0
      : g === "doubt"
        ? Math.max(1, Math.min(old?.box ?? 1, 2))
        : Math.min(WAIT.length - 1, (old?.box ?? 0) + 1);
  const best =
    g === "bad" || ms === null
      ? (old?.best ?? null)
      : Math.min(old?.best ?? ms, ms);
  return { box, due: day + WAIT[box]!, first: old?.first ?? day, best };
}

export const known = (card: Card | undefined): boolean =>
  card !== undefined && card.box >= KNOWN;

/** Already mastered before the app: far enough not to come up every day. */
export const mastered = (old: Card | undefined, day: number): Card => ({
  box: 5,
  due: day + WAIT[5]!,
  first: old?.first ?? day - 1,
  best: old?.best ?? null,
});

const byId = new Map(LAST_LAYER.map((c) => [c.id, c]));
const ids = (set: "o" | "p", list: readonly number[]) =>
  list.map((n) => byId.get(`${set}${n}`)!);

/** Two looks at each: every solve ends with these 13, so they go first. */
export const TWO_LOOK_OLL = ids("o", [10, 9, 16, 17, 13, 14, 15]);
export const TWO_LOOK_PLL = ids("p", [16, 18, 1, 2, 3, 4]);

/** The order worth learning: two-look first, then the rest of PLL (they come up in every solve), then OLL by shape. */
export const PATH: readonly Case[] = [
  ...new Set([
    ...TWO_LOOK_OLL,
    ...TWO_LOOK_PLL,
    ...ids("p", [5, 6, 12, 13, 7, 17, 14, 15, 19, 20, 21, 8, 9, 10, 11]),
    ...ids(
      "o",
      [
        18, 19, 11, 12, 20, 21, 38, 39, 22, 25, 23, 24, 26, 27, 40, 41, 50, 51,
        52, 53, 42, 43, 44, 45, 32, 33, 34, 35, 36, 37, 46, 47, 48, 49, 28, 29,
        30, 31, 54, 55, 56, 57, 1, 2, 3, 4, 5, 6, 7, 8,
      ],
    ),
  ]),
];

export const allCases = (): readonly Case[] => [...f2lCases(), ...LAST_LAYER];

/** What to practise today: what is due, the weakest first, and then new cases up to the daily number. */
export function session(l: Learn, day: number): Case[] {
  const due = allCases()
    .filter((c) => (l.cards[c.id]?.due ?? Infinity) <= day)
    .sort((a, b) => l.cards[a.id]!.box - l.cards[b.id]!.box);
  const started = Object.values(l.cards).filter((c) => c.first === day).length;
  const fresh = PATH.filter((c) => !l.cards[c.id]);
  return [...due, ...fresh.slice(0, Math.max(0, l.perDay - started))];
}
