import { explainMove } from "@/lib/learn/explain";

/** An algorithm that fills up as it is done: what is behind goes green, the move to make now is lit. */
export function Moves({
  moves,
  done = 0,
  live = false,
  big = false,
  onJump,
}: {
  moves: readonly string[];
  done?: number;
  /** Light the current move. */
  live?: boolean;
  /** To be read from where the hands are. */
  big?: boolean;
  onJump?: ((done: number) => void) | undefined;
}) {
  return (
    <ol
      className={`flex flex-wrap font-mono ${big ? "gap-2.5" : "gap-1.5"}`}
      aria-label="Algoritmo"
    >
      {moves.map((m, i) => {
        const now = live && i === done;
        const look =
          i < done
            ? `text-go ${big ? "bg-mesa" : ""}`
            : now
              ? "bg-texto text-fondo scale-110"
              : `${big ? "bg-mesa" : "bg-fondo"} text-texto`;
        return (
          <li key={i} aria-current={now ? "step" : undefined}>
            <button
              type="button"
              disabled={!onJump}
              title={explainMove(m)}
              onClick={() => onJump?.(i + 1)}
              className={`grid place-items-center rounded-xl transition duration-200 enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 ${big ? "h-16 min-w-16 px-3 text-3xl font-semibold" : "h-11 min-w-11 px-2 text-lg"} ${look}`}
            >
              {m}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
