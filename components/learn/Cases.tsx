import { useState } from "react";
import { caseStart, setup, VIDEO, type Case } from "@/lib/learn/cases";
import { run, tokens } from "@/lib/learn/cube";
import { caseName, explainMove, recognize } from "@/lib/learn/explain";
import {
  allCases,
  known,
  mastered,
  today,
  type Card,
  type Learn,
} from "@/lib/learn/progress";
import { Button, Segmented, Sheet } from "@/components/ui";
import { Cube3D } from "./Cube3D";
import { Diagram } from "./Diagram";
import { Moves } from "./Moves";

type Props = {
  learn: Learn;
  onLearn: (patch: Partial<Learn>) => void;
  onPractice: (c: Case) => void;
};

/** Every case by group, with what is known marked. */
export function Cases(props: Props) {
  const [set, setSet] = useState<Case["set"]>("pll");
  const list = allCases().filter((c) => c.set === set);
  const { learn, onLearn } = props;
  const done = list.filter((c) => known(learn.cards[c.id])).length;
  const all = done === list.length;
  return (
    <div className="flex flex-col gap-6">
      <Segmented
        label="Grupo de casos"
        value={set}
        onChange={setSet}
        options={[
          { value: "f2l", label: "F2L" },
          { value: "oll", label: "OLL" },
          { value: "pll", label: "PLL" },
        ]}
      />
      <div className="flex items-center justify-between gap-4">
        <p className="text-apagado">
          Sabés {done} de {list.length}
        </p>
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
      <CaseGrid cases={list} {...props} />
    </div>
  );
}

/** Cases as cards grouped by shape; one opens with its cube to play. */
export function CaseGrid({
  cases,
  learn,
  onLearn,
  onPractice,
}: Props & { cases: readonly Case[] }) {
  const [open, setOpen] = useState<Case | null>(null);
  const groups = [...new Set(cases.map((c) => c.group))];
  return (
    <>
      {groups.map((g) => (
        <section key={g} className="flex flex-col gap-3">
          <h3 className="text-sm text-apagado">{g}</h3>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-3">
            {cases
              .filter((c) => c.group === g)
              .map((c) => {
                const card = learn.cards[c.id];
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setOpen(c)}
                    className="flex flex-col items-center gap-2 rounded-2xl bg-mesa p-3 transition duration-200 hover:-translate-y-1 hover:bg-veta active:translate-y-0 active:scale-[0.97]"
                  >
                    <Diagram c={c} className="w-24" />
                    <span className="text-sm font-medium">{caseName(c)}</span>
                    <Level card={card} />
                  </button>
                );
              })}
          </div>
        </section>
      ))}
      <Sheet
        open={open !== null}
        onClose={() => setOpen(null)}
        title={open ? caseName(open) : ""}
      >
        {open && (
          <Detail
            key={open.id}
            c={open}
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
  card,
  onPractice,
  onKnown,
}: {
  c: Case;
  card: Card | undefined;
  onPractice: () => void;
  onKnown: () => void;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-4">
        <Diagram c={c} className="w-28 shrink-0" />
        <p className="leading-relaxed">{recognize(c, caseStart(c))}</p>
      </div>
      <Player alg={c.alg} />
      <p className="text-sm text-apagado">
        Para armarlo desde el cubo resuelto:{" "}
        <span className="font-mono text-texto">{setup(c).join(" ")}</span>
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
  const [last, setLast] = useState<string>();
  const start = caseStart({ alg });
  const go = (n: number) => {
    setLast(n === done + 1 ? moves[done] : undefined);
    setDone(n);
  };
  const next = moves[done];
  return (
    <div className="flex flex-col gap-4">
      <div className="mx-auto w-full max-w-64">
        <Cube3D
          cube={run(start, moves.slice(0, done))}
          last={last}
          next={next}
        />
      </div>
      <Moves moves={moves} done={done} live onJump={go} />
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
          onClick={() => go(0)}
        >
          Al inicio
        </Button>
        <Button
          className="flex-1 disabled:opacity-40"
          disabled={!next}
          onClick={() => go(done + 1)}
        >
          Siguiente giro
        </Button>
      </div>
    </div>
  );
}
