import { LAST_LAYER, type Case } from "./cases";
import {
  at,
  centerAt,
  layerOf,
  letterAt,
  NORMAL,
  rotate,
  run,
  type Cube,
  type Letter,
  type Vec,
} from "./cube";

const TURNS: Record<string, readonly [string, string, string]> = {
  // what turns, where a quarter goes, where a prime goes
  R: ["la cara derecha", "hacia arriba", "hacia abajo"],
  L: ["la cara izquierda", "hacia abajo", "hacia arriba"],
  U: ["la capa de arriba", "hacia la izquierda", "hacia la derecha"],
  D: ["la capa de abajo", "hacia la derecha", "hacia la izquierda"],
  F: ["la cara de frente", "como el reloj", "contra el reloj"],
  B: [
    "la cara de atrás",
    "contra el reloj, vista desde adelante",
    "como el reloj, vista desde adelante",
  ],
  M: ["la capa del medio", "hacia abajo", "hacia arriba"],
  E: ["la capa del medio acostada", "hacia la derecha", "hacia la izquierda"],
  S: ["la capa entre frente y atrás", "como el reloj", "contra el reloj"],
  r: ["las dos capas de la derecha", "hacia arriba", "hacia abajo"],
  l: ["las dos capas de la izquierda", "hacia abajo", "hacia arriba"],
  u: ["las dos capas de arriba", "hacia la izquierda", "hacia la derecha"],
  d: ["las dos capas de abajo", "hacia la derecha", "hacia la izquierda"],
  f: ["las dos capas de adelante", "como el reloj", "contra el reloj"],
  b: ["las dos capas de atrás", "contra el reloj", "como el reloj"],
  x: ["todo el cubo", "hacia arriba, como R", "hacia abajo"],
  y: [
    "todo el cubo",
    "hacia la izquierda, como U",
    "hacia la derecha, como U'",
  ],
  z: ["todo el cubo", "como el reloj, igual que F", "contra el reloj"],
};

/** A move in words: "la cara derecha, hacia arriba". */
export function explainMove(token: string): string {
  const [what, quarter, prime] = TURNS[token[0]!]!;
  if (token.endsWith("2")) return `${what}, media vuelta`;
  return `${what}, ${token.endsWith("'") ? prime : quarter}`;
}

/** The arc a move draws in the air round its layers, in cubies: where to push and which way. */
export function arc(
  token: string,
  /** Which way the camera is, from the middle of the cube. */
  towards: Vec = [1, 1.1, 1.2],
  steps = 14,
): Vec[] {
  const { axis, layers, quarters } = layerOf(token);
  const sum = layers.reduce((a, b) => a + b, 0);
  const level = Math.sign(sum) * 1.05;
  const sweep = quarters === 2 ? 2.4 : quarters === 3 ? -1.2 : 1.2;
  const point = (a: number): Vec => {
    const [c, s] = [Math.cos(a) * 2, Math.sin(a) * 2];
    // Growing angles are clockwise seen from the positive end, as in `rotate`.
    if (axis === 0) return [level, s, c];
    if (axis === 1) return [c, level, s];
    return [s, c, level];
  };
  // Round the edge, or across the side, that points most to the camera.
  const near = (a: number) =>
    point(a).reduce((sum, v, k) => sum + v * towards[k]!, 0);
  const middle = [0, 1, 2, 3, 4, 5, 6, 7]
    .map((q) => (q * Math.PI) / 4)
    .reduce((a, b) => (near(b) > near(a) + 1e-6 ? b : a));
  return Array.from({ length: steps + 1 }, (_, i) =>
    point(middle + (i / steps - 0.5) * sweep),
  );
}

const GROUP_NAME: Record<string, string> = {
  "Nada orientado": "Punto",
  "Ninguna arista orientada": "Punto con esquinas",
  "Solo dos aristas por orientar": "Esquinas listas",
  "Solo algunas esquinas por orientar": "Cruz con esquinas",
};

