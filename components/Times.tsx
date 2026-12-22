import { useState } from "react";
import {
  effective,
  format,
  mean,
  summary,
  type Penalty,
  type Solve,
} from "@/lib/stats";

/** The compact block under the timer: the current single, ao5 and ao12. Tapping it opens the list. */
export function StatsSummary({
  solves,
  decimals,
  onOpen,
}: {
  solves: Solve[];
  decimals: 2 | 3;
  onOpen: () => void;
}) {
  const rows = summary(solves).slice(0, 3);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Ver tiempos"
      className="grid grid-cols-[auto_auto] items-baseline gap-x-4 gap-y-1 rounded-2xl px-3 py-2 text-right transition-colors hover:bg-mesa active:scale-[0.98]"
    >
      {rows.map((r) => (
        <Pair
          key={r.label}
          label={r.label}
          value={format(r.current, decimals)}
        />
      ))}
    </button>
  );
}

function Pair({ label, value }: { label: string; value: string }) {
  return (
    <>
      <span className="text-xs text-apagado">{label}</span>
      <span className="font-mono text-sm tabular-nums">{value}</span>
    </>
  );
}

/** Current and best of every average, then mean and count. */
export function StatsTable({
  solves,
  decimals,
}: {
  solves: Solve[];
  decimals: 2 | 3;
}) {
  return (
    <table className="w-full font-mono text-sm tabular-nums">
      <thead>
        <tr className="text-xs text-apagado">
          <th className="py-1 text-left font-normal">
            <span className="sr-only">Medida</span>
          </th>
          <th className="py-1 text-right font-normal">actual</th>
          <th className="py-1 text-right font-normal">mejor</th>
        </tr>
      </thead>
      <tbody>
        {summary(solves).map((r) => (
          <tr key={r.label} className="border-t border-veta">
            <th className="py-2 text-left font-normal text-apagado">
              {r.label}
            </th>
            <td className="py-2 text-right">{format(r.current, decimals)}</td>
            <td className="py-2 text-right">{format(r.best, decimals)}</td>
          </tr>
        ))}
        <tr className="border-t border-veta">
          <th className="py-2 text-left font-normal text-apagado">media</th>
          <td className="py-2 text-right" colSpan={2}>
            {format(mean(solves), decimals)}{" "}
            <span className="text-apagado">· {solves.length}</span>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

// SolveActions sizes: in the times list, and under the hands, where the row is --chips tall (set by App).
const SMALL = {
  chip: "h-10 min-w-11 px-3 text-xs",
  close: "size-10",
  icon: "size-4",
};
const BIG = {
  chip: "h-(--chips) min-w-14 px-4 text-sm lg:min-w-20 lg:px-6 lg:text-lg",
  close: "size-(--chips)",
  icon: "size-5 lg:size-7",
};

/** +2, DNF and delete for one solve; the active penalty is highlighted, a second tap removes it. */
export function SolveActions({
  solve,
  onPenalty,
  onDelete,
  big = false,
}: {
  solve: Solve;
  onPenalty: (p: Penalty) => void;
  onDelete: () => void;
  /** Under the hands: the BIG sizes. */
  big?: boolean;
}) {
  const toggle = (p: Penalty) => onPenalty(solve.penalty === p ? "none" : p);
  const size = big ? BIG : SMALL;
  const chip = `${size.chip} rounded-full font-mono transition-colors hover:text-texto aria-pressed:bg-texto aria-pressed:text-fondo`;
  return (
    <div className="flex items-center gap-1 text-apagado">
      <button
        type="button"
        aria-pressed={solve.penalty === "+2"}
        onClick={() => toggle("+2")}
        className={chip}
      >
        +2
      </button>
      <button
        type="button"
        aria-pressed={solve.penalty === "dnf"}
        onClick={() => toggle("dnf")}
        className={chip}
      >
        DNF
      </button>
      <button
        type="button"
        aria-label="Borrar tiempo"
        onClick={onDelete}
        className={`grid place-items-center rounded-full transition-colors hover:text-texto ${size.close}`}
      >
        <svg
          viewBox="0 0 24 24"
          className={size.icon}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          aria-hidden
        >
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  );
}

/** Every solve, newest first. Tapping one shows its scramble and its actions. */
export function TimesList({
  solves,
  decimals,
  onPenalty,
  onDelete,
  onClear,
}: {
  solves: Solve[];
  decimals: 2 | 3;
  onPenalty: (index: number, p: Penalty) => void;
  onDelete: (index: number) => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  if (!solves.length)
    return <p className="py-6 text-center font-mono text-apagado">–</p>;
  return (
    <div className="flex flex-col">
      <ol className="flex flex-col">
        {solves
          .map((s, i) => ({ s, i }))
          .reverse()
          .map(({ s, i }) => (
            <li key={`${s.at}-${i}`} className="border-t border-veta">
              <button
                type="button"
                aria-expanded={open === i}
                onClick={() => setOpen(open === i ? null : i)}
                className="flex w-full items-baseline gap-4 rounded-lg py-3 text-left"
              >
                <span className="w-8 font-mono text-xs text-apagado tabular-nums">
                  {i + 1}
                </span>
                <span className="font-mono tabular-nums">
                  {format(effective(s), decimals)}
                  {s.penalty === "+2" && "+"}
                </span>
              </button>
              {open === i && (
                <div className="rise flex flex-col gap-2 pb-3 pl-12">
                  {s.scramble && (
                    <p className="font-mono text-xs leading-relaxed text-apagado">
                      {s.scramble}
                    </p>
                  )}
                  <SolveActions
                    solve={s}
                    onPenalty={(p) => onPenalty(i, p)}
                    onDelete={() => {
                      setOpen(null);
                      onDelete(i);
                    }}
                  />
                </div>
              )}
            </li>
          ))}
      </ol>
      <button
        type="button"
        onClick={() => {
          if (!confirm) return setConfirm(true);
          setConfirm(false);
          onClear();
        }}
        onBlur={() => setConfirm(false)}
        className={`mt-4 h-11 self-center rounded-full px-5 text-sm transition-colors ${confirm ? "bg-hold text-white" : "text-apagado hover:text-texto"}`}
      >
        {confirm ? "¿Borrar todo?" : "Borrar todo"}
      </button>
    </div>
  );
}
