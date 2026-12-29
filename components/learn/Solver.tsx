import { useState } from "react";
import { randomMoves, tokens, type Cube } from "@/lib/learn/cube";
import {
  fromScramble,
  solveCfop,
  WCA_HOLD,
  type Step,
} from "@/lib/learn/solve";
import { scramble } from "@/lib/scramble";
import { Button } from "@/components/ui";
import { Showing } from "./Ready";
import { Run, seconds, type Result } from "./Run";
import { useLive } from "./useWatcher";

type Job = { start: Cube; steps: Step[] };

/** Mixing the cube is a step too, so the camera follows it and knows the cube without scanning it. */
const mixing = (moves: string[]): Step => ({
  phase: "setup",
  title: "Mezclá",
  why: [
    "Empezá con el cubo resuelto, blanco arriba y verde al frente.",
    "El x2 del final es dar vuelta todo el cubo: el blanco queda abajo para hacer la cruz.",
  ],
  moves: [...moves, "x2"],
  start: WCA_HOLD,
});

/**
 * The solve of the cube as it is, from wherever it is: what was already done is not asked for, and the steps
 * change by themselves with every turn.
 */
export function Solver() {
  const { cube } = useLive();
  const [job, setJob] = useState<Job | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  if (cube && !job) setJob({ start: cube, steps: solveCfop(cube) });

  const mix = (moves: string[]) => {
    setResult(null);
    setJob({
      start: WCA_HOLD,
      steps: [mixing(moves), ...solveCfop(fromScramble(moves.join(" ")))],
    });
  };

  if (!cube || !job) return <Showing />;
  return (
    <Run start={job.start} steps={job.steps} canReplan onEnd={setResult}>
      <section className="rise flex flex-col items-start gap-4">
        <h1 className="font-display text-3xl">Resuelto</h1>
        {result && (
          <p className="font-mono text-xl">
            {seconds(result.ms)} s, {result.turns} movimientos
          </p>
        )}
        <p className="text-apagado">
          Mezclalo como quieras y mostrámelo: te digo cómo seguir.
        </p>
        <Button
          disabled={busy}
          onClick={() => {
            setBusy(true);
            scramble(3)
              .then((s) => mix(tokens(s)))
              // Offline before the scrambler was kept: random turns do too.
              .catch(() => mix(randomMoves()))
              .finally(() => setBusy(false));
          }}
        >
          {busy ? "Buscando una mezcla…" : "Dame una mezcla"}
        </Button>
      </section>
    </Run>
  );
}
