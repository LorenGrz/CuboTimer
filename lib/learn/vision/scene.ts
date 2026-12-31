import { STICKERS, type Cube, type Letter, type Vec } from "../cube";
import { polygons, type Point, type Turning } from "../draw";
import type { Frame } from "./color";
import type { Corner, Pose } from "./pose";

/** A fake camera for the tests: draws a cube held in two hands, with noise, warm or cold light and a turn half done. */
export type Scene = {
  cube: Cube;
  pose: Pose;
  /** The corner in view. */
  corner: Corner;
  /** A layer on its way: the move and how much of it is done, 0 to 1. */
  turning?: Turning;
  /** Multiplies red, green and blue. */
  light?: Vec;
  noise?: number;
  hands?: boolean;
  /** Other shades of the six colours: no two cubes are printed the same. */
  palette?: Record<Letter, Vec>;
  /** Without the black frame between stickers. */
  stickerless?: boolean;
  /** A plain wall or a shirt of that colour behind, instead of the table. */
  behind?: Vec;
};

export const RGB: Record<Letter, Vec> = {
  U: [228, 210, 40],
  D: [225, 228, 230],
  F: [25, 75, 190],
  B: [20, 150, 75],
  R: [190, 25, 40],
  L: [245, 110, 30],
};

export function render(
  s: Scene,
  width: number,
  height: number,
  random: () => number,
): Frame {
  const data = new Uint8ClampedArray(width * height * 4);
  // A table with a gradient and some grain.
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const g = 0.8 + (0.35 * x) / width;
      const w = 10 * Math.sin(x / 9 + y / 31);
      const [r, gr, b] = s.behind ?? [165, 130, 95];
      put(data, (y * width + x) * 4, [(r + w) * g, (gr + w) * g, (b + w) * g]);
    }
  const polys = polygons(
    s.cube,
    s.pose,
    s.corner,
    s.turning,
    s.stickerless ? 0.485 : 0.42,
  );
  for (const p of polys) {
    const n = p.normal;
    // Each side catches the light its own way.
    const shade =
      0.72 + 0.28 * Math.max(0, n[1] * 0.8 + n[0] * 0.3 + n[2] * 0.5);
    if (p.color)
      fill(
        data,
        width,
        height,
        p.pts,
        (s.palette ?? RGB)[p.color].map((v) => v * shade),
      );
    else if (!s.stickerless) fill(data, width, height, p.pts, [18, 18, 20]);
  }
  // The rounded corners of the pieces leave a dark gap where four of them meet.
  if (s.stickerless)
    for (const p of polys) {
      if (
        !p.color ||
        STICKERS[p.index]!.p.some((v, k) => !STICKERS[p.index]!.n[k] && v)
      )
        continue;
      const [a, b, c] = [p.pts[0]!, p.pts[1]!, p.pts[2]!];
      const r = Math.hypot(b.x - a.x, b.y - a.y) * 0.13;
      for (const q of p.pts) {
        // Out from the middle of the centre piece to its corner.
        const mid = { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 };
        const at = {
          x: q.x + (q.x - mid.x) * 0.03,
          y: q.y + (q.y - mid.y) * 0.03,
        };
        fill(
          data,
          width,
          height,
          [
            { x: at.x - r, y: at.y },
            { x: at.x, y: at.y - r },
            { x: at.x + r, y: at.y },
            { x: at.x, y: at.y + r },
          ],
          [30, 20, 22],
        );
      }
    }
  if (s.hands !== false) hands(data, width, height, s.pose);
  const light = s.light ?? [1, 1, 1];
  const noise = s.noise ?? 8;
  for (let i = 0; i < data.length; i += 4)
    for (let c = 0; c < 3; c++)
      data[i + c] = data[i + c]! * light[c]! + (random() - 0.5) * 2 * noise;
  return { data, width, height };
}

function put(data: Uint8ClampedArray, i: number, rgb: readonly number[]) {
  data[i] = rgb[0]!;
  data[i + 1] = rgb[1]!;
  data[i + 2] = rgb[2]!;
  data[i + 3] = 255;
}

function fill(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  pts: readonly Point[],
  rgb: readonly number[],
) {
  const xs = pts.map((q) => q.x);
  const ys = pts.map((q) => q.y);
  const [x0, x1] = [
    Math.max(0, Math.floor(Math.min(...xs))),
    Math.min(width - 1, Math.ceil(Math.max(...xs))),
  ];
  const [y0, y1] = [
    Math.max(0, Math.floor(Math.min(...ys))),
    Math.min(height - 1, Math.ceil(Math.max(...ys))),
  ];
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      let pos = 0;
      let neg = 0;
      pts.forEach((a, k) => {
        const b = pts[(k + 1) % pts.length]!;
        const c = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
        if (c > 0) pos++;
        else if (c < 0) neg++;
      });
      if (!pos || !neg) put(data, (y * width + x) * 4, rgb);
    }
}

/** Two thumbs over the lower corners and fingers behind, skin coloured. */
function hands(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  p: Pose,
) {
  const u = p.size;
  const blobs = [
    [-2.1, 0.9, 0.95, 0.5],
    [2.1, 0.9, 0.95, 0.5],
    [-3, 1.8, 1.4, 1.3],
    [3, 1.8, 1.4, 1.3],
  ] as const;
  for (const [bx, by, rx, ry] of blobs)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const dx = (x - p.x) / u - bx;
        const dy = (y - p.y) / u - by;
        const d = (dx / rx) ** 2 + (dy / ry) ** 2;
        if (d < 1)
          put(data, (y * width + x) * 4, [
            212 - 30 * d,
            158 - 30 * d,
            130 - 28 * d,
          ]);
      }
}
