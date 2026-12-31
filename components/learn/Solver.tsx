import { useState, type ReactNode } from "react";
import {
  cubeOf,
  FRONT,
  hearNext,
  nextCoach,
  place,
  type Coach,
} from "@/lib/learn/coach";
import {
  centerAt,
  COLOR,
  COLOR_NAME,
  HELD,
  heldLike,
  isSolved,
  LETTERS,
  letterAt,
  STICKERS,
  upright,
  type Cube,
  type Letter,
} from "@/lib/learn/cube";
import { CELLS } from "@/lib/learn/facelets";
import type { Case } from "@/lib/learn/cases";
import {
  caseName,
  colorsOf,
  explainMove,
  recognize,
  whyName,
} from "@/lib/learn/explain";
import type { EyeEvent } from "@/lib/learn/vision/eye";
import type { Live, Net } from "@/lib/learn/watcher";
import { Cube3D } from "./Cube3D";
import { Diagram, edgeOf, pairOf } from "./Diagram";
import { Flat } from "./Flat";
import { Fly } from "./Fly";
import { Moves } from "./Moves";
import { goTo } from "./useHash";
import { useGuide, useLive } from "./useWatcher";

const seconds = (ms: number) => (ms / 1000).toFixed(2);

/**
 * A solve with the real cube, from the cross to the end, always on the same screen: the cube in 3D on the left, its
 * drawing on the right, the moves below and under them what is being done and how to know it.
 */
export function Solver() {
  const live = useLive();
  const { cube, fresh } = live;
  const [coach, setCoach] = useState<Coach | null>(null);

  if (!coach && cube && !isSolved(cube)) {
    const next = nextCoach(cube, FRONT);
    if (next) setCoach(next);
  }
  // The end is what is seen, not what the moves should have left.
  if (coach && live.solved) setCoach(null);
  return (
    <>
      {coach && (
        <Follow
          coach={coach}
          onEvents={(events) => {
            const next = hearNext(coach, events, performance.now());
            const over =
              next === null ||
              events.some((e) => e.type === "open" || e.type === "lost");
            setCoach(over ? null : next);
          }}
        />
      )}
      {/* The same board all along, so the cube on it goes on from where it was. */}
      {coach ? doing(coach, live.net) : waiting(live)}
      {fresh && <Fly key={fresh.id} fresh={fresh} />}
    </>
  );
}

/** Has the camera follow the moves. */
function Follow({
  coach,
  onEvents,
}: {
  coach: Coach;
  onEvents: (events: EyeEvent[]) => void;
}) {
  useGuide({
    id: coach.id,
    start: coach.start,
    plan: coach.plan,
    done: coach.done,
    onEvents,
  });
  return null;
}

/** Every state of the solve goes in the same places, so nothing jumps from one to the next. */
function Board({
  front = FRONT,
  solid,
  drawing,
  moves,
  now,
  title,
  study,
  children,
}: {
  /** The side towards the solver. */
  front?: Letter;
  solid: ReactNode;
  drawing: ReactNode;
  moves: ReactNode;
  /** The move to make, in words. */
  now?: ReactNode;
  title: string;
  /** The case in the list. */
  study?: { c: Case; side: number } | undefined;
  children: ReactNode;
}) {
  return (
    <section className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="grid grid-cols-2 items-center gap-6">
        {[solid, drawing].map((d, i) => (
          <div
            key={i}
            className="mx-auto grid aspect-square w-full max-w-[36dvh] place-items-center"
          >
            {d}
          </div>
        ))}
      </div>
      <p className="flex items-center justify-center gap-2">
        <span
          aria-hidden
          style={{ background: COLOR[front] }}
          className="size-5 rounded-[25%] transition-colors"
        />
        <span>
          <b className="font-semibold">{COLOR_NAME[front]}</b> hacia vos,{" "}
          {COLOR_NAME.U} arriba
        </span>
      </p>
      <div className="flex min-h-34 items-center">{moves}</div>
      <p aria-live="polite" className="min-h-7 text-lg">
        {now}
      </p>
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-3xl">{title}</h1>
          {study && (
            <button
              type="button"
              onClick={() =>
                goTo("estudiar", study.c.set, study.c.id, String(study.side))
              }
              className="rounded-full px-3 py-2 text-sm text-apagado underline underline-offset-4 transition hover:text-texto"
            >
              Ver {study.c.set === "f2l" ? caseName(study.c) : "este caso"} en
              Estudiar
            </button>
          )}
        </div>
        <div className="flex flex-col gap-2 leading-relaxed text-apagado">
          {children}
        </div>
      </header>
    </section>
  );
}

