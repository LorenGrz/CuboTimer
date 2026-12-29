import { STICKERS, type Cube, type Vec } from "../cube";
import { axesOf, polygons, type Axes, type Point } from "../draw";
import type { Frame } from "./color";
import { vivid, type Found } from "./find";
import { matrix, toCamera, type Corner, type Pose } from "./pose";

/** What to draw over the cube in the picture: the side that faces the camera and its stickers. */
export type Outline = {
  edge: Point[];
  cells: Point[][];
  /** How it is held, once the cube is known. */
  axes?: Axes;
  /** The side that faces the camera most. */
  towards?: Vec;
};

/** The points of the outside, in order (Andrew's monotone chain). */
export function hull(points: readonly Point[]): Point[] {
  const list = points.toSorted((a, b) => a.x - b.x || a.y - b.y);
  const half = (from: readonly Point[]) => {
    const out: Point[] = [];
    for (const p of from) {
      while (out.length > 1) {
        const [a, b] = [out.at(-2)!, out.at(-1)!];
        if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(list), ...half(list.toReversed())];
}

/** The outline of the side that faces the camera most, of a cube whose pose is known. */
export function outlineOf(cube: Cube, pose: Pose, corner: Corner): Outline {
  const towards = seenFrom(pose, corner);
  const facing = (i: number) =>
    STICKERS[i]!.n.reduce((s, v, k) => s + v * towards[k]!, 0);
  const all = polygons(cube, pose, corner);
  const most = Math.max(...all.map((p) => facing(p.index)));
  const front = all.filter((p) => facing(p.index) > most - 1e-6);
  return {
    edge: hull(front.flatMap((p) => (p.color ? [] : p.pts))),
    cells: front.flatMap((p) => (p.color ? [p.pts] : [])),
    axes: axesOf(pose, corner),
    towards,
  };
}

/** Which way the camera is, in the axes of the cube. */
function seenFrom(pose: Pose, corner: Corner): Vec {
  const m = matrix(pose);
  const part = (v: Vec) => {
    const [x, y, z] = toCamera(v, corner);
    return m[6] * x + m[7] * y + m[8] * z;
  };
  return [part([1, 0, 0]), part([0, 1, 0]), part([0, 0, 1])];
}

const add = (p: Point, ...parts: readonly (readonly [number, Point])[]) =>
  parts.reduce((s, [k, v]) => ({ x: s.x + k * v.x, y: s.y + k * v.y }), p);

/**
 * Which way the cube goes back from the side in view, one sticker deep, in pixels. A side seen nearly straight
 * says too little of how it is tilted, so what is measured is how much of the next sides shows beyond its
 * edges: strong colours that go on from it.
 */
export function depthOf(
  { cells, right: u, down: v }: Found,
  img: Frame,
  before: Point | null,
): Point {
  const centre = cells[4]!.at;
  const beyond = (n: Point, t: Point, way: 1 | -1): number => {
    const each = [-1, 0, 1].map((k) => {
      let far = 0;
      for (let d = 0.1; d < 2.6 && d - far < 0.25; d += 0.07) {
        const { x, y } = add(centre, [way * (1.5 + d), n], [k, t]);
        const p = (Math.round(y) * img.width + Math.round(x)) * 4;
        const [r, g, b] = [img.data[p], img.data[p + 1], img.data[p + 2]];
        if (r !== undefined && g !== undefined && b !== undefined)
          if (vivid(r, g, b)) far = d;
      }
      return far;
    });
    return each.sort((a, b) => a - b)[1]!;
  };
  const along = (n: Point, t: Point): number => {
    const [a, b] = [beyond(n, t, 1), beyond(n, t, -1)];
    return (a > b ? a : -b) / 3;
  };
  const w = add({ x: 0, y: 0 }, [along(u, v), u], [along(v, u), v]);
  // A little at a time, so it does not shake.
  return before ? add(before, [0.3, w], [-0.3, before]) : w;
}

/** The outline of a side seen in the picture. */
export function outlineFrom({ cells, right: u, down: v }: Found): Outline {
  const square = (at: Point, h: number) =>
    (
      [
        [-h, -h],
        [h, -h],
        [h, h],
        [-h, h],
      ] as const
    ).map(([i, j]) => add(at, [i, u], [j, v]));
  return {
    edge: square(cells[4]!.at, 1.5),
    cells: cells.map(({ at }) => square(at, 0.43)),
  };
}
