import { useState, type ReactNode } from "react";
import { COLOR, COLOR_NAME, isSolved, LETTERS, SOLVED } from "@/lib/learn/cube";
import { Button } from "@/components/ui";
import { useLive, useWatcher } from "./useWatcher";

/** While the cube is not known: which sides are left to see. */
export function Showing({ children }: { children?: ReactNode }) {
  const { known } = useLive();
  return (
    <section className="flex flex-col items-start gap-5">
      <h1 className="font-display text-3xl">Mostrame el cubo</h1>
      <p className="text-apagado">
        Las seis caras, una por una y en cualquier orden, sin girar las capas
        mientras tanto. Es una sola vez: después te sigo en vivo.
      </p>
      <ul className="flex gap-3" aria-label="Caras">
        {LETTERS.map((l) => {
          const seen = !known.missing.includes(l);
          return (
            <li
              key={l}
              aria-label={`${COLOR_NAME[l]}: ${seen ? "vista" : "falta"}`}
              style={{ background: COLOR[l] }}
              className={`grid size-10 place-items-center rounded-xl text-lg font-bold text-black transition duration-300 ${seen ? "scale-110" : "opacity-25"}`}
            >
              {seen && "✓"}
            </li>
          );
        })}
      </ul>
      {children}
    </section>
  );
}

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
  if (!cube) return <Showing>{start}</Showing>;
  return (
    <section className="rise flex flex-col items-start gap-5">
      <h1 className="font-display text-3xl">Se arranca resuelto</h1>
      <p className="text-apagado">
        Tu cubo está mezclado. Cuando lo termines, sigo solo.
      </p>
      {start}
    </section>
  );
}
