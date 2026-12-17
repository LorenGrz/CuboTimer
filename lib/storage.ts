import type { Penalty, Solve } from "./stats";

export type Theme = "oscuro" | "claro" | "sistema";
export type Hold = 0 | 300 | 500 | 1000;
export const SIZES = [2, 3, 4, 5, 6, 7] as const;
export type Size = (typeof SIZES)[number];

export type Settings = {
  cube: Size;
  inspection: boolean;
  hold: Hold;
  /** Show the running time, or only a pulse while it runs. */
  showRunning: boolean;
  theme: Theme;
  decimals: 2 | 3;
  sound: boolean;
  vibrate: boolean;
};

/** One list of solves per cube size, oldest first. */
export type Solves = Record<Size, Solve[]>;

export type Saved = { settings: Settings; solves: Solves };

const KEY = "cubotimer:v1";
export const THEMES: readonly Theme[] = ["oscuro", "claro", "sistema"];
export const HOLDS: readonly Hold[] = [0, 300, 500, 1000];
const PENALTIES: readonly Penalty[] = ["none", "+2", "dnf"];

export const defaultSettings: Settings = {
  cube: 3,
  inspection: false,
  hold: 500,
  showRunning: true,
  theme: "oscuro",
  decimals: 2,
  sound: false,
  vibrate: false,
};

export const emptySolves = (): Solves => ({
  2: [],
  3: [],
  4: [],
  5: [],
  6: [],
  7: [],
});

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null;

const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);

const oneOf = <T>(list: readonly T[], v: unknown, d: T): T =>
  list.find((x) => x === v) ?? d;

const time = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;

function parseSolve(v: unknown): Solve | null {
  if (!isRecord(v)) return null;
  const ms = time(v.ms);
  if (ms === null) return null;
  return {
    ms,
    penalty: oneOf(PENALTIES, v.penalty, "none"),
    at: time(v.at) ?? 0,
    scramble: typeof v.scramble === "string" ? v.scramble : "",
  };
}

/** Narrows whatever is in storage to valid data; anything unknown falls back to the default. */
export function parseSaved(raw: unknown): Saved {
  const r = isRecord(raw) ? raw : {};
  const s = isRecord(r.settings) ? r.settings : {};
  const d = defaultSettings;
  const lists = isRecord(r.solves) ? r.solves : {};
  const solves = emptySolves();
  for (const size of SIZES) {
    const list = lists[size];
    if (Array.isArray(list))
      solves[size] = list.map(parseSolve).filter((x): x is Solve => x !== null);
  }
  return {
    settings: {
      cube: oneOf(SIZES, s.cube, d.cube),
      inspection: bool(s.inspection, d.inspection),
      hold: oneOf(HOLDS, s.hold, d.hold),
      showRunning: bool(s.showRunning, d.showRunning),
      theme: oneOf(THEMES, s.theme, d.theme),
      decimals: s.decimals === 3 ? 3 : 2,
      sound: bool(s.sound, d.sound),
      vibrate: bool(s.vibrate, d.vibrate),
    },
    solves,
  };
}

export function load(): Saved {
  let raw: unknown = null;
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    // corrupted storage: start fresh
  }
  return parseSaved(raw);
}

export function save(saved: Saved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // storage full or blocked: the times just aren't kept
  }
}
