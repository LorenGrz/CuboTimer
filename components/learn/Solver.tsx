import { useState } from "react";
import { randomMoves, tokens, type Cube } from "@/lib/learn/cube";
import type { Learn } from "@/lib/learn/progress";
import {
  fromScramble,
  solveCfop,
  WCA_HOLD,
  type Step,
} from "@/lib/learn/solve";
import { scramble } from "@/lib/scramble";
import { Button, Switch } from "@/components/ui";
import { Run, seconds, type Result } from "./Run";
import { Scanner } from "./Scanner";

type Job = { start: Cube; steps: Step[]; free: boolean };

const MOVE = /^[URFDLB](2|')?$/;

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

/** Reads the cube and solves it with you: step by step, or only the cases of the last layer as they come up. */
export function Solver({
  learn,
  onLearn,
}: {
  learn: Learn;
  onLearn: (patch: Partial<Learn>) => void;
}) {
  const [job, setJob] = useState<Job | null>(null);
  const [free, setFree] = useState(true);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const solve = (start: Cube) => {
    setResult(null);
    setJob({ start, steps: solveCfop(start), free });
  };
  const mix = (moves: string[]) => {
    const start = fromScramble(moves.join(" "));
    setResult(null);
    setJob({
      start: WCA_HOLD,
      steps: [mixing(moves), ...solveCfop(start)],
      free,
    });
  };

  const typed = tokens(text.replace(/[’´`]/g, "'"));
  const valid = typed.length > 0 && typed.every((t) => MOVE.test(t));

  if (job)
    return (
      <Run
        start={job.start}
        steps={job.steps}
        free={job.free}
        refs={learn.refs ?? undefined}
        view={learn.view}
        canReplan
        onEnd={setResult}
      >
        <section className="rise flex flex-col gap-4">
          <h2 className="font-display text-3xl">¡Resuelto!</h2>
          {result && (
            <p className="font-mono text-xl">
              {seconds(result.ms)} s · {result.turns} movimientos
            </p>
          )}
          <Button onClick={() => setJob(null)}>Otro cubo</Button>
        </section>
      </Run>
    );

  return (
    <Scanner
      view={learn.view}
      onCube={(cube, refs) => {
        onLearn({ refs });
        solve(cube);
      }}
    >
      <div className="flex flex-col gap-4 border-t border-veta pt-4">
        <Switch
          label="La cruz y el F2L los hago yo"
          hint="Te muestro solo los casos de la última capa. Apagado, te guío desde la cruz."
          checked={free}
          onChange={setFree}
        />
        {/* The colours have to be known before following a mix. */}
        {learn.refs && (
          <Button
            variant="quiet"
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
            {busy ? "Buscando una mezcla…" : "Está resuelto, dame una mezcla"}
          </Button>
        )}
        {learn.refs && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (valid) solve(fromScramble(typed.join(" ")));
            }}
          >
            <input
              id="scr"
              aria-label="El scramble con el que lo mezclaste"
              value={text}
              onChange={(e) => setText(e.target.value)}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              placeholder="O pegá el scramble"
              className="h-13 min-w-0 flex-1 rounded-2xl border border-veta bg-mesa px-4 font-mono"
            />
            <Button
              type="submit"
              disabled={!valid}
              className="disabled:opacity-40"
            >
              Resolver
            </Button>
          </form>
        )}
      </div>
    </Scanner>
  );
}
