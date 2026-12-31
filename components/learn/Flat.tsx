import { FRONT } from "@/lib/learn/coach";
import { COLOR, COLOR_NAME, LETTERS, type Letter } from "@/lib/learn/cube";
import type { Net } from "@/lib/learn/watcher";

const RING = ["F", "R", "B", "L"] as const;
/** Where each side goes, by how far round it is from the one in front. */
const COLUMN = [
  "col-start-2 row-start-2",
  "col-start-3 row-start-2",
  "col-start-4 row-start-2",
  "col-start-1 row-start-2",
];
const TURN = {
  U: [6, 3, 0, 7, 4, 1, 8, 5, 2],
  D: [2, 5, 8, 1, 4, 7, 0, 3, 6],
};
/** The cells of a side in the order they are seen. The net comes with blue in front: the top and the bottom turn. */
function order(f: Letter, round: number): number[] {
  let cells = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  if (f === "U" || f === "D")
    for (let k = 0; k < round; k++) cells = TURN[f].map((i) => cells[i]!);
  return cells;
}
function spot(f: Letter, round: number): string {
  if (f === "U") return "col-start-2 row-start-1";
  if (f === "D") return "col-start-2 row-start-3";
  return COLUMN[(RING.indexOf(f) - round + 4) % 4]!;
}

/** The cube unfolded, filled in as it is seen: what is not known yet is grey. */
export function Flat({
  net,
  front = FRONT,
  landing = null,
  only,
  className = "",
}: {
  net: Net;
  front?: Letter;
  /** A side whose stickers are on their way: each is filled in as it lands. */
  landing?: Letter | null;
  /** Leaves the rest in the shade. */
  only?: ((side: Letter, cell: number) => boolean) | undefined;
  className?: string;
}) {
  const round = Math.max(
    0,
    RING.findIndex((f) => f === front),
  );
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
          className={`grid grid-cols-3 grid-rows-3 gap-[4%] ${spot(f, round)}`}
        >
          {order(f, round).map((i) => {
            const c = net[f][i];
            return (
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
            );
          })}
        </div>
      ))}
    </div>
  );
}
