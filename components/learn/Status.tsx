import { PHASES, phasesOf, type PhaseName } from "@/lib/learn/coach";
import { COLOR_NAME } from "@/lib/learn/cube";
import { useLive } from "./useWatcher";

const STEPS: { id: PhaseName; name: string }[] = [
  { id: "cross", name: "Cruz" },
  { id: "f2l", name: "F2L" },
  { id: "oll", name: "Orientar" },
  { id: "pll", name: "Permutar" },
];

/** The four phases of the method, lit as they get done on the real cube. */
export function Bar() {
  const { cube, phase } = useLive();
  const pairs = cube && phasesOf(cube).pairs;
  const at = phase ? PHASES.indexOf(phase) : -1;
  return (
    <ol className="grid grid-cols-4 gap-2" aria-label="Fases">
      {STEPS.map(({ id, name }, i) => {
        const done = at > i;
        const now = at === i;
        return (
          <li
            key={id}
            aria-current={now ? "step" : undefined}
            className="flex flex-col gap-2"
          >
            <span className="flex h-2 gap-1">
              {(id === "f2l" ? [0, 1, 2, 3] : [0]).map((k) => {
                const pair = id === "f2l" ? pairs?.[k] : undefined;
                const lit = done || (now && pair?.done);
                return (
                  <span
                    key={k}
                    title={
                      pair &&
                      `Pareja ${pair.colors.map((c) => COLOR_NAME[c]).join("-")}${pair.done ? ", lista" : ""}`
                    }
                    className={`h-full flex-1 rounded-full transition-colors duration-500 ${lit ? "bg-go" : now ? "breathe bg-texto" : "bg-veta"}`}
                  />
                );
              })}
            </span>
            <span
              className={`text-sm transition-colors ${now ? "font-semibold text-texto" : done ? "text-go" : "text-apagado"}`}
            >
              {name}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
