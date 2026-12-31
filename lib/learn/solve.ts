import { LAST_LAYER, type Case } from "./cases";
import {
  at,
  centerAt,
  COLOR_NAME,
  hasCross,
  hasF2L,
  isOriented,
  isSolved,
  LETTERS,
  letterAt,
  NORMAL,
  run,
  simplify,
  SOLVED,
  STICKERS,
  tokens,
  turn,
  type Cube,
  type Letter,
  type Vec,
} from "./cube";
import { crossEdge, otherOf, SIDES, solveCross, type Side } from "./cross";
import { caseName, recognize } from "./explain";
import { f2lCaseOf, type PairSpot } from "./f2l";

export type Phase = "setup" | "cross" | "f2l" | "oll" | "pll";
export type Step = {
  phase: Phase;
  title: string;
  /** What to look at and why these moves, in the order a solver thinks it. */
  why: string[];
  moves: string[];
  /** The cube before the step. */
  start: Cube;
  case?: Case;
};

const FACE_MOVES = LETTERS.flatMap((f) => [f, `${f}2`, `${f}'`]);
const AUF: readonly string[][] = [[], ["U"], ["U'"], ["U2"]];

/* ---------- F2L ---------- */

export const SLOTS: readonly (readonly [Side, Side])[] = [
  ["F", "R"],
  ["R", "B"],
  ["B", "L"],
  ["L", "F"],
];

const cubieAt = (p: Vec) =>
  STICKERS.flatMap((s, i) => (s.p.join() === p.join() ? [i] : []));

/** Where the pair with these two colours is; `corner` is its white sticker, `edge` its `front` sticker. */
function findPair(cube: Cube, front: Letter, right: Letter): PairSpot {
  const white = centerAt(cube, "D");
  let corner = -1;
  let edge = -1;
  STICKERS.forEach((s, i) => {
    const own = letterAt(cube, i);
    const zeros = s.p.filter((v) => v === 0).length;
    if (zeros === 0 && own === white) {
      const l = cubieAt(s.p).map((j) => letterAt(cube, j));
      if (l.includes(front) && l.includes(right)) corner = i;
    }
    if (zeros === 1 && own === front && letterAt(cube, otherOf(i)) === right)
      edge = i;
  });
  return { corner, edge };
}

export const slotSolved = (cube: Cube, [a, b]: readonly [Side, Side]) => {
  const x = NORMAL[a][0] + NORMAL[b][0];
  const z = NORMAL[a][2] + NORMAL[b][2];
  return [...cubieAt([x, -1, z]), ...cubieAt([x, 0, z])].every(
    (i) => letterAt(cube, i) === centerAt(cube, STICKERS[i]!.f),
  );
};

/** How many of the four pairs are in place. */
export const pairsDone = (cube: Cube): number =>
  SLOTS.filter((s) => slotSolved(cube, s)).length;

/** The turn of the whole cube that brings slot k (counted from the front right, clockwise from above) to the front right: to look at it, never to be done. */
const TO_FRONT: readonly string[][] = [[], ["y"], ["y2"], ["y'"]];

/** Which slot (index in SLOTS) a low piece sits in, or -1 in the top layer. */
function slotIndex(i: number): number {
  const [x, y, z] = STICKERS[i]!.p;
  if (y === 1) return -1;
  return SLOTS.findIndex(
    ([a, b]) =>
      NORMAL[a][0] + NORMAL[b][0] === x && NORMAL[a][2] + NORMAL[b][2] === z,
  );
}

function where(i: number): string {
  const [x, y, z] = STICKERS[i]!.p;
  const parts = [
    z === 1 ? "adelante" : z === -1 ? "atrás" : "",
    x === 1 ? "a la derecha" : x === -1 ? "a la izquierda" : "",
  ].filter(Boolean);
  return `${y === 1 ? "arriba" : "abajo"}, ${parts.join(" y ")}`;
}

const pairName = (a: Letter, b: Letter) => `${COLOR_NAME[a]}-${COLOR_NAME[b]}`;

type PairPlan = { steps: Step[]; end: Cube; cost: number };

