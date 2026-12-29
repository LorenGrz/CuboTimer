import { useState } from "react";
import type { Case } from "@/lib/learn/cases";
import { randomMoves, run, SOLVED } from "@/lib/learn/cube";
import { LESSONS, type Lesson } from "@/lib/learn/lessons";
import { known, type Learn } from "@/lib/learn/progress";
import { solveCfop, type Step } from "@/lib/learn/solve";
import { Button, IconButton } from "@/components/ui";
import { CaseGrid, Player } from "./Cases";
import { FromSolved } from "./Ready";
import { Run, seconds, type Result } from "./Run";

const EXERCISE: Record<NonNullable<Lesson["exercise"]>, string> = {
  cross: "Ejercicio: hacé la cruz",
  f2l: "Ejercicio: cruz y parejas",
  solve: "Ejercicio: un cubo entero",
};

type Props = {
  learn: Learn;
  onLearn: (patch: Partial<Learn>) => void;
  onPractice: (c: Case) => void;
  onSolve: () => void;
  /** The lesson open, by id. */
  lesson: string | undefined;
  onLesson: (id?: string) => void;
};

/** The path from the cross to racing: what to understand, what to try and which cases go with it. */
export function Guide(props: Props) {
  const { lesson, onLesson } = props;
  const open = LESSONS.find((l) => l.id === lesson);
  if (open)
    return (
      <Read key={open.id} open={open} onBack={() => onLesson()} {...props} />
    );
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl">
          Fridrich, de la cruz a competir
        </h1>
        <p className="mt-2 text-apagado">
          Cruz, F2L, orientar y permutar. Cada paso trae qué mirar, ejercicios y
          sus casos.
        </p>
      </div>
      <ol className="flex flex-col">
        {LESSONS.map((l) => {
          const n = l.cases?.filter((c) =>
            known(props.learn.cards[c.id]),
          ).length;
          return (
            <li key={l.id} className="border-t border-veta">
              <button
                type="button"
                onClick={() => onLesson(l.id)}
                className="group flex w-full items-center justify-between gap-4 py-5 text-left transition-[padding] duration-200 hover:pl-3 active:pl-4"
              >
                <span>
                  <span className="block text-lg font-semibold">{l.title}</span>
                  <span className="block text-apagado">{l.goal}</span>
                </span>
                {l.cases && (
                  <span className="shrink-0 font-mono text-sm text-apagado">
                    {n}/{l.cases.length}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function exercise(kind: NonNullable<Lesson["exercise"]>): Step[] {
  const moves = randomMoves();
  const all = solveCfop(run(SOLVED, moves));
  const keep = {
    cross: ["cross"],
    f2l: ["cross", "f2l"],
    solve: ["cross", "f2l", "oll", "pll"],
  }[kind];
  return [
    {
      phase: "setup",
      title: "Mezclá",
      why: ["Desde el cubo resuelto, amarillo arriba y azul al frente."],
      moves,
      start: SOLVED,
    },
    ...all.filter((s) => keep.includes(s.phase)),
  ];
}

function Read({
  open: lesson,
  onBack,
  ...props
}: Props & { open: Lesson; onBack: () => void }) {
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const again = () => {
    setResult(null);
    setSteps(exercise(lesson.exercise!));
  };
  return (
    <article className="flex flex-col gap-8">
      <header className="flex items-start gap-2">
        <IconButton
          label="Volver"
          onClick={steps ? () => setSteps(null) : onBack}
          className="-ml-3"
        >
          <path d="M15 5l-7 7 7 7" />
        </IconButton>
        <div>
          <h1 className="font-display text-3xl">{lesson.title}</h1>
          <p className="mt-1 text-apagado">{lesson.goal}</p>
        </div>
      </header>
      {steps ? (
        <FromSolved key={steps[0]!.moves.join(" ")} onSolve={props.onSolve}>
          {(onLost) => (
            <Run start={SOLVED} steps={steps} onLost={onLost} onEnd={setResult}>
              <section className="rise flex flex-col gap-4">
                <h2 className="font-display text-3xl">Hecho</h2>
                {result && (
                  <p className="font-mono text-xl">{seconds(result.ms)} s</p>
                )}
                <p className="text-apagado">
                  Volvé a resolver el cubo antes de mezclar otra vez.
                </p>
                <Button onClick={again}>Otra mezcla</Button>
              </section>
            </Run>
          )}
        </FromSolved>
      ) : (
        <>
          <div className="flex max-w-[68ch] flex-col gap-4 text-lg leading-relaxed">
            {lesson.text.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </div>
          {lesson.demos && (
            <div className="grid gap-8 sm:grid-cols-2 xl:grid-cols-4">
              {lesson.demos.map((d) => (
                <section key={d.title} className="flex flex-col gap-2">
                  <h2 className="text-lg font-semibold">{d.title}</h2>
                  <p className="text-apagado">{d.text}</p>
                  <Player alg={d.alg} />
                </section>
              ))}
            </div>
          )}
          {lesson.exercise && (
            <Button className="self-start" onClick={again}>
              {EXERCISE[lesson.exercise]}
            </Button>
          )}
          <section className="flex max-w-[68ch] flex-col gap-3">
            <h2 className="text-lg font-semibold">Para mejorar</h2>
            <ul className="flex list-disc flex-col gap-2 pl-5 leading-relaxed marker:text-apagado">
              {lesson.tips.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </section>
          {lesson.cases && <CaseGrid cases={lesson.cases} {...props} />}
        </>
      )}
    </article>
  );
}
