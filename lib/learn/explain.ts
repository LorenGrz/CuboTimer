import { LAST_LAYER, type Case } from "./cases";
import { edgeNote } from "./cross";
import {
  at,
  centerAt,
  COLOR_NAME,
  layerOf,
  letterAt,
  NORMAL,
  rotate,
  run,
  STICKERS,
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
  if (c.set === "cross") return c.name;
  if (c.set === "f2l") return `Pareja ${c.name}`;
  const g = GROUP_NAME[c.group] ?? c.group.replace("Patrón ", "");
  return `${g[0]!.toUpperCase()}${g.slice(1)} ${c.name}`;
}

const SHAPE: Record<string, string> = {
  "Nada orientado": "Punto porque arriba hay un solo amarillo, el del centro.",
  "Ninguna arista orientada":
    "Punto porque el centro no tiene ninguna arista amarilla al lado, y con esquinas porque eso es lo único amarillo que lo acompaña.",
  Cruz: "Cruz porque los amarillos de arriba son el centro y las cuatro aristas. Faltan las cuatro esquinas.",
  "Solo dos aristas por orientar":
    "Esquinas listas porque las cuatro ya están amarillas: solo faltan dos aristas.",
  "Solo algunas esquinas por orientar":
    "Cruz con esquinas porque ya está la cruz amarilla y además alguna esquina.",
  "Patrón T":
    "T porque los amarillos dibujan una T acostada: la línea del medio es el palo y un costado entero es el techo.",
  "Patrón cuadrado":
    "Cuadrado porque cuatro amarillos arman un cuadrado de 2x2 en un rincón.",
  "Patrón d y b":
    "d y b porque es un cuadrado de 2x2 con un amarillo más que asoma, como la panza y el palo de esas letras.",
  "Patrón W":
    "W porque los amarillos bajan en escalera de una esquina a la opuesta, como media W.",
  "Patrón I": "I porque los amarillos son una sola línea recta de tres.",
  "Patrón L chica":
    "L chica porque son tres amarillos en L: el centro y dos aristas vecinas.",
  "Patrón C": "C porque los cinco amarillos rodean un hueco, como una C.",
  "Patrón Z grande":
    "Z grande porque es la línea del medio con una esquina en cada punta, una para cada lado: usa todo el ancho.",
  "Patrón z chica":
    "z chica porque son cuatro amarillos en zigzag: dos, y al lado otros dos corridos un lugar. La Z grande tiene cinco.",
  "Patrón L grande":
    "L grande porque es la línea de tres con una esquina en la punta.",
  "Patrón cometa":
    "Cometa porque un cuadrado de 2x2 es la cabeza y la esquina suelta de enfrente es la cola.",
  "Patrón pez":
    "Pez porque la L del centro es el cuerpo y la esquina suelta del otro lado es la cola.",
  "Patrón Y":
    "Y porque dos esquinas son los brazos, y el centro con sus aristas el tallo.",
};

const PLL_SHAPE: Record<string, string> = {
  U: "U porque tres aristas pasan una al lugar de la otra dando la vuelta, y el cuarto costado queda quieto, como el fondo de la U.",
  H: "H porque cada arista se cambia con la de enfrente: las flechas van derecho de lado a lado.",
  Z: "Z porque cada arista se cambia con la de al lado: las dos flechas van en diagonal, como en una Z.",
  A: "A porque tres esquinas rotan en triángulo, como la punta de una A. Las aristas no se mueven.",
  E: "E porque las esquinas se cambian de a dos: las flechas son líneas paralelas, como los brazos de una E.",
  T: "T porque la flecha que cruza el medio y la del costado forman una T.",
  F: "F porque se cambian dos esquinas de un costado y dos aristas enfrentadas, y un costado entero queda armado, como el palo de la F.",
  J: "J porque lo que se mueve está todo junto: dos esquinas y dos aristas vecinas, como el gancho de una J.",
  R: "R porque, como en la J, se cambian dos esquinas y dos aristas vecinas, pero separadas entre sí.",
  V: "V porque se cambian dos esquinas en diagonal y dos aristas vecinas: las flechas se abren como una V.",
  Y: "Y porque una diagonal larga cambia dos esquinas y una corta, dos aristas vecinas.",
  N: "N porque la diagonal entre esquinas y la línea recta entre aristas son como los trazos de una N.",
  G: "G porque se mueven seis piezas a la vez: tres esquinas y tres aristas, cada grupo en ronda.",
};

