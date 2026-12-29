import { COLOR, COLOR_NAME, LETTERS, type Letter } from "@/lib/learn/cube";
import type { Net } from "@/lib/learn/watcher";

const SPOT: Record<Letter, string> = {
  U: "col-start-2 row-start-1",
  L: "col-start-1 row-start-2",
  F: "col-start-2 row-start-2",
  R: "col-start-3 row-start-2",
  B: "col-start-4 row-start-2",
  D: "col-start-2 row-start-3",
};

/** The cube unfolded, filled in as it is seen: what is not known yet is grey. */
export function Flat({
  net,
  landing = null,
  only,
  className = "",
}: {
  net: Net;
  /** A side whose stickers are on their way: each is filled in as it lands. */
  landing?: Letter | null;
  /** Leaves the rest in the shade. */
  only?: ((side: Letter, cell: number) => boolean) | undefined;
  className?: string;
}) {
  return (
    <div
      role="img"
      aria-label="Tu cubo desplegado"
      className={`grid aspect-4/3 w-full grid-cols-4 grid-rows-3 gap-[2%] ${className}`}
    >
      {LETTERS.map((f) => (
        <div
          key={f}
          title={`Cara ${COLOR_NAME[f]}`}
          className={`grid grid-cols-3 grid-rows-3 gap-[4%] ${SPOT[f]}`}
        >
          {net[f].map((c, i) => (
            <span
              key={i}
              data-cell={`${f}${i}`}
              style={{
                opacity: only && !only(f, i) ? 0.22 : 1,
                background: c ? COLOR[c] : "var(--veta)",
                transitionDelay:
                  landing === f ? `${540 + i * 35}ms` : undefined,
              }}
              className="rounded-[18%] transition-[background-color,opacity] duration-300"
            />
          ))}
        </div>
      ))}
    </div>
  );
}
