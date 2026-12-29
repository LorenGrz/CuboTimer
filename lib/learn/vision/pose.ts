import { STICKERS, type Vec } from "../cube";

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

/** Where the camera is: on the solver's side, or across from them (a webcam). */
export type View = "mine" | "facing";

/**
 * Which corner of the cube faces the camera, so any three sides can be in view: 0 to 3 are the corners of
 * the top, going round; 4 to 7 those of the bottom, for a camera that looks from below.
 */
export type Corner = number;
export const CORNERS: readonly Corner[] = [0, 1, 2, 3, 4, 5, 6, 7];
export const cornerOf = (view: View): Corner => (view === "mine" ? 0 : 2);
const below = (c: Corner) => c > 3;

/** Turns a direction of the solver's cube into the one the pose is about, where the corner in view is up, front and right. */
export function toCamera([x, y, z]: Vec, c: Corner): Vec {
  let [a, b] = [x, z];
  for (let k = 0; k < c % 4; k++) [a, b] = [-b, a];
  return below(c) ? [-a, -y, b] : [a, y, b];
}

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

const place = (p: Vec, n: Vec) => `${p.join()}/${n.join()}`;
const clean = (v: Vec) => v.map((x) => x || 0) as unknown as Vec;

/** For each corner, which of the solver's stickers is in each of the 27 places in view. */
const IN_VIEW = CORNERS.map((c) => {
  const by = new Map(
    STICKERS.map((s, i) => [
      place(clean(toCamera(s.p, c)), clean(toCamera(s.n, c))),
      i,
    ]),
  );
  return SEEN.map((i) => by.get(place(STICKERS[i]!.p, STICKERS[i]!.n))!);
});
export const seenIndex = (c: Corner): readonly number[] => IN_VIEW[c]!;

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

/**
 * Points just outside the outline of the cube, each beside a sticker of its border. If they have that
 * sticker's colour the cube in the picture is bigger than the pose: on a side of one colour nothing else
 * would tell.
 */
export const OUTSIDE: readonly { of: number; at: Vec }[] = SEEN.flatMap(
  (i, of) => {
    const { p, n } = STICKERS[i]!;
    return [0, 1, 2]
      .filter((a) => n[a] === 0 && p[a] === -1)
      .map((a) => ({
        of,
        at: p.map(
          (v, k) => v + n[k]! * 0.5 - (k === a ? 0.95 : 0),
        ) as unknown as Vec,
      }));
  },
);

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
export const limit = (p: Pose, height: number, c: Corner = 0): Pose => ({
  x: p.x,
  y: p.y,
  size: clamp(p.size, height * 0.055, height * 0.32),
  yaw: clamp(p.yaw, 0.1, 1.47),
  pitch: clamp(p.pitch, 0.12, 1.2),
  // Seen from below, the pose's top is at the bottom of the picture.
  roll: clamp(
    p.roll,
    ...((below(c) ? [Math.PI - 0.8, Math.PI + 0.8] : [-0.8, 0.8]) as [
      number,
      number,
    ]),
  ),
});

/** The cube in the middle, a corner towards the camera: for the fake camera of the tests. */
export const guidePose = (width: number, height: number): Pose => ({
  x: width / 2,
  y: height / 2,
  size: height * 0.16,
  yaw: Math.PI / 4,
  pitch: 0.55,
  roll: 0,
});

/** Ways to be turned that are tried when looking for the cube, close enough for the search to finish the job. */
const TILTS = [0.3, 0.75].flatMap((pitch) =>
  [0.35, 0.78, 1.2].map((yaw) => ({ yaw, pitch })),
);
export const TRIES = TILTS.map(({ yaw, pitch }) => {
  const pose = { x: 0, y: 0, size: 1, yaw, pitch, roll: 0 };
  const m = matrix(pose);
  return {
    yaw,
    pitch,
    weight: SIDE.map((s) => facing(m)[s]!),
    at: POINTS.map((l) => project(pose, m, ...l[0]!)),
    rim: OUTSIDE.map((o) => project(pose, m, ...o.at)),
  };
});
