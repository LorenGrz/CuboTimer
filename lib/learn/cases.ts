import { HELD, invert, run, SOLVED, tokens, type Cube } from "./cube";

export type CaseSet = "cross" | "f2l" | "oll" | "pll";
export type Case = {
  id: string;
  set: CaseSet;
  /** The place of an edge of the cross, the number of an OLL or an F2L case, the letter of a PLL. */
  name: string;
  group: string;
  alg: string;
  /**
   * The algorithm for each side of the cube without turning it round, clockwise from above: of an edge of the cross
   * from the front one, of a pair from the front right one.
   */
  places?: readonly string[];
  /** Second of the reference video where the case starts. */
  video?: number;
};

export const VIDEO = "https://www.youtube.com/watch?v=d_hR8pn67wA";

type Row = [string, "oll" | "pll", string, string, string, number];

/**
 * The 57 OLL and 21 PLL as taught in Cuby's "Fridrich completo", with its numbers and algorithms.
 * The G and the J (p8 to p13) are the usual ones without turning the whole cube: where the case is drawn is
 * how it is held, so no algorithm has an x, y or z. OLL 40 fixes a typo on screen (its first r has no prime); solve.test.ts checks that each one works.
 */
const ROWS: readonly Row[] = [
  ["p1", "pll", "U", "Solo aristas", "R' U R' U' R' U' R' U R U R2", 2744],
  ["p2", "pll", "U", "Solo aristas", "R2 U' R' U' R U R U R U' R", 2769],
  ["p3", "pll", "H", "Solo aristas", "M2 U M2 U2 M2 U M2", 2792],
  [
    "p4",
    "pll",
    "Z",
    "Solo aristas",
    "U R' U' R U' R U R U' R' U R U R2 U' R' U",
    2816,
  ],
  ["p5", "pll", "A", "Solo esquinas", "R2 B2 R F R' B2 R F' R", 2864],
  ["p6", "pll", "A", "Solo esquinas", "R' F R' B2 R F' R' B2 R2", 2894],
  [
    "p7",
    "pll",
    "E",
    "Solo esquinas",
    "R' U L' D2 L U' R L' U R' D2 R U' L",
    2928,
  ],
  [
    "p8",
    "pll",
    "G",
    "3 esquinas y 3 aristas",
    "R2 U R' U R' U' R U' R2 U' D R' U R D'",
    3078,
  ],
  [
    "p9",
    "pll",
    "G",
    "3 esquinas y 3 aristas",
    "R' U' R U D' R2 U R' U R U' R U' R2 D",
    3117,
  ],
  [
    "p10",
    "pll",
    "G",
    "3 esquinas y 3 aristas",
    "R2 U' R U' R U R' U R2 U D' R U' R' D",
    3173,
  ],
  [
    "p11",
    "pll",
    "G",
    "3 esquinas y 3 aristas",
    "R U R' U' D R2 U' R U' R' U R' U R2 D'",
    3257,
  ],
  [
    "p12",
    "pll",
    "J",
    "2 aristas y 2 esquinas contiguas",
    "R' U L' U2 R U' R' U2 R L",
    3340,
  ],
  [
    "p13",
    "pll",
    "J",
    "2 aristas y 2 esquinas contiguas",
    "L U' R U2 L' U L U2 R' L'",
    3360,
  ],
  [
    "p14",
    "pll",
    "R",
    "2 aristas y 2 esquinas contiguas",
    "U' R' U2 R U2 R' F R U R' U' R' F' R2",
    3392,
  ],
  [
    "p15",
    "pll",
    "R",
    "2 aristas y 2 esquinas contiguas",
    "U R U2 R' U2 R B' R' U' R U R B R2",
    3431,
  ],
  [
    "p16",
    "pll",
    "T",
    "Esquinas contiguas, aristas opuestas",
    "R U R' U' R' F R2 U' R' U' R U R' F'",
    3480,
  ],
  [
    "p17",
    "pll",
    "F",
    "Esquinas contiguas, aristas opuestas",
    "R' U R U' R2 F' U' F U R F R' F' R2 U'",
    3523,
  ],
  [
    "p18",
    "pll",
    "Y",
    "Esquinas opuestas, aristas contiguas",
    "F2 D R2 U R2 D' R' U' R F2 R' U R",
    3582,
  ],
  [
    "p19",
    "pll",
    "V",
    "Esquinas opuestas, aristas contiguas",
    "R' U R' U' B' R' B2 U' B' U B' R B R",
    3638,
  ],
  [
    "p20",
    "pll",
    "N",
    "Esquinas y aristas opuestas",
    "L' U R' U2 L U' R L' U R' U2 L U' R",
    3702,
  ],
  [
    "p21",
    "pll",
    "N",
    "Esquinas y aristas opuestas",
    "R U' L U2 R' U L' R U' L U2 R' U L'",
    3726,
  ],
  ["o1", "oll", "1", "Nada orientado", "R U B' R B R2 U' R' F R F'", 1077],
  ["o2", "oll", "2", "Nada orientado", "F R' F' R U2 F R' F' R2 U2 R'", 1101],
  [
    "o3",
    "oll",
    "3",
    "Ninguna arista orientada",
    "r' R U' r U2 r' U' R U' R2 r",
    1139,
  ],
  [
    "o4",
    "oll",
    "4",
    "Ninguna arista orientada",
    "r' R2 U R' U r U2 r' U r R'",
    1161,
  ],
  [
    "o5",
    "oll",
    "5",
    "Ninguna arista orientada",
    "R U R' U R' F R F' U2 R' F R F'",
    1190,
  ],
  [
    "o6",
    "oll",
    "6",
    "Ninguna arista orientada",
    "r U R' U R U2 r2 U' R U' R' U2 r",
    1216,
  ],
  [
    "o7",
    "oll",
    "7",
    "Ninguna arista orientada",
    "r' R U R U R' U' r R2 F R F'",
    1244,
  ],
  [
    "o8",
    "oll",
    "8",
    "Ninguna arista orientada",
    "M U M F R' F' M2 F R F' U'",
    1268,
  ],
  ["o9", "oll", "9", "Cruz", "R U2 R2 U' R2 U' R2 U2 R", 1307],
  ["o10", "oll", "10", "Cruz", "R U R' U R U' R' U R U2 R'", 1322],
  [
    "o11",
    "oll",
    "11",
    "Solo dos aristas por orientar",
    "M U M' U2 M U M'",
    1355,
  ],
  [
    "o12",
    "oll",
    "12",
    "Solo dos aristas por orientar",
    "R U R' U' r R' U R U' r'",
    1369,
  ],
  [
    "o13",
    "oll",
    "13",
    "Solo algunas esquinas por orientar",
    "R2 D' R U2 R' D R U2 R",
    1402,
  ],
  [
    "o14",
    "oll",
    "14",
    "Solo algunas esquinas por orientar",
    "r U R' U' r' F R F'",
    1427,
  ],
  [
    "o15",
    "oll",
    "15",
    "Solo algunas esquinas por orientar",
    "R' F' L' F R F' L F",
    1447,
  ],
  [
    "o16",
    "oll",
    "16",
    "Solo algunas esquinas por orientar",
    "R' U2 R U R' U R",
    1477,
  ],
  [
    "o17",
    "oll",
    "17",
    "Solo algunas esquinas por orientar",
    "R U2 R' U' R U' R'",
    1508,
  ],
  ["o18", "oll", "18", "Patrón T", "F R U R' U' F'", 1540],
  ["o19", "oll", "19", "Patrón T", "R' U' R U R B' R' B", 1549],
  ["o20", "oll", "20", "Patrón cuadrado", "r' U2 R U R' U r", 1581],
  ["o21", "oll", "21", "Patrón cuadrado", "r U2 R' U' R U' r'", 1595],
  ["o22", "oll", "22", "Patrón d y b", "f R U R' U' f'", 1631],
  ["o23", "oll", "23", "Patrón d y b", "F U R' U' F' U F R F'", 1644],
  ["o24", "oll", "24", "Patrón d y b", "f' L' U' L U f", 1666],
  ["o25", "oll", "25", "Patrón d y b", "R' U' F U R U' R' F' R", 1685],
  ["o26", "oll", "26", "Patrón W", "R U R' U R U' R' U' R' F R F'", 1715],
  ["o27", "oll", "27", "Patrón W", "R' U' R U' R' U R U R B' R' B", 1733],
  ["o28", "oll", "28", "Patrón I", "F R U R' U' R F' r U R' U' r'", 1768],
  ["o29", "oll", "29", "Patrón I", "R U2 R2 U' R U' R' U2 F R F'", 1803],
  ["o30", "oll", "30", "Patrón I", "F U R U' R' U R U' R' F'", 1826],
  ["o31", "oll", "31", "Patrón I", "R' U' R U' R' U F' U F R", 1860],
  ["o32", "oll", "32", "Patrón L chica", "r U R' U R U' R' U R U2 r'", 1919],
  ["o33", "oll", "33", "Patrón L chica", "r' U' R U' R' U R U' R' U2 r", 1937],
  ["o34", "oll", "34", "Patrón L chica", "r' U r2 U' r2 U' r2 U r'", 1962],
  ["o35", "oll", "35", "Patrón L chica", "r U' r2 U r2 U r2 U' r", 2005],
  ["o36", "oll", "36", "Patrón L chica", "F R U R' U' R U R' U' F'", 2024],
  ["o37", "oll", "37", "Patrón L chica", "F' L' U' L U L' U' L U F", 2071],
  ["o38", "oll", "38", "Patrón C", "R U R B' R' B U' R'", 2100],
  ["o39", "oll", "39", "Patrón C", "R' U' R U F R B' R' F' B", 2113],
  ["o40", "oll", "40", "Patrón Z grande", "r U' r' U' L U F U' L'", 2173],
  ["o41", "oll", "41", "Patrón Z grande", "R' F R U R' U' F' U R", 2193],
  ["o42", "oll", "42", "Patrón z chica", "r U R' U R U2 r'", 2256],
  ["o43", "oll", "43", "Patrón z chica", "r R2 U' R U' R' U2 R U' R r'", 2270],
  ["o44", "oll", "44", "Patrón z chica", "r' U' R U' R' U2 r", 2294],
  ["o45", "oll", "45", "Patrón z chica", "r' R2 U R' U R U2 R' U R' r", 2329],
  ["o46", "oll", "46", "Patrón L grande", "r U' r' U' r U r' F' U F", 2386],
  ["o47", "oll", "47", "Patrón L grande", "r U r' R U R' U' r U' r'", 2407],
  ["o48", "oll", "48", "Patrón L grande", "R' F R U R' F' R F U' F'", 2428],
  ["o49", "oll", "49", "Patrón L grande", "l' U' l L' U' L U l' U l", 2450],
  ["o50", "oll", "50", "Patrón cometa", "R B' R' B U B U' B'", 2491],
  ["o51", "oll", "51", "Patrón cometa", "R U2 R2 F R F' R U2 R'", 2505],
  ["o52", "oll", "52", "Patrón pez", "R U R' U' R' F R2 U R' U' F'", 2542],
  ["o53", "oll", "53", "Patrón pez", "R' M' U2 R U R' U R U R r'", 2555],
  ["o54", "oll", "54", "Patrón Y", "R' M2 U' F' U F r U' M'", 2605],
  ["o55", "oll", "55", "Patrón Y", "l U' R' U l' U2 R d L U L'", 2622],
  ["o56", "oll", "56", "Patrón Y", "M U F R U R' U' F' M'", 2650],
  ["o57", "oll", "57", "Patrón Y", "M U R U R' U' R' F R F' M'", 2670],
];

/**
 * From the first turn that is not of the top to the last one. The video starts and ends some with a U of its own; with
 * the one that puts the case as drawn, or the one that lines the top up at the end, they were two turns for nothing.
 */
function core(alg: string): string {
  const moves = tokens(alg);
  const own = moves.map((m) => m[0] !== "U");
  return moves.slice(own.indexOf(true), own.lastIndexOf(true) + 1).join(" ");
}

export const LAST_LAYER: readonly Case[] = ROWS.map(
  ([id, set, name, group, alg, video]) => ({
    id,
    set,
    name,
    group,
    alg: core(alg),
    video,
  }),
);

/** The moves that set the case up on a solved cube. */
export const setup = (c: { alg: string }): string[] => invert(tokens(c.alg));

/** The cube the algorithm of a case solves. */
export const caseStart = (c: { alg: string }): Cube => run(SOLVED, setup(c));

/** The same as it is shown, with green in front. */
export const heldStart = (alg: string): Cube => run(HELD, setup({ alg }));
