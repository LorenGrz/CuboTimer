export type Penalty = "none" | "+2" | "dnf";

export type Solve = {
  /** Time on the clock, without the penalty. */
  ms: number;
  penalty: Penalty;
  /** When it was done (epoch ms). */
  at: number;
  scramble: string;
};

/** What the solve counts as: +2 adds two seconds, a DNF is worse than any time. */
export function effective(s: Solve): number {
  if (s.penalty === "dnf") return Infinity;
  return s.penalty === "+2" ? s.ms + 2000 : s.ms;
}

/** WCA rule: drop one best and one worst (5% each side past 12 solves) and take the mean; DNF if a DNF remains. */
function trimmedMean(values: number[]): number {
  const trim = values.length <= 12 ? 1 : Math.ceil(values.length * 0.05);
  const kept = [...values].sort((a, b) => a - b).slice(trim, -trim);
  if (kept.some((v) => v === Infinity)) return Infinity;
  return Math.round(kept.reduce((a, b) => a + b, 0) / kept.length);
}

/** Average of the last `k` solves; null when there are fewer. */
export function average(solves: Solve[], k: number): number | null {
  if (solves.length < k) return null;
  return trimmedMean(solves.slice(-k).map(effective));
}

/** The lowest average of any `k` solves in a row; null when there are fewer. */
export function bestAverage(solves: Solve[], k: number): number | null {
  if (solves.length < k) return null;
  const values = solves.map(effective);
  let best = Infinity;
  for (let i = 0; i + k <= values.length; i++)
    best = Math.min(best, trimmedMean(values.slice(i, i + k)));
  return best;
}

/** Mean of every solve that is not a DNF; null when none is. */
export function mean(solves: Solve[]): number | null {
  const ok = solves.map(effective).filter((v) => v !== Infinity);
  if (!ok.length) return null;
  return Math.round(ok.reduce((a, b) => a + b, 0) / ok.length);
}

export type Row = {
  label: string;
  current: number | null;
  best: number | null;
};

/** Single, ao5, ao12 and ao100: the latest one and the best one. */
export function summary(solves: Solve[]): Row[] {
  const last = solves.at(-1);
  const single: Row = {
    label: "single",
    current: last ? effective(last) : null,
    best: last ? Math.min(...solves.map(effective)) : null,
  };
  return [
    single,
    ...[5, 12, 100].map((k) => ({
      label: `ao${k}`,
      current: average(solves, k),
      best: bestAverage(solves, k),
    })),
  ];
}

/** `9.87`, `1:02.34`, `DNF`, or a dash for nothing yet. Truncates, as the WCA does. */
export function format(ms: number | null, decimals: 2 | 3): string {
  if (ms === null) return "–";
  if (ms === Infinity) return "DNF";
  const unit = decimals === 2 ? 10 : 1;
  const t = Math.floor(ms / unit) * unit;
  const minutes = Math.floor(t / 60_000);
  const seconds = ((t % 60_000) / 1000).toFixed(decimals);
  return minutes
    ? `${minutes}:${seconds.padStart(decimals + 3, "0")}`
    : seconds;
}
