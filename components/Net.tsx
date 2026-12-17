import type { Face, Net as NetT } from "@/lib/cube";

// Where each face sits in the unfolded cross, in face units: U on top of F, L F R B in a row, D under F.
const SPOT: Record<Face, [number, number]> = {
  U: [1, 0],
  L: [0, 1],
  F: [1, 1],
  R: [2, 1],
  B: [3, 1],
  D: [1, 2],
};

const FACE = 30; // viewBox units per face
const GAP = 2;

/** The scrambled cube unfolded in a cross, WCA colours, one SVG. */
export function Net({
  net,
  label = "Caras del cubo mezclado",
  className = "",
}: {
  net: NetT;
  label?: string;
  className?: string;
}) {
  const n = net.U.length;
  const cell = FACE / n;
  return (
    <svg
      viewBox={`0 0 ${4 * FACE + 3 * GAP} ${3 * FACE + 2 * GAP}`}
      className={className}
      role="img"
      aria-label={label}
    >
      {(Object.keys(SPOT) as Face[]).map((face) => {
        const [fx, fy] = SPOT[face];
        const ox = fx * (FACE + GAP);
        const oy = fy * (FACE + GAP);
        return net[face].map((row, r) =>
          row.map((color, c) => (
            <rect
              key={`${face}${r}${c}`}
              x={ox + c * cell + 0.35}
              y={oy + r * cell + 0.35}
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
