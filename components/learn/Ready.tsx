import { useState, type ReactNode } from "react";
import { isSolved, SOLVED } from "@/lib/learn/cube";
import { Button } from "@/components/ui";
import { useLive, useWatcher } from "./useWatcher";

/** Exercises start from the solved cube: waits until the camera sees it so, and gets out of the way. */
export function FromSolved({
  children,
  onSolve,
}: {
  children: (onLost: () => void) => ReactNode;
  /** Goes to the guided solve, if there is one to go to. */
  onSolve?: (() => void) | undefined;
}) {
  const { cube } = useLive();
  const watcher = useWatcher();
  const [ready, setReady] = useState(false);
  if (!ready && cube && isSolved(cube)) setReady(true);
  if (ready) return children(() => setReady(false));
  const start = (
    <div className="flex flex-wrap gap-3">
      {cube && onSolve && <Button onClick={onSolve}>Resolverlo</Button>}
      <Button
        variant="quiet"
        onClick={() => {
          watcher.assume(SOLVED);
        }}
      >
        Ya está resuelto
      </Button>
    </div>
  );
  return (
    <section className="rise flex flex-col items-start gap-5">
      <h1 className="font-display text-3xl">Se arranca resuelto</h1>
      <p className="text-apagado">
        {cube
          ? "Tu cubo no está terminado. Cuando lo termines, sigo solo."
          : "Mostrame el cubo armado: la amarilla arriba y dos costados."}
      </p>
      {start}
    </section>
  );
}
