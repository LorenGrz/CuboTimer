import type { Face, Net as NetT } from "@/lib/cube";

type Layout = {
  spot: Record<Face, [number, number]>; // where each face sits, in face units
  cols: number;
  rows: number;
  turned?: Face; // drawn half a turn round
};

// U on top of F, L F R B in a row, D under F.
const WIDE: Layout = {
  spot: { U: [1, 0], L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1], D: [1, 2] },
  cols: 4,
  rows: 3,
};
// B under D instead of right of R, turned half a turn so its bottom row meets D's.
const TALL: Layout = {
  spot: { ...WIDE.spot, B: [1, 3] },
  cols: 3,
  rows: 4,
  turned: "B",
};

const FACE = 30; // viewBox units per face
const GAP = 2;

/** The scrambled cube unfolded in a cross, WCA colours, one SVG: 4 faces wide, or 3 wide and 4 tall. */
export function Net({
  net,
  tall = false,
  label = "Caras del cubo mezclado",
  className = "",
}: {
  net: NetT;
  tall?: boolean;
  label?: string;
  className?: string;
}) {
  const n = net.U.length;
  const cell = FACE / n;
  const { spot, cols, rows, turned } = tall ? TALL : WIDE;
  return (
    <svg
      viewBox={`0 0 ${cols * FACE + (cols - 1) * GAP} ${rows * FACE + (rows - 1) * GAP}`}
      className={className}
      role="img"
      aria-label={label}
    >
      {(Object.keys(spot) as Face[]).map((face) => {
        const [fx, fy] = spot[face];
        const ox = fx * (FACE + GAP);
        const oy = fy * (FACE + GAP);
        const half = face === turned;
        return net[face].map((row, r) =>
          row.map((color, c) => (
            <rect
              key={`${face}${r}${c}`}
              x={ox + (half ? n - 1 - c : c) * cell + 0.35}
              y={oy + (half ? n - 1 - r : r) * cell + 0.35}
              width={cell - 0.7}
              height={cell - 0.7}
              rx={cell * 0.18}
              fill={`var(--c-${color})`}
              // Outlined so white reads on the light theme; on dark the line is the background.
              stroke="var(--sticker-line)"
              strokeWidth={0.5}
            />
          )),
        );
      })}
    </svg>
  );
}
