import { perm, STICKERS, type Vec } from "../cube";

/** Where the cube is in the picture: its centre and size in pixels, and how it is turned, in radians. */
export type Pose = {
  x: number;
  y: number;
  /** Pixels per cubie at the cube's centre. */
  size: number;
  yaw: number;
  pitch: number;
  roll: number;
};

/** Which three sides the camera sees: the solver's own view, or from the other side of the cube (a webcam). */
export type View = "mine" | "facing";

// Perspective: how much a cubie nearer to the camera grows (a cube at about 40 cm).
const DEPTH = 0.05;

type Mat = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

/** Rows: right on the picture, up on the picture, towards the camera. */
export function matrix(p: Pose): Mat {
  const [cy, sy] = [Math.cos(p.yaw), Math.sin(p.yaw)];
  const [cx, sx] = [Math.cos(p.pitch), Math.sin(p.pitch)];
  const [cz, sz] = [Math.cos(p.roll), Math.sin(p.roll)];
  // Yaw brings the right side into view, pitch tips the top towards the camera, roll turns the picture.
  const right: Vec = [cy, 0, -sy];
  const up: Vec = [-sx * sy, cx, -sx * cy];
  const near: Vec = [cx * sy, sx, cx * cy];
  return [
    cz * right[0] - sz * up[0],
    cz * right[1] - sz * up[1],
    cz * right[2] - sz * up[2],
    sz * right[0] + cz * up[0],
    sz * right[1] + cz * up[1],
    sz * right[2] + cz * up[2],
    near[0],
    near[1],
    near[2],
  ];
}

export function project(p: Pose, m: Mat, x: number, y: number, z: number) {
  const near = m[6] * x + m[7] * y + m[8] * z;
  const k = p.size / (1 - near * DEPTH);
  return {
    x: p.x + k * (m[0] * x + m[1] * y + m[2] * z),
    y: p.y - k * (m[3] * x + m[4] * y + m[5] * z),
  };
}

/** The 27 stickers of the U, F and R sides, as positions of the solver's cube seen from the camera. */
export const SEEN = STICKERS.flatMap((s, i) =>
  "UFR".includes(s.f) ? [i] : [],
);

/** From the other side the camera's front is the solver's back: the same picture, half a turn round. */
const HALF = perm("y2");
export const seenIndex = (view: View): number[] =>
  view === "mine" ? [...SEEN] : SEEN.map((i) => HALF[i]!);

const SPREAD = 0.27;

/** Five points inside each seen sticker, away from its edges: [x, y, z] in cubies. */
export const POINTS: readonly (readonly Vec[])[] = SEEN.map((i) => {
  const { p, n } = STICKERS[i]!;
  const axes = [0, 1, 2].filter((a) => n[a] === 0);
  return (
    [
      [0, 0],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const
  ).map(([a, b]): Vec => {
    const q = [p[0] + n[0] * 0.5, p[1] + n[1] * 0.5, p[2] + n[2] * 0.5];
    q[axes[0]!]! += a * SPREAD;
    q[axes[1]!]! += b * SPREAD;
    return q as unknown as Vec;
  });
});

/** Which side each seen sticker is on: 0 up, 1 right, 2 front (the rows of `matrix` that face the camera). */
export const SIDE = SEEN.map((i) => {
  const { n } = STICKERS[i]!;
  return n[1] ? 1 : n[0] ? 0 : 2;
});

/** How much each side counts: a side seen almost edge-on is just noise. */
export const facing = (m: Mat): [number, number, number] =>
  [m[6], m[7], m[8]].map((c) =>
    Math.max(0, Math.min(1, (c - 0.12) / 0.25)),
  ) as [number, number, number];

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));

/** Keeps the pose in the range where the same three sides are in view. */
export const limit = (p: Pose, height: number): Pose => ({
  x: p.x,
  y: p.y,
  size: clamp(p.size, height * 0.06, height * 0.32),
  yaw: clamp(p.yaw, 0.1, 1.47),
  pitch: clamp(p.pitch, 0.12, 1.2),
  roll: clamp(p.roll, -0.7, 0.7),
});

/** Where the guide asks to hold the cube: in the middle, a corner towards the camera. */
export const guidePose = (width: number, height: number): Pose => ({
  x: width / 2,
  y: height / 2,
  size: height * 0.16,
  yaw: Math.PI / 4,
  pitch: 0.55,
  roll: 0,
});
