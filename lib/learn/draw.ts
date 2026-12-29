import {
  layerOf,
  letterAt,
  STICKERS,
  type Cube,
  type Letter,
  type Vec,
} from "./cube";
import { matrix, project, type Pose, type View } from "./vision/pose";

export type Turning = { move: string; t: number };
export type Point = { x: number; y: number };
export type Poly = {
  pts: Point[];
  /** The sticker's colour, or null for the plastic round it. */
  color: Letter | null;
  /** The position of the sticker, to draw some of them differently. */
  index: number;
  /** Where it faces, for the light. */
  normal: Vec;
  depth: number;
};

/** Turns a vector clockwise seen from the positive end of the axis, as `rotate` does by quarters. */
function spin(v: Vec, axis: 0 | 1 | 2, angle: number): Vec {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const [x, y, z] = v;
  if (axis === 0) return [x, y * c + z * s, z * c - y * s];
  if (axis === 1) return [x * c - z * s, y, z * c + x * s];
  return [x * c + y * s, y * c - x * s, z];
}

const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;

/** From the other side of the cube, its front is the camera's back. */
export const seenFrom = (v: Vec, view: View): Vec =>
  view === "facing" ? [-v[0], v[1], -v[2]] : v;

/** The visible stickers of a cube as polygons, far to near, with a layer part of the way round if it is turning. */
export function polygons(
  cube: Cube,
  pose: Pose,
  view: View = "mine",
  turning?: Turning,
  sticker = 0.43,
): Poly[] {
  const m = matrix(pose);
  const layer = turning && layerOf(turning.move);
  const quarters = layer ? (layer.quarters === 3 ? -1 : layer.quarters) : 0;
  const angle = turning ? (quarters * turning.t * Math.PI) / 2 : 0;
  const out: Poly[] = [];
  STICKERS.forEach((s, index) => {
    const moving = layer?.layers.includes(s.p[layer.axis]);
    const place = (v: Vec) =>
      seenFrom(moving && layer ? spin(v, layer.axis, angle) : v, view);
    const normal = place(s.n);
    const near = (v: Vec) => m[6] * v[0] + m[7] * v[1] + m[8] * v[2];
    if (near(normal) <= 0.01) return;
    const [i, j] = [0, 1, 2].filter((a) => s.n[a] === 0) as [number, number];
    const quad = (h: number): Point[] =>
      CORNERS.map(([a, b]) => {
        const q = s.p.map((v, k) => v + s.n[k]! * 0.5);
        q[i]! += a * h;
        q[j]! += b * h;
        const [x, y, z] = place(q as unknown as Vec);
        return project(pose, m, x, y, z);
      });
    const depth = near(place(s.p));
    out.push(
      { pts: quad(0.503), color: null, index, normal, depth },
      {
        pts: quad(sticker),
        color: letterAt(cube, index),
        index,
        normal,
        depth: depth + 1e-3,
      },
    );
  });
  return out.sort((a, b) => a.depth - b.depth);
}

/** Draws an arrow along points in space. */
export function drawArrow(
  g: CanvasRenderingContext2D,
  points: readonly Vec[],
  pose: Pose,
  view: View,
  color: string,
) {
  const m = matrix(pose);
  const pts = points.map((p) => {
    const [x, y, z] = seenFrom(p, view);
    return project(pose, m, x, y, z);
  });
  const w = pose.size * 0.2;
  const end = pts.at(-1)!;
  const before = pts.at(-3)!;
  const a = Math.atan2(end.y - before.y, end.x - before.x);
  const path = () => {
    g.beginPath();
    pts.slice(0, -1).forEach((p, i) => {
      if (i) g.lineTo(p.x, p.y);
      else g.moveTo(p.x, p.y);
    });
    g.stroke();
  };
  const head = (k: number) => {
    g.beginPath();
    g.moveTo(end.x + Math.cos(a) * w * k, end.y + Math.sin(a) * w * k);
    for (const side of [2.4, -2.4])
      g.lineTo(
        end.x + Math.cos(a + side) * w * k * 1.3,
        end.y + Math.sin(a + side) * w * k * 1.3,
      );
    g.fill();
  };
  g.lineCap = "round";
  g.lineJoin = "round";
  // Dark under light, so it reads over any sticker.
  g.strokeStyle = g.fillStyle = "rgba(0,0,0,0.75)";
  g.lineWidth = w * 1.7;
  path();
  head(2.1);
  g.strokeStyle = g.fillStyle = color;
  g.lineWidth = w;
  path();
  head(1.6);
}
