import { useState } from "react";
import { heldStart, setup, VIDEO, type Case } from "@/lib/learn/cases";
import { COLOR_NAME, run, tokens, upright } from "@/lib/learn/cube";
import {
  caseName,
  colorsOf,
  explainMove,
  recognize,
  whyName,
} from "@/lib/learn/explain";
import { CELLS, facesOf } from "@/lib/learn/facelets";
import {
  allCases,
  known,
  mastered,
  today,
  type Card,
  type Learn,
} from "@/lib/learn/progress";
import { Button, Field, Segmented, Sheet } from "@/components/ui";
import { Cube3D } from "./Cube3D";
import { Diagram, edgeOf } from "./Diagram";
import { Flat } from "./Flat";
import { Moves } from "./Moves";
import { Notation } from "./Notation";
import { goTo } from "./useHash";

type Props = {
  learn: Learn;
  onLearn: (patch: Partial<Learn>) => void;
  onPractice: (c: Case) => void;
};

/** What there is to learn in each phase, in the order of a solve. */
const SETS = [
  {
    value: "cross",
    label: "Cruz",
    goal: "Las cuatro aristas blancas van abajo, cada una pegada al centro de su otro color. Se ponen de a una: mirá dónde está y llevala sin romper las que ya pusiste.",
  },
  {
    value: "f2l",
    label: "F2L",
    goal: "Cada pareja es una esquina blanca y la arista con sus otros dos colores. Entran juntas, cuatro veces, y completan las dos capas de abajo.",
  },
  {
    value: "oll",
    label: "OLL",
    goal: "Orientar: dejar toda la cara de arriba amarilla. Mirá solo los amarillos, los de arriba y los de los costados.",
  },
  {
    value: "pll",
    label: "PLL",
    goal: "Permutar: con todo amarillo arriba, llevar cada pieza a su lugar. Mirá los costados; las flechas dicen qué se mueve.",
  },
] as const satisfies readonly {
  value: Case["set"];
  label: string;
  goal: string;
}[];

/** What the letters mean goes before the phases. */
const TOPICS = [{ value: "notacion", label: "Notación" }, ...SETS] as const;

type Asked = {
  /** What the address asks for: a phase, one of its cases and the side it is done on. */
  set: string | undefined;
  id: string | undefined;
  side: string | undefined;
};

/** How to read the moves, and every case of the four phases: the same ones that come up in a guided solve. */
export function Study({ set, ...props }: Props & Asked) {
  const phase = SETS.find((s) => s.value === set) ?? SETS[0];
  const reading = set === "notacion";
  return (
    <div className="flex flex-col gap-6">
      <div className="w-full max-w-2xl">
        <Segmented
          label="Tema"
          value={reading ? set : phase.value}
          onChange={(v) => goTo("estudiar", v)}
          options={TOPICS}
        />
      </div>
      {reading ? <Notation /> : <PhaseCases now={phase} {...props} />}
    </div>
  );
}

function PhaseCases({
  now,
  id,
  side,
  ...props
}: Props & Omit<Asked, "set"> & { now: (typeof SETS)[number] }) {
  const { learn, onLearn } = props;
  const list = allCases().filter((c) => c.set === now.value);
  const done = list.filter((c) => known(learn.cards[c.id])).length;
  const all = done === list.length;
  return (
    <>
      <p className="max-w-[68ch] text-lg leading-relaxed">{now.goal}</p>
      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto text-apagado">
          Sabés {done} de {list.length}
        </p>
        <Button variant="quiet" onClick={() => goTo("guia")}>
          Guía del método
        </Button>
        <Button variant="quiet" onClick={() => goTo("repasar")}>
          Repasar de memoria
        </Button>
        <Button
          variant="quiet"
          onClick={() => {
            const day = today();
            const cards = { ...learn.cards };
            for (const c of list)
              if (all) delete cards[c.id];
              else if (!known(cards[c.id]))
                cards[c.id] = mastered(cards[c.id], day);
            onLearn({ cards });
          }}
        >
          {all ? "Empezar de cero" : "Ya los sé todos"}
        </Button>
      </div>
      <CaseGrid
        cases={list}
        open={list.find((c) => c.id === id) ?? null}
        side={Number(side) || 0}
        onOpen={(c) =>
          c ? goTo("estudiar", now.value, c.id) : goTo("estudiar", now.value)
        }
        {...props}
      />
    </>
  );
}

/** The cases of a lesson. */
export function CaseList(props: Props & { cases: readonly Case[] }) {
  const [open, setOpen] = useState<Case | null>(null);
  return <CaseGrid open={open} onOpen={setOpen} {...props} />;
}