/** Why a case has the name it has, and what its number is. */
export function whyName(c: Case): string {
  if (c.set === "f2l" || c.set === "cross") return "";
  const like = LAST_LAYER.filter(
    (o) =>
      o.set === c.set &&
      (c.set === "oll" ? o.group === c.group : o.name === c.name),
  );
  const shape = (c.set === "oll" ? SHAPE[c.group] : PLL_SHAPE[c.name]) ?? "";
  if (like.length === 1) return `Se llama ${shape}`;
  return c.set === "oll"
    ? `Se llama ${shape} El ${c.name} es solo su número en la lista: hay ${like.length} con esa forma y se distinguen por los costados.`
    : `Se llama ${shape} Hay ${like.length} parecidas: el número solo las distingue.`;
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

const TOWARDS: Record<Letter, string> = {
  U: "hacia arriba",
  D: "hacia abajo",
  F: "hacia adelante",
  B: "hacia atrás",
  R: "hacia la derecha",
  L: "hacia la izquierda",
};
/** Where the two pieces of the pair that goes between those sides are, and which way they look. */
function pairNote(start: Cube, [a, b]: readonly [Letter, Letter]): string {
  const [front, right] = [centerAt(start, a), centerAt(start, b)];
  const own = [front, right, centerAt(start, "D")];
  const cubies = STICKERS.map(({ p }) =>
    STICKERS.flatMap((o, i) => (o.p.join() === p.join() ? [i] : [])),
  );
  const find = (colors: readonly Letter[]) =>
    cubies.find(
      (list) =>
        list.length === colors.length &&
        list.every((i) => colors.includes(letterAt(start, i))),
    )!;
  const corner = find(own);
  const edge = find(own.slice(0, 2));
  const place = (i: number) => {
    const [x, y, z] = STICKERS[i]!.p;
    return [
      y === 1 ? "arriba" : y === -1 ? "abajo" : "en el medio",
      z === 1 ? "adelante" : z === -1 ? "atrás" : "",
      x === 1 ? "a la derecha" : x === -1 ? "a la izquierda" : "",
    ]
      .filter(Boolean)
      .join(" ");
  };
  const white = corner.find((i) => letterAt(start, i) === own[2])!;
  // On top, the colour that is seen from above is the one that says it all.
  const shown =
    edge.find((i) => STICKERS[i]!.f === "U") ??
    edge.find((i) => letterAt(start, i) === front)!;
  return `La esquina está ${place(white)}, con el blanco ${TOWARDS[STICKERS[white]!.f]}. La arista está ${place(shown)}, con el ${COLOR_NAME[letterAt(start, shown)]} ${TOWARDS[STICKERS[shown]!.f]}.`;
}

/** The sides each of the ways of a case is for, clockwise from above: see `Case.places`. */
const ROUND = ["F", "R", "B", "L"] as const;
export const PAIR_SIDES = ROUND.map(
  (f, k) => [f, ROUND[(k + 1) % 4]!] as const,
);
/** The colours of the edge or the pair a case is about, done on side `k`. */
export const colorsOf = (c: Case, start: Cube, k: number): Letter[] =>
  c.set === "cross"
    ? [centerAt(start, ROUND[k]!)]
    : c.set === "f2l"
      ? PAIR_SIDES[k]!.map((f) => centerAt(start, f))
      : [];

/** How to tell the case at a glance; of an edge or a pair, the one that goes on side `k`. */
export function recognize(c: Case, start: Cube, k = 0): string {
  if (c.set === "cross") return edgeNote(start, ROUND[k]!);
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
  if (c.set === "f2l") return pairNote(start, PAIR_SIDES[k]!);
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
  const yellow = centerAt(start, "U");
  const beside = (["F", "R", "B", "L"] as const).flatMap((f) => {
    const many = topRow(f).filter((i) => letterAt(start, i) === yellow).length;
    return many ? [`${many} ${SIDE_NAME[f].toLowerCase()}`] : [];
  });
  return `De la cruz amarilla, ${shape}; esquinas amarillas arriba: ${corners}. Amarillos en los costados: ${beside.join(", ")}.`;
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
    // This one has several equally short pictures; this is the one the video draws.
    const tie = k <= (c.id === "p21" ? 3 : 0);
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
