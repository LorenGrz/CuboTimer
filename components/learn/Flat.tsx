import { COLOR, COLOR_NAME, LETTERS, type Letter } from "@/lib/learn/cube";

const SPOT: Record<Letter, [number, number]> = {
  U: [1, 0],
  L: [0, 1],
  F: [1, 1],
  R: [2, 1],
  B: [3, 1],
  D: [1, 2],
};

export type FlatFaces = Record<Letter, readonly (Letter | null)[]>;

/** The cube unfolded. What is not known yet is grey; with `onPaint` its stickers are buttons. */
export function Flat({
  faces,
  dim = [],
  onPaint,
  className = "",
}: {
  faces: FlatFaces;
  /** Sides that may have changed since they were seen. */
  dim?: readonly Letter[];
  onPaint?: ((side: Letter, cell: number) => void) | undefined;
  className?: string;
}) {
  return (
    <div
      role={onPaint ? "group" : "img"}
      aria-label="El cubo desplegado"
      className={`grid grid-cols-4 grid-rows-3 gap-[2.5%] ${className}`}
    >
      {LETTERS.map((f) => (
        <div
          key={f}
          style={{ gridColumn: SPOT[f][0] + 1, gridRow: SPOT[f][1] + 1 }}
          className={`grid aspect-square grid-cols-3 gap-[3%] rounded-lg p-[3%] transition-opacity duration-300 ${dim.includes(f) ? "opacity-35" : ""}`}
        >
          {faces[f].map((c, i) => {
            const style = { background: c ? COLOR[c] : "var(--veta)" };
            const look =
              "aspect-square rounded-[18%] transition-colors duration-300";
            return onPaint ? (
              <button
                key={i}
                data-cell={`${f}${i}`}
                type="button"
                disabled={i === 4}
                aria-label={`Cara ${COLOR_NAME[f]}, sticker ${i + 1}: ${c ? COLOR_NAME[c] : "sin leer"}`}
                onClick={() => onPaint(f, i)}
                style={style}
                className={look}
              />
            ) : (
              <span
                key={i}
                data-cell={`${f}${i}`}
                style={style}
                className={look}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}