/** The face to take a piece out of each place with: of the sides, that do not break the grip. */
const OUT = [
  ["R", "R'"],
  ["R'", "R"],
  ["L", "L'"],
  ["L'", "L"],
] as const;
/** What it costs that a step undoes the last turn of the one before. */
const UNDONE = 3;

/**
 * Solves the pair of slot `k` without turning the cube: pull the stuck pieces out, in the way that leaves them best,
 * and use its case.
 */
function planPair(cube: Cube, k: number): PairPlan {
  const [a, b] = SLOTS[k]!;
  const front = centerAt(cube, a);
  const right = centerAt(cube, b);
  const name = pairName(front, right);
  const spot = findPair(cube, front, right);
  const stuckIn = (c: Cube) => {
    const { corner, edge } = findPair(c, front, right);
    return [corner, edge].filter((i) => ![-1, k].includes(slotIndex(i)));
  };
  const all = stuckIn(cube);
  const stuck = all[0];
  if (stuck !== undefined) {
    const [open, close] = OUT[slotIndex(stuck)]!;
    return (
      ["U", "U'", "U2"]
        .map((up) => [open, up, close])
        // Some of them put the other piece in as this one comes out.
        .filter((moves) => stuckIn(run(cube, moves)).length < all.length)
        .map((moves): PairPlan => {
          const rest = planPair(run(cube, moves), k);
          const undone = rest.steps[0]?.moves[0]?.[0] === close[0];
          const step: Step = {
            phase: "f2l",
            title: `Sacar una pieza de la pareja ${name}`,
            why: [
              `La ${stuck === spot.corner ? "esquina" : "arista"} ${name} está metida en otro lugar (${where(stuck)}).`,
              `Sacala con ${moves.join(" ")}. Ese lugar no estaba resuelto, así que no rompés nada.`,
            ],
            moves,
            start: cube,
          };
          return {
            steps: [step, ...rest.steps],
            end: rest.end,
            cost: pairCost(moves) + rest.cost + (undone ? UNDONE : 0),
          };
        })
        .reduce((a, b) => (b.cost < a.cost ? b : a))
    );
  }
  const known = f2lCaseOf(findPair(run(cube, TO_FRONT[k]!), front, right), k);
  if (!known) return { steps: [], end: cube, cost: 0 };
  const { case: found, before, alg } = known;
  const moves = [...before, ...alg];
  const step: Step = {
    phase: "f2l",
    title: `Pareja ${name}`,
    why: [
      `Buscá la esquina blanca, ${COLOR_NAME[front]} y ${COLOR_NAME[right]}: está ${where(spot.corner)}. La arista ${name} está ${where(spot.edge)}.`,
      `${found.group}.${before.length ? ` El ${before[0]!} del principio lo pone en posición.` : ""}`,
      "Mientras lo hacés, no mires tus manos: ya buscá la pareja que sigue.",
    ],
    moves,
    start: cube,
    case: found,
  };
  return { steps: [step], end: run(cube, moves), cost: pairCost(moves) };
}

/** A turn of the back hides what you were tracking. */
const pairCost = (moves: readonly string[]): number =>
  moves.reduce((n, m) => n + (m[0] === "B" ? 2 : 1), 0);

export type NextPair = {
  /** The colours of its two sides, clockwise from above. */
  colors: readonly [Letter, Letter];
  steps: Step[];
};

const WAYS = FACE_MOVES.filter((m) => m[0] !== "D");

/** Half way through a pair the cross is not whole: the few turns that bring it back, best with a pair in. */
function closeCross(cube: Cube): string[] | null {
  let best: { moves: string[]; done: number } | null = null;
  let level = [{ at: cube, moves: [] as string[] }];
  for (let depth = 0; depth < 3; depth++) {
    level = level.flatMap(({ at: from, moves }) =>
      WAYS.flatMap((m) =>
        m[0] === moves.at(-1)?.[0]
          ? []
          : [{ at: turn(from, m), moves: [...moves, m] }],
      ),
    );
    for (const { at: to, moves } of level) {
      if (!hasCross(to)) continue;
      const done = pairsDone(to);
      if (!best || done > best.done) best = { moves, done };
    }
  }
  return best && best.moves;
}

/**
 * The easiest pair to do now, or the one of those colours if it is not done, without turning the cube: the side in
 * front stays there. Null if the cross is not done or no pair is left.
 */