/** The colour of each sticker of a cube of which only part is known. */
const painted = (net: Net) => {
  const by = new Map<number, Letter | null>(
    LETTERS.flatMap((f) =>
      CELLS[f].map((pos, i) => [pos, net[f][i]!] as const),
    ),
  );
  return (sticker: number) => by.get(sticker) ?? null;
};

const CROSS =
  "La cruz son las cuatro aristas blancas alrededor del centro blanco. No alcanza con que sea blanca: el otro color de cada arista tiene que quedar pegado al centro de ese color.";

/** While the cube is not known, or there is nothing left to do. */
function waiting({
  cube,
  before,
  net,
  fresh,
  phase,
  part,
  time,
  solved,
}: Live) {
  // One that was lost on the way stays until it is read again.
  const shown = cube ?? before;
  const reading = !cube && phase !== null;
  const missing = LETTERS.filter((f) => net[f].some((c) => c === null));
  const said = solved
    ? { title: "Resuelto", text: "Mezclalo y mostrámelo de nuevo." }
    : phase === "f2l"
      ? {
          title: "La cruz ya está",
          text: "Girá el cubo entero con la amarilla arriba: veo los cuatro costados y te digo qué pareja sigue.",
        }
      : phase === "oll" || phase === "pll"
        ? {
            title: "Ya veo la amarilla",
            text: "Girá apenas el cubo para que vea la fila de arriba de los costados y te digo qué caso es.",
          }
        : { title: "Armá la cruz", text: CROSS };
  return (
    <Board
      solid={
        <Cube3D
          cube={shown ? heldLike(shown, HELD) : HELD}
          label="Tu cubo en 3D"
          {...(!shown && { paint: painted(net) })}
        />
      }
      drawing={<Flat net={net} landing={cube ? null : (fresh?.side ?? null)} />}
      moves={
        solved ? (
          time !== null && (
            <p className="flex flex-col gap-1">
              <span className="font-mono text-6xl">{seconds(time)} s</span>
              <span className="text-apagado">desde que empezaste</span>
            </p>
          )
        ) : reading ? (
          <Reading part={part} />
        ) : (
          <Seen missing={missing} />
        )
      }
      now={
        !solved &&
        said.title === "Armá la cruz" &&
        "Mostrame las seis caras, una por una, y te guío paso a paso."
      }
      title={said.title}
    >
      <p>{said.text}</p>
    </Board>
  );
}

/** How much of the cube was read, while it is turned round. */
function Reading({ part }: { part: number }) {
  return (
    <div className="flex w-full flex-col gap-3">
      <p className="breathe font-display text-2xl">Leyendo el cubo…</p>
      <div
        role="progressbar"
        aria-label="Cubo leído"
        aria-valuenow={part * 10}
        className="h-3 overflow-hidden rounded-full bg-veta"
      >
        <div
          style={{ width: `${part * 10}%` }}
          className="h-full rounded-full bg-go transition-[width] duration-300"
        />
      </div>
    </div>
  );
}

