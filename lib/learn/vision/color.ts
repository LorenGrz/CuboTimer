import type { Letter } from "../cube";

/** An image as canvas gives it: RGBA, row by row. */
export type Frame = {
  data: Uint8ClampedArray;
  width: number;
  height: number;
};

export type Lab = readonly [number, number, number];
export type Refs = Record<Letter, Lab>;

const linear = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

/**
 * sRGB to CIE Lab with the two colour axes divided by lightness, so the same sticker in the shade keeps
 * its place: only the first number (lightness) changes with the amount of light.
 */
export function toLab(r: number, g: number, b: number): Lab {
  const R = linear(r);
  const G = linear(g);
  const B = linear(b);
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  const k = 0.66 / Math.max(y, 0.2);
  return [116 * y - 16, 500 * (x - y) * k, 200 * (y - z) * k];
}

/** Typical stickers under room light; the tracker moves them towards the cube it sees. */
export const DEFAULT_REFS: Refs = {
  U: toLab(222, 205, 45),
  D: toLab(215, 218, 220),
  F: toLab(35, 85, 185),
  B: toLab(35, 155, 80),
  R: toLab(185, 35, 45),
  L: toLab(235, 115, 40),
};

/**
 * The blues cubes are made of, from navy to sky blue: no other colour changes so much from one to another.
 * A sky blue looks more like white than like navy, so it has to be known as a blue of its own.
 */
export const BLUES: readonly Lab[] = [
  DEFAULT_REFS.F,
  toLab(30, 120, 190),
  toLab(45, 160, 200),
  toLab(25, 80, 97),
  toLab(27, 91, 94),
  toLab(67, 145, 142),
];

// Light changes brightness much more than hue, so brightness counts less.
const LIGHT = 0.35;

export const distance2 = (a: Lab, b: Lab): number =>
  (LIGHT * (a[0] - b[0])) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** Each colour as it comes: bright, and pale or dim as in a cube without stickers in a room with little light. */
const FAMILY: Record<Letter, readonly Lab[]> = {
  U: [DEFAULT_REFS.U, toLab(145, 121, 36), toLab(150, 150, 30)],
  D: [DEFAULT_REFS.D, toLab(116, 112, 117), toLab(150, 145, 130)],
  F: BLUES,
  B: [DEFAULT_REFS.B, toLab(61, 98, 72), toLab(90, 150, 95)],
  R: [DEFAULT_REFS.R, toLab(97, 32, 46)],
  L: [DEFAULT_REFS.L, toLab(134, 70, 49), toLab(170, 95, 60)],
};

/** How far a colour is from a sticker of a cube not known yet, whichever its shade is. */
export const usual2 = (lab: Lab, l: Letter): number =>
  Math.min(...FAMILY[l].map((ref) => distance2(lab, ref)));

export const SIGMA = 16;
/** A pixel that is no sticker (a finger, the table) costs this much for every colour, never more. */
export const MISS = Math.log(0.03);

/** The picture the other way round. */
export function reflect({ data, width, height }: Frame): Frame {
  const to = new Uint32Array(
    new Uint8ClampedArray(data).buffer,
    0,
    width * height,
  );
  for (let y = 0; y < height; y++)
    to.subarray(y * width, (y + 1) * width).reverse();
  return { data: new Uint8ClampedArray(to.buffer), width, height };
}