export function nextPair(
  cube: Cube,
  colors?: readonly [Letter, Letter],
): NextPair | null {
  if (!hasCross(cube)) {
    const moves = closeCross(cube);
    if (!moves) return null;
    const after = run(cube, moves);
    const then = nextPair(after, colors);
    const pair = then?.colors ?? colors;
    if (!pair) return null;
    const step: Step = {
      phase: "f2l",
      title: `Pareja ${pairName(...pair)}`,
      why: [],
      moves,
      start: cube,
    };
    return { colors: pair, steps: [step, ...(then?.steps ?? [])] };
  }
  const plans = SLOTS.flatMap((slot, k) => {
    if (slotSolved(cube, slot)) return [];
    const own = [centerAt(cube, slot[0]), centerAt(cube, slot[1])] as const;
    return [{ colors: own, ...planPair(cube, k) }];
  });
  const mine = plans.find(
    (p) => p.colors[0] === colors?.[0] && p.colors[1] === colors[1],
  );
  const best =
    mine ??
    plans.reduce<(typeof plans)[number] | null>(
      (a, b) => (a && a.cost <= b.cost ? a : b),
      null,
    );
  if (!best) return null;
  return { colors: best.colors, steps: best.steps };
}

/* ---------- Last layer ---------- */

type LastLayer = { auf: string[]; c: Case | null; end: Cube };

function findCase(
  cube: Cube,
  set: "oll" | "pll",
  done: (c: Cube) => boolean,
): LastLayer {
  const options: LastLayer[] = [];
  for (const auf of AUF) {
    const turned = run(cube, auf);
    if (done(turned)) return { auf, c: null, end: turned };
    for (const c of LAST_LAYER)
      if (c.set === set) {
        const end = run(turned, tokens(c.alg));
        if (done(end)) options.push({ auf, c, end });
      }
  }
  const size = (o: LastLayer) => o.auf.length + tokens(o.c!.alg).length;
  const best = options.sort((a, b) => size(a) - size(b))[0];
  if (!best) throw new Error(`No ${set} case for this cube`);
  return best;
}

const squared = (c: Cube) => AUF.some((u) => isSolved(run(c, u)));

/** A whole CFOP solve, explained step by step: cross, four pairs (the cheapest first), OLL and PLL. */
export function solveCfop(start: Cube): Step[] {
  const steps: Step[] = [];
  let cube = start;
  const cross = solveCross(cube);
  if (cross.length) {
    steps.push({
      phase: "cross",
      title: "Cruz blanca abajo",
      why: crossNotes(cube, cross),
      moves: cross,
      start: cube,
    });
    cube = run(cube, cross);
  }
  for (;;) {
    const now = cube;
    const open = SLOTS.flatMap((s, k) => (slotSolved(now, s) ? [] : [k]));
    if (!open.length) break;
    const best = open
      .map((k) => planPair(now, k))
      .reduce((a, b) => (b.cost < a.cost ? b : a));
    steps.push(...best.steps);
    cube = best.end;
  }
  if (!isOriented(cube)) {
    const { auf, c, end } = findCase(cube, "oll", isOriented);
    steps.push({
      phase: "oll",
      title: caseName(c!),
      why: [
        "Orientar: mirá solo los amarillos.",
        recognize(c!, run(cube, auf)),
        ...(auf.length
          ? [`Con ${auf[0]!} queda en el ángulo del algoritmo.`]
          : []),
        "Al terminar, toda la cara de arriba queda amarilla.",
      ],
      moves: simplify([...auf, ...tokens(c!.alg)]),
      start: cube,
      case: c!,
    });
    cube = end;
  }
  if (!isSolved(cube)) {
    const { auf, c, end } = findCase(cube, "pll", squared);
    const last = AUF.find((u) => isSolved(run(end, u)))!;
    steps.push({
      phase: "pll",
      title: c ? caseName(c) : "Alinear la capa de arriba",
      why: c
        ? [
            "Permutar: ya está todo amarillo, ahora mirá los costados.",
            recognize(c, run(cube, auf)),
            ...(auf.length
              ? [`Con ${auf[0]!} queda en el ángulo del algoritmo.`]
              : []),
            ...(last.length
              ? [`El ${last[0]!} del final alinea la capa de arriba.`]
              : []),
          ]
        : ["Te salió sin PLL: solo falta alinear la capa de arriba."],
      moves: simplify([...auf, ...(c ? tokens(c.alg) : []), ...last]),
      start: cube,
      ...(c && { case: c }),
    });
  }
  return steps;
}