/** The six sides, each filled in once it was seen. */
function Seen({ missing }: { missing: readonly Letter[] }) {
  return (
    <ul className="flex flex-wrap gap-2.5" aria-label="Caras vistas">
      {LETTERS.map((f) => {
        const seen = !missing.includes(f);
        return (
          <li
            key={f}
            aria-label={`${COLOR_NAME[f]}, ${seen ? "vista" : "falta"}`}
            style={{
              borderColor: COLOR[f],
              background: seen ? COLOR[f] : undefined,
            }}
            className="grid size-16 place-items-center rounded-xl border-2 text-2xl text-black transition-colors duration-500"
          >
            {seen && "✓"}
          </li>
        );
      })}
    </ul>
  );
}

/** The stickers of what is being put in its place, by identity. */
function focusOf({ pair, edge }: Coach): Set<number> | null {
  if (pair) return pairOf(pair);
  return edge ? edgeOf(edge) : null;
}

/** What to do now with a cube that is known: an edge of the cross, a pair or the case of the last layer. */
function doing(coach: Coach, net: Net) {
  const { step: at, move } = place(coach);
  const { pair, edge } = coach;
  const front = centerAt(coach.start, "F");
  const last = coach.steps.at(-1)!;
  // The turn that puts a case as drawn goes with it.
  const step = last;
  const before = coach.steps.length > 1 ? coach.steps[0]! : null;
  const turning = before !== null && at === 0;
  const next = coach.plan[coach.done];
  const now: Cube = cubeOf(coach);
  const flat = upright(now);
  const focus = focusOf(coach);
  const { case: found } = step;
  const own = pair ?? (edge ? [edge] : []);
  const side = Math.max(
    0,
    found
      ? [0, 1, 2, 3].findIndex(
          (k) => colorsOf(found, step.start, k).join() === own.join(),
        )
      : 0,
  );
  const title = edge
    ? "Armá la cruz"
    : pair
      ? `Pareja ${pair.map((l) => COLOR_NAME[l]).join("-")}`
      : found
        ? caseName(found)
        : step.title;
  return (
    <Board
      front={front}
      solid={
        <Cube3D
          cube={now}
          next={next}
          label="Tu cubo en 3D, con el próximo movimiento"
        />
      }
      drawing={
        found && !edge ? (
          <Diagram c={found} cube={step.start} pair={pair} className="w-full" />
        ) : (
          <Flat
            net={net}
            front={front}
            only={
              focus
                ? (f, i) => i === 4 || focus.has(flat[CELLS[f][i]!]!)
                : undefined
            }
          />
        )
      }
      moves={
        <div className={`transition-opacity ${turning ? "opacity-50" : ""}`}>
          <Moves
            moves={step.moves}
            done={turning ? 0 : move}
            live={!turning}
            big
          />
        </div>
      }
      now={
        turning ? (
          <>
            Primero girá <b className="font-mono">{before.moves.join(" ")}</b>{" "}
            para que quede como en el dibujo.
          </>
        ) : (
          <>
            {next ? (
              <>
                <b className="font-mono">{next}</b>: {explainMove(next)}
              </>
            ) : (
              "Mostrame dos costados para ver cómo quedó."
            )}
          </>
        )
      }
      title={title}
      study={found && { c: found, side }}
    >
      {edge ? (
        <>
          <p>
            <b className="font-semibold text-texto">
              {step.title}, la {whichEdge(coach.start)} de 4.
            </b>{" "}
            {step.why[0]}
          </p>
          <p>{CROSS}</p>
        </>
      ) : found ? (
        <>
          <p>
            <b className="font-semibold text-texto">Cómo reconocerlo.</b>{" "}
            {recognize(found, step.start, side)}
          </p>
          {!pair && <p>{whyName(found)}</p>}
        </>
      ) : (
        step.why.slice(0, 2).map((w) => <p key={w}>{w}</p>)
      )}
    </Board>
  );
}

/** Which edge of the cross comes now: one more than the ones in their place. */
const whichEdge = (cube: Cube): number => {
  const c = upright(cube);
  const home = STICKERS.flatMap(({ p, f }, i) =>
    f === "D" && Math.abs(p[0]) + Math.abs(p[2]) === 1 ? [i] : [],
  );
  return 1 + home.filter((i) => c[i] === i && letterAt(c, i) === "D").length;
};
