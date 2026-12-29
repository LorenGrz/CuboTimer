import {
  layerOf,
  letterAt,
  STICKERS,
  type Cube,
  type Letter,
  type Vec,
} from "./cube";
import {
  matrix,
  project,
  toCamera,
  type Corner,
  type Pose,
} from "./vision/pose";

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

/** The visible stickers of a cube as polygons, far to near, with a layer part of the way round if it is turning. */
export function polygons(
  cube: Cube,
  pose: Pose,
  corner: Corner = 0,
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
      toCamera(moving && layer ? spin(v, layer.axis, angle) : v, corner);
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

/** Where the middle of the cube is in the picture, and where each of its axes goes, per cubie. */
export type Axes = { o: Point; x: Point; y: Point; z: Point };

export const onPicture = (a: Axes, [x, y, z]: Vec): Point => ({
  x: a.o.x + x * a.x.x + y * a.y.x + z * a.z.x,
  y: a.o.y + x * a.x.y + y * a.y.y + z * a.z.y,
});

/** The axes of a cube whose pose is known. */
export function axesOf(pose: Pose, corner: Corner): Axes {
  const m = matrix(pose);
  const at = (v: Vec) => project(pose, m, ...toCamera(v, corner));
  const o = at([0, 0, 0]);
  const axis = (v: Vec) => {
    const p = at(v);
    return { x: p.x - o.x, y: p.y - o.y };
  };
  return { o, x: axis([1, 0, 0]), y: axis([0, 1, 0]), z: axis([0, 0, 1]) };
}

/** Draws an arrow along some points; `size` is a cubie in pixels and `part` how much of it is drawn, to animate it. */
export function drawArrow(
  g: CanvasRenderingContext2D,
  points: readonly Point[],
  size: number,
  color: string,
  part = 1,
) {
  const n = Math.max(4, Math.round(points.length * part));
  const pts = points.slice(0, n);
  const w = size * 0.24;
  const end = pts.at(-1)!;
  const before = pts.at(-3)!;
  const a = Math.atan2(end.y - before.y, end.x - before.x);
  const path = () => {
    g.beginPath();
    for (const p of pts.slice(0, -1)) g.lineTo(p.x, p.y);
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
  g.strokeStyle = g.fillStyle = "rgba(0,0,0,0.85)";
  g.lineWidth = w * 1.8;
  path();
  head(2.3);
  g.strokeStyle = g.fillStyle = color;
  g.lineWidth = w;
  path();
  head(1.7);
}
