import { useState } from "react";
import { randomMoves, tokens, type Cube } from "@/lib/learn/cube";
import type { Learn } from "@/lib/learn/progress";
import {
  fromScramble,
  solveCfop,
  WCA_HOLD,
  type Step,
} from "@/lib/learn/solve";
import type { Refs } from "@/lib/learn/vision/color";
import { scramble } from "@/lib/scramble";
import { Button, Switch } from "@/components/ui";
import { Run, seconds, type Result } from "./Run";
import { Scanner } from "./Scanner";

type Job = {
  start: Cube;
  steps: Step[];
  free: boolean;
  refs?: Refs | undefined;
};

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

/** Solves a cube with you: scanned, mixed with a guide or painted, step by step or only when a case comes up. */
export function Solver({
  learn,
  onLearn,
}: {
  learn: Learn;
  onLearn: (patch: Partial<Learn>) => void;
}) {
  const [job, setJob] = useState<Job | "scan" | null>(null);
  const [free, setFree] = useState(true);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const solve = (start: Cube, refs?: Refs) => {
    setResult(null);
    setJob({ start, steps: solveCfop(start), free, refs });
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

  if (job === "scan")
    return <Scanner view={learn.view} camera={learn.camera} onCube={solve} />;

  if (job)
    return (
      <Run
        start={job.start}
        steps={job.steps}
        free={job.free}
        refs={job.refs}
        view={learn.view}
        camera={learn.camera}
        onCamera={(camera) => onLearn({ camera })}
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
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl">Resolver</h1>
        <p className="mt-2 text-apagado">
          Decime cómo está tu cubo. Yo te sigo con la cámara y te muestro el
          caso y el algoritmo cuando aparecen.
        </p>
      </div>
      <Switch
        label="La cruz y el F2L los hago yo"
        hint="Aparecen solo los casos de la última capa. Apagado, te guío desde la cruz."
        checked={free}
        onChange={setFree}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Button className="h-auto py-5" onClick={() => setJob("scan")}>
          Mi cubo ya está mezclado
          <span className="block text-sm font-normal opacity-70">
            Lo leemos cara por cara
          </span>
        </Button>
        <Button
          variant="quiet"
          className="h-auto py-5"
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
          <span className="block text-sm font-normal opacity-70">
            Sin escanear nada
          </span>
        </Button>
      </div>
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) solve(fromScramble(typed.join(" ")));
        }}
      >
        <label htmlFor="scr" className="text-sm text-apagado">
          O pegá el scramble con el que lo mezclaste
        </label>
        <div className="flex gap-2">
          <input
            id="scr"
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder="R U R' U' F2 …"
            className="h-13 min-w-0 flex-1 rounded-2xl border border-veta bg-mesa px-4 font-mono"
          />
          <Button
            type="submit"
            disabled={!valid}
            className="disabled:opacity-40"
          >
            Resolver
          </Button>
        </div>
        {text && !valid && (
          <p role="alert" className="text-sm text-hold">
            Solo U, D, R, L, F y B, con &apos; o 2, separados por espacios.
          </p>
        )}
      </form>
    </div>
  );
}
