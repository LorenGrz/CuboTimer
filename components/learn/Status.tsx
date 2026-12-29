import { useEffect, useEffectEvent, useRef, useState } from "react";
import { PHASES, phasesOf, type PhaseName } from "@/lib/learn/coach";
import {
  COLOR,
  COLOR_NAME,
  LETTERS,
  type Cube,
  type Letter,
} from "@/lib/learn/cube";
import { readAnyTurn, type Faces, type Problem } from "@/lib/learn/facelets";
import { WORK } from "@/lib/learn/vision/camera";
import type { Fresh } from "@/lib/learn/vision/eye";
import type { View } from "@/lib/learn/vision/pose";
import { Button } from "@/components/ui";
import { Flat, type FlatFaces } from "./Flat";
import { useLive, useWatcher } from "./useWatcher";

export const CAMERA_ID = "camara";

/** The cube as it is right now: how far it is and its drawing. */
export function Status({ view }: { view: View }) {
  const { cube, known, fresh, phase } = useLive();
  const watcher = useWatcher();
  const [paint, setPaint] = useState<FlatFaces | null>(null);
  const [color, setColor] = useState<Letter>("U");
  const faces = paint ?? known.faces;
  // Read whole and it was not a cube: let them put it right by hand.
  const stuck = !known.whole && known.problem !== null;
  return (
    <section
      aria-label="Tu cubo"
      className="flex flex-col gap-4 rounded-3xl bg-mesa p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center gap-6">
        <Flat
          faces={faces}
          dim={known.whole ? known.missing : []}
          className={`w-full shrink ${cube ? "max-w-60" : "max-w-md"}`}
          onPaint={
            paint
              ? (f, i) => {
                  const next = {
                    ...paint,
                    [f]: paint[f].map((c, j) => (j === i ? color : c)),
                  };
                  const read = readAnyTurn(next as Faces);
                  setPaint(read.cube ? null : next);
                  if (read.cube) watcher.assume(read.cube);
                }
              : undefined
          }
        />
        {cube && phase === "f2l" && <Pairs cube={cube} />}
      </div>
      {known.whole && known.missing.length > 0 && (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          Algo cambió y no lo vi entero. Mostrame
          {known.missing.map((f) => (
            <span
              key={f}
              role="img"
              aria-label={COLOR_NAME[f]}
              style={{ background: COLOR[f] }}
              className="size-5 rounded-md"
            />
          ))}
        </p>
      )}
      {paint ? (
        <div role="radiogroup" aria-label="Color" className="flex gap-2">
          {LETTERS.map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={l === color}
              aria-label={COLOR_NAME[l]}
              onClick={() => setColor(l)}
              style={{ background: COLOR[l] }}
              className="size-10 rounded-xl transition hover:scale-110 active:scale-95 aria-checked:outline-3 aria-checked:outline-offset-2 aria-checked:outline-texto"
            />
          ))}
        </div>
      ) : (
        stuck && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-80 text-sm text-apagado">
              {known.problem && explain(known.problem)} Seguí mostrándolo, que
              se corrige solo.
            </p>
            <Button variant="quiet" onClick={() => setPaint(known.faces)}>
              Corregir a mano
            </Button>
          </div>
        )
      )}
      {fresh && (
        <Fly key={fresh.id} fresh={fresh} mirrored={view === "facing"} />
      )}
    </section>
  );
}

function explain(p: Problem): string {
  switch (p.kind) {
    case "count":
      return `Leí ${p.n} casillas de color ${COLOR_NAME[p.color]} y tienen que ser 9.`;
    case "piece":
      return "Alguna casilla la leí mal.";
    case "twist":
      return "Los colores están, pero alguna cara la leí mal.";
  }
}

const STEPS: { id: PhaseName; name: string }[] = [
  { id: "cross", name: "Cruz" },
  { id: "f2l", name: "F2L" },
  { id: "oll", name: "Orientar" },
  { id: "pll", name: "Permutar" },
];

