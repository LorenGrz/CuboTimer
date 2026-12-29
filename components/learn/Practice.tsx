import { useState } from "react";
import { caseStart, setup, type Case } from "@/lib/learn/cases";
import { isSolved, SOLVED, tokens } from "@/lib/learn/cube";
import { caseName, recognize } from "@/lib/learn/explain";
import {
  allCases,
  grade,
  known,
  session,
  today,
  type Grade,
  type Learn,
} from "@/lib/learn/progress";
import type { Step } from "@/lib/learn/solve";
import { Button, Segmented } from "@/components/ui";
import { Run, seconds, type Result } from "./Run";
import { Scanner } from "./Scanner";

type Deck = "today" | "weak" | "oll" | "pll" | "f2l";

const stepsOf = (c: Case): Step[] => [
  {
    phase: "setup",
    title: "Armá el caso",
    why: [
      "Desde el cubo resuelto, amarillo arriba y azul al frente. Con estos movimientos aparece el caso.",
    ],
    moves: setup(c),
    start: SOLVED,
  },
  {
    phase: c.set,
    title: caseName(c),
    why: [recognize(c, caseStart(c))],
    moves: tokens(c.alg),
    start: caseStart(c),
    case: c,
  },
];

function deal(deck: Deck, l: Learn): Case[] {
  if (deck === "today") return session(l, today());
  const all = allCases();
  if (deck === "weak")
    return all.filter((c) => {
      const card = l.cards[c.id];
      return card && !known(card);
    });
  const list = all.filter((c) => c.set === deck);
  // Shuffled: in order you end up knowing the order, not the cases.
  return list
    .map((c) => ({ c, k: Math.random() }))
    .sort((a, b) => a.k - b.k)
    .map(({ c }) => c);
}

type Turn = { c: Case; steps: Step[] };
const turnOf = (c: Case | undefined): Turn | null =>
  c ? { c, steps: stepsOf(c) } : null;

/** Cases one after another: set it up, recognise it, do it from memory; the camera times and grades it. */
export function Practice({
  learn,
  onLearn,
  only,
}: {
  learn: Learn;
  onLearn: (patch: Partial<Learn>) => void;
  /** Start with this case alone. */
  only?: Case | undefined;
}) {
  const [deck, setDeck] = useState<Deck>("today");
  const [queue, setQueue] = useState<Case[]>(() =>
    only ? [only] : deal("today", learn),
  );
  const [now, setNow] = useState<Turn | null>(() => turnOf(queue[0]));
  const [mixed, setMixed] = useState(false);
  const [result, setResult] = useState<(Result & { grade: Grade }) | null>(
    null,
  );

  const show = (list: Case[]) => {
    setQueue(list);
    setNow(turnOf(list[0]));
    setResult(null);
  };

  const rate = (g: Grade) => {
    if (!now) return;
    onLearn({
      cards: {
        ...learn.cards,
        [now.c.id]: grade(
          learn.cards[now.c.id],
          g,
          result?.ms ?? null,
          today(),
        ),
      },
    });
    const rest = queue.slice(1);
    // What failed comes back in a few cases, while it is fresh.
    if (g === "bad") rest.splice(Math.min(3, rest.length), 0, now.c);
    show(rest);
  };

  const labels: { g: Grade; text: string }[] = [
    { g: "bad", text: "No me salió" },
    { g: "doubt", text: "Dudé" },
    { g: "good", text: "Me salió" },
  ];

  if (!learn.refs)
    return (
      <Scanner
        view={learn.view}
        onCube={(cube, refs) => {
          setMixed(!isSolved(cube));
          onLearn({ refs });
        }}
      />
    );
  return (
    <div className="flex flex-col gap-6">
      <Segmented
        label="Qué practicar"
        value={deck}
        onChange={(d) => {
          setDeck(d);
          show(deal(d, learn));
        }}
        options={[
          { value: "today", label: "Hoy" },
          { value: "weak", label: "Flojos" },
          { value: "f2l", label: "F2L" },
          { value: "oll", label: "OLL" },
          { value: "pll", label: "PLL" },
        ]}
      />
      {mixed ? (
        <section className="flex flex-col items-start gap-4 py-10">
          <h2 className="font-display text-3xl">Ya conozco tu cubo</h2>
          <p className="text-apagado">
            Está mezclado, y para practicar un caso se arranca resuelto.
            Resolvelo y volvé, o hacelo en la pestaña Resolver.
          </p>
          <Button onClick={() => setMixed(false)}>Ya está resuelto</Button>
        </section>
      ) : now ? (
        <>
          <p className="text-sm text-apagado">
            {queue.length === 1 ? "Último caso" : `Quedan ${queue.length}`}
          </p>
          <Run
            start={SOLVED}
            steps={now.steps}
            view={learn.view}
            refs={learn.refs}
            hide={learn.cards[now.c.id] !== undefined}
            onEnd={(r, peeked) =>
              setResult({
                ...r,
                grade:
                  peeked || r.mistakes > 1
                    ? "bad"
                    : r.mistakes
                      ? "doubt"
                      : "good",
              })
            }
          >
            <section className="rise flex flex-col gap-5">
              <h2 className="font-display text-3xl">
                {caseName(now.c)}, listo
              </h2>
              {result && (
                <p className="font-mono text-xl">
                  {seconds(result.ms)} s
                  {learn.cards[now.c.id]?.best
                    ? ` · mejor ${seconds(learn.cards[now.c.id]!.best!)} s`
                    : ""}
                </p>
              )}
              <p className="text-apagado">¿Cómo te salió, sin mirar?</p>
              <div className="flex flex-wrap gap-3">
                {labels.map(({ g, text }) => (
                  <Button
                    key={g}
                    variant={
                      g === (result?.grade ?? "good") ? "primary" : "quiet"
                    }
                    onClick={() => rate(g)}
                  >
                    {text}
                  </Button>
                ))}
              </div>
            </section>
          </Run>
        </>
      ) : (
        <section className="flex flex-col items-start gap-4 py-10">
          <h2 className="font-display text-3xl">
            {deck === "weak" ? "No tenés casos flojos" : "Listo por hoy"}
          </h2>
          <p className="text-apagado">
            {deck === "weak"
              ? "Los que falles aparecen acá."
              : "Mañana vuelven los que toca repasar, con casos nuevos."}
          </p>
          {deck === "today" && (
            <Button
              variant="quiet"
              onClick={() =>
                show(
                  session(
                    { ...learn, perDay: learn.perDay + 99 },
                    today(),
                  ).slice(0, learn.perDay),
                )
              }
            >
              Adelantar {learn.perDay} más
            </Button>
          )}
        </section>
      )}
    </div>
  );
}