/** The case the last layer has, to be done from the way it is drawn. */
export type TopCase = {
  /** Turns of the top that put the case as drawn without moving the cube. */
  before: string[];
  /** The cube after them, held so that its top looks like the drawing. */
  start: Cube;
  step: Step;
};

const ROUND: readonly (readonly string[])[] = [[], ["y"], ["y2"], ["y'"]];

/**
 * Every way to have the case of the last layer as it is drawn. With no `front` the whole cube is turned until it
 * is; with one, that side stays in front of the solver and the top is turned instead. Empty if the pairs are not
 * done or there is nothing left.
 */
export function topCases(cube: Cube, front?: Letter | null): TopCase[] {
  if (!hasF2L(cube) || isSolved(cube)) return [];
  const set = isOriented(cube) ? "pll" : "oll";
  const done = set === "oll" ? isOriented : squared;
  const holds = ROUND.map((y) => run(cube, y));
  const mine = holds.find((c) => centerAt(c, "F") === front);
  if (set === "pll" && squared(cube)) {
    const start = mine ?? cube;
    const moves = [...AUF.find((u) => isSolved(run(start, u)))!];
    return [
      {
        before: [],
        start,
        step: {
          phase: "pll",
          title: "Alinear la capa de arriba",
          why: ["Solo falta girar la capa de arriba."],
          moves,
          start,
        },
      },
    ];
  }
  const ways = mine
    ? AUF.map((u) => ({ before: [...u], start: run(mine, u) }))
    : holds.map((start) => ({ before: [], start }));
  const all = LAST_LAYER.filter((c) => c.set === set).flatMap((c) =>
    ways.flatMap(({ before, start }) => {
      const end = run(start, tokens(c.alg));
      if (!done(end)) return [];
      const last = set === "pll" ? AUF.find((u) => isSolved(run(end, u)))! : [];
      const step: Step = {
        phase: set,
        title: caseName(c),
        why: [recognize(c, start)],
        moves: [...tokens(c.alg), ...last],
        start,
        case: c,
      };
      return [{ before, start, step }];
    }),
  );
  const best = all.reduce<TopCase | null>(
    (a, b) => (a && a.step.moves.length <= b.step.moves.length ? a : b),
    null,
  );
  return all.filter((t) => t.step.case === best?.step.case);
}

function crossNotes(start: Cube, moves: readonly string[]): string[] {
  const done = new Map<Side, number>();
  const homeOf = (f: Side) => at([NORMAL[f][0], -1, NORMAL[f][2]], "D");
  const states = [start];
  for (const m of moves) states.push(turn(states.at(-1)!, m));
  for (const f of SIDES) {
    // The move after which the edge is home for good.
    let i = states.length - 1;
    while (i > 0 && crossEdge(states[i - 1]!, f) === homeOf(f)) i--;
    done.set(f, i);
  }
  const by = [...done].sort((a, b) => a[1] - b[1]);
  const color = (f: Side) => COLOR_NAME[centerAt(start, f)];
  const ready = by.filter(([, i]) => i === 0).map(([f]) => color(f));
  return [
    `Sale en ${moves.length}. En competencia se planea entera en los 15 segundos de inspección y se hace sin mirar.`,
    ...(ready.length
      ? [`Ya está en su lugar: blanco-${ready.join(", blanco-")}.`]
      : []),
    ...by
      .filter(([, i]) => i > 0)
      .map(
        ([f, i]) =>
          `La arista blanco-${color(f)} queda en su lugar con el movimiento ${i} (${moves[i - 1]!}).`,
      ),
  ];
}

/** White up and green in front, as WCA says to hold the cube to scramble it. */
export const WCA_HOLD: Cube = run(SOLVED, ["x2"]);

/** The scramble of the timer, held as WCA says, seen with the cross side down. */
export const fromScramble = (scramble: string): Cube =>
  run(run(WCA_HOLD, tokens(scramble)), ["x2"]);