/** What a case is called on screen: its shape and number, or the letter of the permutation. */
export function caseName(c: Case): string {
  if (c.set === "pll") {
    const same = LAST_LAYER.filter((o) => o.set === "pll" && o.name === c.name);
    return same.length === 1 ? c.name : `${c.name} ${same.indexOf(c) + 1}`;
  }
  if (c.set === "f2l") return `Pareja ${c.name}`;
  const g = GROUP_NAME[c.group] ?? c.group.replace("Patrón ", "");
  return `${g[0]!.toUpperCase()}${g.slice(1)} ${c.name}`;
}

const SIDES = ["B", "R", "F", "L"] as const;
/** The three top stickers of a side, left to right (B, F) or back to front (R, L) seen from above. */
export const topRow = (f: (typeof SIDES)[number]): number[] =>
  [-1, 0, 1].map((v) =>
    at(NORMAL[f][0] ? [NORMAL[f][0], 1, v] : [v, 1, NORMAL[f][2]], f),
  );

const SIDE_NAME = {
  F: "Al frente",
  R: "A la derecha",
  B: "Atrás",
  L: "A la izquierda",
};

/** How to tell the case at a glance. */
export function recognize(c: Case, start: Cube): string {
  if (c.set === "pll")
    return `${(["F", "R", "B", "L"] as const)
      .map((f) => {
        const [x, y, z] = topRow(f).map((i) => letterAt(start, i));
        const what =
          x === y && y === z
            ? "barra completa"
            : x === z
              ? "faros, las dos esquinas iguales"
              : x === y || y === z
                ? "un bloque de dos"
                : "tres colores distintos";
        return `${SIDE_NAME[f]}, ${what}`;
      })
      .join(". ")}.`;
  if (c.set === "f2l") return c.group + ".";
  const up = (x: number, z: number) =>
    letterAt(start, at([x, 1, z], "U")) === centerAt(start, "U");
  const edges = [up(0, -1), up(1, 0), up(0, 1), up(-1, 0)];
  const n = edges.filter(Boolean).length;
  const corners = [up(-1, -1), up(1, -1), up(1, 1), up(-1, 1)].filter(
    Boolean,
  ).length;
  const shape =
    n === 4
      ? "ya está la cruz amarilla"
      : n === 0
        ? "solo el centro, sin aristas"
        : edges[0] === edges[2]
          ? "una línea"
          : "una L";
  return `De la cruz amarilla, ${shape}. Esquinas amarillas arriba: ${corners}. Los amarillos de los costados terminan de decir cuál es.`;
}

type Top = readonly [from: Vec, to: Vec];
/** Where each piece of the top goes in a PLL, for the arrows: with the turn of U that leaves most pieces still. */
export function pllMoves(c: Case, start: Cube): Top[] {
  let best: Top[] | null = null;
  const sides = SIDES;
  const homeSide = (color: Letter) =>
    sides.find((f) => centerAt(start, f) === color)!;
  for (let k = 0; k < 4; k++) {
    const list: Top[] = [];
    for (const x of [-1, 0, 1])
      for (const z of [-1, 0, 1]) {
        if (!x && !z) continue;
        const p: Vec = [x, 1, z];
        const to = [0, 1, 0];
        for (const f of sides) {
          const n = NORMAL[f];
          if (x * n[0] + z * n[2] !== 1) continue;
          const h = NORMAL[homeSide(letterAt(start, at(p, f)))];
          to[0]! += h[0];
          to[2]! += h[2];
        }
        const end = rotate(to as unknown as Vec, 1, k);
        if (end.join() !== p.join()) list.push([p, end]);
      }
    // These two have several equally short pictures; these are the ones the video draws.
    const tie = k <= ({ p8: 2, p21: 3 }[c.id] ?? 0);
    if (
      !best ||
      list.length < best.length ||
      (tie && list.length === best.length)
    )
      best = list;
  }
  return best!;
}

/** The cube after each move, the start first. */
export const states = (start: Cube, moves: readonly string[]): Cube[] =>
  moves.reduce<Cube[]>((l, m) => [...l, run(l.at(-1)!, [m])], [start]);