/** Cases as cards grouped by shape; one opens with its cube to play. */
function CaseGrid({
  cases,
  open,
  side = 0,
  onOpen,
  learn,
  onLearn,
  onPractice,
}: Props & {
  cases: readonly Case[];
  open: Case | null;
  side?: number;
  onOpen: (c: Case | null) => void;
}) {
  const groups = [...new Set(cases.map((c) => c.group))];
  return (
    <>
      {groups.map((g) => (
        <section key={g} className="flex flex-col gap-3">
          <h3 className="text-apagado">{g}</h3>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-3">
            {cases
              .filter((c) => c.group === g)
              .map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onOpen(c)}
                  className="flex flex-col items-center gap-2 rounded-2xl bg-mesa p-3 transition duration-200 hover:-translate-y-1 hover:bg-veta active:translate-y-0 active:scale-[0.97]"
                >
                  <Drawing
                    c={c}
                    className={c.set === "cross" ? "w-full" : "w-28"}
                  />
                  <span className="text-sm font-medium">{caseName(c)}</span>
                  <span className="mt-auto font-mono text-sm text-apagado">
                    {c.alg}
                  </span>
                  <Level card={learn.cards[c.id]} />
                </button>
              ))}
          </div>
        </section>
      ))}
      <Sheet
        open={open !== null}
        onClose={() => onOpen(null)}
        title={open ? caseName(open) : ""}
      >
        {open && (
          <Detail
            key={`${open.id}-${side}`}
            c={open}
            side={side}
            card={learn.cards[open.id]}
            onPractice={() => onPractice(open)}
            onKnown={() => {
              const cards = { ...learn.cards };
              if (known(cards[open.id])) delete cards[open.id];
              else cards[open.id] = mastered(cards[open.id], today());
              onLearn({ cards });
            }}
          />
        )}
      </Sheet>
    </>
  );
}

/** A case as it is drawn in a guided solve, done on side `side`. */
function Drawing({
  c,
  side = 0,
  className,
}: {
  c: Case;
  side?: number;
  className: string;
}) {
  const start = heldStart(c.places?.[side] ?? c.alg);
  const colors = colorsOf(c, start, side);
  if (c.set !== "cross")
    return (
      <Diagram
        c={c}
        cube={start}
        pair={c.set === "f2l" ? [colors[0]!, colors[1]!] : undefined}
        className={className}
      />
    );
  const flat = upright(start);
  const mine = edgeOf(colors[0]!);
  return (
    <div className={className}>
      <Flat
        net={facesOf(flat)}
        only={(f, i) => i === 4 || mine.has(flat[CELLS[f][i]!]!)}
      />
    </div>
  );
}

function Level({ card }: { card: Card | undefined }) {
  const text = !card ? "Nuevo" : known(card) ? "Lo sabés" : "Aprendiendo";
  return (
    <span className="flex gap-1" role="img" aria-label={text}>
      {[1, 2, 3].map((n) => (
        <span
          key={n}
          className={`h-1.5 w-5 rounded-full ${card && card.box >= n ? "bg-go" : "bg-veta"}`}
        />
      ))}
    </span>
  );
}

function Detail({
  c,
  side: first,
  card,
  onPractice,
  onKnown,
}: {
  c: Case;
  side: number;
  card: Card | undefined;
  onPractice: () => void;
  onKnown: () => void;
}) {
  const [side, setSide] = useState(first);
  const alg = c.places?.[side] ?? c.alg;
  const start = heldStart(alg);
  const why = whyName(c);
  return (
    <div className="flex flex-col gap-5">
      {c.places && (
        <Field label={c.set === "cross" ? "Qué arista" : "Qué pareja"}>
          <Segmented
            label={c.set === "cross" ? "Qué arista" : "Qué pareja"}
            value={side}
            onChange={setSide}
            options={c.places.map((_, k) => ({
              value: k,
              label: colorsOf(c, start, k)
                .map((l) => COLOR_NAME[l])
                .join("-"),
            }))}
          />
        </Field>
      )}
      <div className="flex items-center gap-4">
        <Drawing
          c={c}
          side={side}
          className={`${c.set === "cross" ? "w-44" : "w-32"} shrink-0`}
        />
        <p className="leading-relaxed">{recognize(c, start, side)}</p>
      </div>
      {why && <p className="leading-relaxed text-apagado">{why}</p>}
      <Player key={alg} alg={alg} />
      <p className="text-sm text-apagado">
        Para armarlo desde el cubo resuelto:{" "}
        <span className="font-mono text-texto">{setup({ alg }).join(" ")}</span>
      </p>
      <div className="flex flex-wrap gap-3">
        <Button onClick={onPractice}>Practicarlo</Button>
        <Button variant="quiet" onClick={onKnown}>
          {known(card) ? "Volver a aprenderlo" : "Ya lo sé"}
        </Button>
      </div>
      {c.video !== undefined && (
        <a
          href={`${VIDEO}&t=${c.video}s`}
          target="_blank"
          rel="noreferrer"
          className="text-sm underline"
        >
          Verlo en el video de Cuby
        </a>
      )}
    </div>
  );
}

/** An algorithm to step through on the 3D cube. */
export function Player({ alg }: { alg: string }) {
  const moves = tokens(alg);
  const [done, setDone] = useState(0);
  const start = heldStart(alg);
  const next = moves[done];
  return (
    <div className="flex flex-col gap-4">
      <div className="mx-auto w-full max-w-64">
        <Cube3D cube={run(start, moves.slice(0, done))} next={next} />
      </div>
      <Moves moves={moves} done={done} live onJump={setDone} />
      <p aria-live="polite" className="min-h-6">
        {next ? (
          <>
            <b className="font-mono">{next}</b>: {explainMove(next)}
          </>
        ) : (
          "Listo."
        )}
      </p>
      <div className="flex gap-3">
        <Button
          variant="quiet"
          className="disabled:opacity-40"
          disabled={!done}
          onClick={() => setDone(0)}
        >
          Al inicio
        </Button>
        <Button
          className="flex-1 disabled:opacity-40"
          disabled={!next}
          onClick={() => setDone(done + 1)}
        >
          Siguiente giro
        </Button>
      </div>
    </div>
  );
}
