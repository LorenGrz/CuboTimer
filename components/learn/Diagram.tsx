import { heldStart, type Case } from "@/lib/learn/cases";
import {
  at,
  CENTER,
  centerAt,
  COLOR,
  COLOR_NAME,
  letterAt,
  NORMAL,
  STICKERS,
  type Cube,
  type Letter,
} from "@/lib/learn/cube";
import { caseName, pllMoves, topRow } from "@/lib/learn/explain";

const CELL = 22;
const RANGE = [-1, 0, 1];
const GREY = "var(--veta)";

/** The stickers of a pair, by the colours of its two sides: its corner and its edge. */
export const pairOf = ([a, b]: readonly [Letter, Letter]): Set<number> => {
  const [x, z] = [0, 2].map((k) => NORMAL[a][k]! + NORMAL[b][k]!);
  return new Set(
    STICKERS.flatMap((s, i) =>
      s.p[0] === x && s.p[2] === z && s.p[1] < 1 ? [i] : [],
    ),
  );
};
/** The stickers of an edge of the cross, by its other colour. */
export const edgeOf = (side: Letter): Set<number> => {
  const [x, , z] = NORMAL[side];
  return new Set(
    STICKERS.flatMap(({ p }, i) =>
      p[0] === x && p[1] === -1 && p[2] === z ? [i] : [],
    ),
  );
};
/** Where a pair goes, seen from above. */
const slotOf = (cube: Cube, [a, b]: readonly [Letter, Letter]) => {
  const side = (l: Letter) =>
    (["F", "R", "B", "L"] as const).find((f) => centerAt(cube, f) === l)!;
  const [n, m] = [NORMAL[side(a)], NORMAL[side(b)]];
  return { x: n[0] + m[0], z: n[2] + m[2] };
};

/** The pieces of the top with their yellow on a side: where they are and which way it looks. */
const looks = (cube: Cube) =>
  (["B", "R", "F", "L"] as const).flatMap((f) =>
    topRow(f).flatMap((i) =>
      letterAt(cube, i) === centerAt(cube, "U") ? [STICKERS[i]!] : [],
    ),
  );

/** A case seen from above, with the top edge of the sides, as in the algorithm sheets. */
export function Diagram({
  c,
  cube,
  arrows = true,
  pair,
  className = "",
}: {
  c: Case;
  /** The real cube, held as drawn, to draw it with its own colours. */
  cube?: Cube | undefined;
  /** Where each piece of a PLL goes, and where the yellow of each piece of an OLL looks. */
  arrows?: boolean;
  /** The pair an F2L case is about. */
  pair?: readonly [Letter, Letter] | undefined;
  className?: string;
}) {
  const start = cube ?? heldStart(c.alg);
  const two = pair ?? ([centerAt(start, "F"), centerAt(start, "R")] as const);
  const mine = pairOf(two);
  const slot = slotOf(start, two);
  const fill = (i: number) => {
    const letter = letterAt(start, i);
    if (c.set === "oll") return letter === "U" ? COLOR.U : GREY;
    if (c.set === "f2l")
      return mine.has(start[i]!) || i === CENTER.U ? COLOR[letter] : GREY;
    return COLOR[letter];
  };
  const box = (x: number, y: number, w: number, h: number, i: number) => (
    <rect
      key={i}
      x={x}
      y={y}
      width={w}
      height={h}
      rx={2.5}
      fill={fill(i)}
      stroke="var(--sticker-line)"
      strokeWidth={0.6}
    />
  );
  const spot = (v: number) => 40 + v * CELL;
  // Of the case and not of the cube: which turn of the top it ends with changes nothing of what to look for.
  const moves = arrows && c.set === "pll" ? pllMoves(c, heldStart(c.alg)) : [];
  return (
    <svg
      viewBox="0 0 100 100"
      role="img"
      aria-label={`Dibujo de ${pair ? `la pareja ${pair.map((l) => COLOR_NAME[l]).join("-")}` : caseName(c)}, visto de arriba`}
      className={className}
    >
      <rect x={15.5} y={15.5} width={69} height={69} rx={5} fill="#0b0b0d" />
      {RANGE.flatMap((z) =>
        RANGE.map((x) => box(spot(x), spot(z), 20, 20, at([x, 1, z], "U"))),
      )}
      {topRow("B").map((i, k) => box(spot(k - 1), 4, 20, 9, i))}
      {topRow("F").map((i, k) => box(spot(k - 1), 87, 20, 9, i))}
      {topRow("L").map((i, k) => box(4, spot(k - 1), 9, 20, i))}
      {topRow("R").map((i, k) => box(87, spot(k - 1), 9, 20, i))}
      {c.set === "f2l" && (
        // The place it goes to is under one of the corners.
        <circle
          cx={50 + slot.x * 44}
          cy={50 + slot.z * 44}
          r={4}
          fill="none"
          stroke="var(--texto)"
          strokeWidth={1.4}
        />
      )}
      {(arrows && c.set === "oll" ? looks(start) : []).map(({ p, n }) => {
        const [x, y] = [50 + p[0] * CELL, 50 + p[2] * CELL];
        const [ux, uy] = [n[0], n[2]];
        return (
          <g key={`${p.join()}>${n.join()}`} fill={COLOR.U} stroke={COLOR.U}>
            <path
              d={`M${x - ux * 5} ${y - uy * 5}L${x + ux * 4} ${y + uy * 4}`}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <path
              stroke="none"
              d={`M${x + ux * 9} ${y + uy * 9}L${x + ux * 3 - uy * 4} ${y + uy * 3 + ux * 4}L${x + ux * 3 + uy * 4} ${y + uy * 3 - ux * 4}Z`}
            />
          </g>
        );
      })}
      {moves.map(([a, b]) => {
        const [x1, y1] = [50 + a[0] * CELL, 50 + a[2] * CELL];
        const [x2, y2] = [50 + b[0] * CELL, 50 + b[2] * CELL];
        const d = Math.hypot(x2 - x1, y2 - y1);
        const [ux, uy] = [(x2 - x1) / d, (y2 - y1) / d];
        const [ex, ey] = [x2 - ux * 3, y2 - uy * 3];
        return (
          <g key={`${a.join()}>${b.join()}`} fill="#0b0b0d" stroke="#0b0b0d">
            <path
              d={`M${x1 + ux * 3} ${y1 + uy * 3}L${ex - ux * 4} ${ey - uy * 4}`}
              strokeWidth={2.2}
            />
            <path
              stroke="none"
              d={`M${ex + ux * 2} ${ey + uy * 2}L${ex - ux * 5 - uy * 3.4} ${ey - uy * 5 + ux * 3.4}L${ex - ux * 5 + uy * 3.4} ${ey - uy * 5 - ux * 3.4}Z`}
            />
          </g>
        );
      })}
    </svg>
  );
}
