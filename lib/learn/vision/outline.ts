import type { Point } from "../draw";

/** What to draw over the cube in the picture: the side that faces the camera and its nine stickers. */
export type Outline = { edge: Point[]; cells: Point[][] };
