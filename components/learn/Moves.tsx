import { explainMove } from "@/lib/learn/explain";

/** An algorithm that fills up as it is done: what is behind goes green, the move to make now is lit. */
export function Moves({
  moves,
  done = 0,
  live = false,
  onJump,
}: {
  moves: readonly string[];
  done?: number;
  /** Light the current move. */
  live?: boolean;
  onJump?: ((done: number) => void) | undefined;
}) {
  return (
    <ol className="flex flex-wrap gap-1.5 font-mono" aria-label="Algoritmo">
      {moves.map((m, i) => {
        const now = live && i === done;
        const look =
          i < done
            ? "text-go"
            : now
              ? "bg-texto text-fondo scale-110"
              : "bg-fondo text-texto";
        return (
          <li key={i} aria-current={now ? "step" : undefined}>
            <button
              type="button"
              disabled={!onJump}
              title={explainMove(m)}
              onClick={() => onJump?.(i + 1)}
              className={`grid h-11 min-w-11 place-items-center rounded-xl px-2 text-lg transition duration-200 enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 ${look}`}
            >
              {m}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