/** The four phases of the method, lit as they get done on the real cube. */
export function Bar() {
  const { cube, phase } = useLive();
  const pairs = cube && phasesOf(cube).pairs;
  const at = phase ? PHASES.indexOf(phase) : -1;
  return (
    <ol className="grid grid-cols-4 gap-2" aria-label="Fases">
      {STEPS.map(({ id, name }, i) => {
        const done = at > i;
        const now = at === i;
        return (
          <li
            key={id}
            aria-current={now ? "step" : undefined}
            className="flex flex-col gap-2"
          >
            <span className="flex h-2 gap-1">
              {(id === "f2l" ? [0, 1, 2, 3] : [0]).map((k) => {
                const pair = id === "f2l" ? pairs?.[k] : undefined;
                const lit = done || (now && pair?.done);
                return (
                  <span
                    key={k}
                    title={
                      pair &&
                      `Pareja ${pair.colors.map((c) => COLOR_NAME[c]).join("-")}${pair.done ? ", lista" : ""}`
                    }
                    className={`h-full flex-1 rounded-full transition-colors duration-500 ${lit ? "bg-go" : now ? "breathe bg-texto" : "bg-veta"}`}
                  />
                );
              })}
            </span>
            <span
              className={`text-sm transition-colors ${now ? "font-semibold text-texto" : done ? "text-go" : "text-apagado"}`}
            >
              {name}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** The four pairs, with the ones already in. */
function Pairs({ cube }: { cube: Cube }) {
  return (
    <ul
      className="grid grid-cols-2 gap-x-5 gap-y-2 text-sm"
      aria-label="Parejas"
    >
      {phasesOf(cube).pairs.map(({ colors, done }) => (
        <li
          key={colors.join("")}
          className={`flex items-center gap-2 transition-opacity duration-500 ${done ? "" : "opacity-50"}`}
        >
          <span className="flex overflow-hidden rounded-md">
            {colors.map((c) => (
              <span
                key={c}
                style={{ background: COLOR[c] }}
                className="size-4"
              />
            ))}
          </span>
          {done ? "Lista" : "Falta"}
        </li>
      ))}
    </ul>
  );
}

/** The nine stickers leave the camera and land on the drawing, one after another. */
function Fly({ fresh, mirrored }: { fresh: Fresh; mirrored: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const start = useEffectEvent(() => {
    const { side, found } = fresh;
    const camera = document.getElementById(CAMERA_ID)?.getBoundingClientRect();
    if (
      !camera ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return [];
    const k = camera.width / WORK.width;
    const { x: ux, y: uy } = found.right;
    const size = Math.hypot(ux, uy) * 0.85 * k;
    const angle = ((Math.atan2(uy, ux) * 180) / Math.PI) * (mirrored ? -1 : 1);
    return [...(box.current?.children ?? [])].flatMap((el, i) => {
      const end = document
        .querySelector(`[data-cell="${side}${i}"]`)
        ?.getBoundingClientRect();
      if (!end) return [];
      const { at } = found.cells[i]!;
      const x = camera.x + (mirrored ? WORK.width - at.x : at.x) * k;
      const y = camera.y + at.y * k;
      const to = (px: number, py: number, s: number, a: number) =>
        `translate(${px - size / 2}px, ${py - size / 2}px) rotate(${a}deg) scale(${s})`;
      const same = { width: `${size}px`, height: `${size}px`, opacity: 1 };
      return el.animate(
        [
          { ...same, transform: to(x, y, 1, angle) },
          { ...same, transform: to(x, y - 30, 1.15, angle / 2), offset: 0.25 },
          {
            ...same,
            transform: to(
              end.x + end.width / 2,
              end.y + end.height / 2,
              end.width / size,
              0,
            ),
          },
        ],
        {
          duration: 620,
          delay: i * 30,
          easing: "cubic-bezier(0.5, 0, 0.2, 1)",
        },
      );
    });
  });
  // Once, when it appears: drawing the page again does not make them fly again.
  useEffect(() => {
    const flights = start();
    return () => {
      flights.forEach((f) => f.cancel());
    };
  }, []);
  return (
    <div
      ref={box}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-40"
    >
      {fresh.colors.map((c, i) => (
        <span
          key={i}
          style={{ background: COLOR[c] }}
          className="absolute top-0 left-0 rounded-[18%] opacity-0 shadow-[0_8px_30px_rgba(0,0,0,0.5)]"
        />
      ))}
    </div>
  );
}
