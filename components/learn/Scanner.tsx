import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  COLOR,
  COLOR_NAME,
  LETTERS,
  type Cube,
  type Letter,
} from "@/lib/learn/cube";
import {
  facesOf,
  readAnyTurn,
  type Faces,
  type Problem,
} from "@/lib/learn/facelets";
import {
  openCamera,
  SLOW_MS,
  SLOW_TEXT,
  watch,
  WORK,
} from "@/lib/learn/vision/camera";
import { DEFAULT_REFS, type Frame, type Refs } from "@/lib/learn/vision/color";
import { findSide } from "@/lib/learn/vision/find";
import type { View } from "@/lib/learn/vision/pose";
import { nameAll, nearest, Sides, type Side } from "@/lib/learn/vision/scan";
import { buzz } from "@/lib/sound";
import { Button } from "@/components/ui";
import { Flat, type FlatFaces } from "./Flat";
import { cameraMessage } from "./Live";
import { Stage } from "./Stage";

/** The order they are listed in; they can be shown in any. */
const ORDER: readonly Letter[] = ["F", "R", "B", "L", "U", "D"];

type Spot = { x: number; y: number; size: number; angle: number };
/** Nine stickers on their way from the camera to the drawing. */
type Flight = { id: number; from: Spot[]; to: Letter; colors: Letter[] };

const grey = (): FlatFaces =>
  Object.fromEntries(
    LETTERS.map((f) => [
      f,
      Array.from({ length: 9 }, (_, i): Letter | null => (i === 4 ? f : null)),
    ]),
  ) as unknown as FlatFaces;

function explain(p: Problem): string {
  switch (p.kind) {
    case "count":
      return `Leí ${p.n} stickers de color ${COLOR_NAME[p.color]} y tienen que ser 9.`;
    case "piece":
      return "Hay una pieza que no existe en un cubo: dos colores que no pueden ir juntos.";
    case "twist":
      return "Los colores están, pero ese cubo no se puede resolver: fijate si quedó alguna cara girada.";
  }
}

type Reading = {
  faces: FlatFaces;
  refs: Refs;
  /** How many sides are known. */
  n: number;
  missing: Letter[];
  cube: Cube | null;
  problem: Problem | null;
};

const EMPTY: Reading = {
  faces: grey(),
  refs: DEFAULT_REFS,
  n: 0,
  missing: [...ORDER],
  cube: null,
  problem: null,
};

/** What the sides read so far say of the cube. */
function understand(list: readonly Side[]): Reading & { place: Letter[] } {
  const { place, faces, refs } = nameAll(list);
  const base = {
    place,
    refs,
    n: list.length,
    missing: ORDER.filter((f) => !place.includes(f)),
    faces: { ...grey(), ...faces },
  };
  if (list.length < 6) return { ...base, cube: null, problem: null };
  const r = readAnyTurn(faces as Faces);
  // Shown straight even if some side was held turned.
  return { ...base, ...r, ...(r.cube && { faces: facesOf(r.cube) }) };
}

/** Time to see the finished drawing before going on by itself. */
const PAUSE_MS = 1600;

/**
 * Shows the cube to the camera, side by side, in any order and held any way, while it is drawn unfolded.
 * It keeps reading and putting itself right until the drawing is a real cube, and then goes on alone.
 * It also learns how the colours of this cube look in this light, which is what the tracking needs.
 */
export function Scanner({
  view,
  onCube,
  children,
}: {
  view: View;
  onCube: (cube: Cube, refs: Refs) => void;
  /** Other ways to start, under the drawing. */
  children?: ReactNode;
}) {
  const [read, setRead] = useState<Reading>(EMPTY);
  const [paint, setPaint] = useState<Letter | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [error, setError] = useState("");
  const [round, setRound] = useState(0);
  const leave = useRef<ReturnType<typeof setTimeout>>(undefined);

  const again = () => {
    clearTimeout(leave.current);
    setRead(EMPTY);
    setPaint(null);
    setError("");
    setRound((r) => r + 1);
  };

  const onSides = (
    list: Side[],
    fresh: { index: number; from: Spot[] } | null,
  ) => {
    const next = understand(list);
    setRead(next);
    if (fresh) {
      buzz(40);
      const to = next.place[fresh.index]!;
      setFlight((f) => ({
        id: (f?.id ?? 0) + 1,
        from: fresh.from,
        to,
        colors: (nameAll(list).faces[to] ?? []).slice(),
      }));
    }
    clearTimeout(leave.current);
    const { cube, refs } = next;
    if (cube) leave.current = setTimeout(() => onCube(cube, refs), PAUSE_MS);
  };

  const { cube, problem, n } = read;
  return (
    <Stage
      camera={
        error ? (
          <div className="grid aspect-4/3 place-items-center content-center gap-4 rounded-3xl bg-mesa p-6 text-center">
            <p role="alert">{error}</p>
            <Button onClick={again}>Probar de nuevo</Button>
          </div>
        ) : (
          <SideCamera
            key={`${view}-${round}`}
            view={view}
            paused={paint !== null}
            onSides={onSides}
            onError={setError}
          />
        )
      }
    >
      {flight && <Fly key={`${round}-${flight.id}`} flight={flight} />}
      <div aria-live="polite">
        <h1 className="font-display text-2xl">
          {cube
            ? "¡Ya tengo tu cubo!"
            : n === 6
              ? "Casi: alguna cara la leí mal"
              : "Mostrame las seis caras"}
        </h1>
        <p className="mt-2 text-apagado">
          {cube
            ? "Arrancamos."
            : problem
              ? `${explain(problem)} Mostrámelas otra vez, que me voy corrigiendo.`
              : n
                ? `Faltan: ${read.missing.map((f) => COLOR_NAME[f]).join(", ")}.`
                : "En cualquier orden y como te quede cómodo."}
        </p>
      </div>
      <Flat
        faces={read.faces}
        className="max-w-xl"
        onPaint={
          paint
            ? (f, i) => {
                const faces = {
                  ...read.faces,
                  [f]: read.faces[f].map((c, j) => (j === i ? paint : c)),
                };
                setRead({ ...read, faces, ...readAnyTurn(faces as Faces) });
              }
            : undefined
        }
      />
      {paint && (
        <div role="radiogroup" aria-label="Color" className="flex gap-2">
          {LETTERS.map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={l === paint}
              aria-label={COLOR_NAME[l]}
              onClick={() => setPaint(l)}
              style={{ background: COLOR[l] }}
              className="size-11 rounded-xl aria-checked:outline-3 aria-checked:outline-offset-2 aria-checked:outline-texto"
            />
          ))}
        </div>
      )}
      {n > 0 && (
        <div className="flex flex-wrap gap-3">
          <Button variant="quiet" onClick={again}>
            Empezar de nuevo
          </Button>
          {n === 6 &&
            (paint ? (
              cube && (
                <Button onClick={() => onCube(cube, read.refs)}>
                  Listo, arrancar
                </Button>
              )
            ) : (
              <Button
                variant="quiet"
                onClick={() => {
                  clearTimeout(leave.current);
                  setPaint("U");
                }}
              >
                Corregir a mano
              </Button>
            ))}
        </div>
      )}
      {n < 6 && children}
    </Stage>
  );
}

/** The nine stickers leave the camera and land on the drawing, one after another. */
function Fly({ flight }: { flight: Flight }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40">
      {flight.colors.map((c, i) => {
        const from = flight.from[i]!;
        return (
          <span
            key={i}
            style={{
              background: COLOR[c],
              left: from.x - from.size / 2,
              top: from.y - from.size / 2,
              width: from.size,
              height: from.size,
            }}
            className="absolute rounded-[18%] opacity-0 shadow-[0_8px_30px_rgba(0,0,0,0.5)]"
            ref={(el) => {
              const end = document
                .querySelector(`[data-cell="${flight.to}${i}"]`)
                ?.getBoundingClientRect();
              if (
                !el ||
                !end ||
                window.matchMedia("(prefers-reduced-motion: reduce)").matches
              )
                return;
              const dx = end.x + end.width / 2 - from.x;
              const dy = end.y + end.height / 2 - from.y;
              const k = end.width / from.size;
              const fly = el.animate(
                [
                  {
                    transform: `rotate(${from.angle}deg)`,
                    opacity: 1,
                  },
                  {
                    transform: `translate(${dx * 0.15}px, ${dy * 0.15 - 40}px) rotate(${from.angle * 0.5}deg) scale(1.18)`,
                    opacity: 1,
                    offset: 0.3,
                  },
                  {
                    transform: `translate(${dx}px, ${dy}px) scale(${k})`,
                    opacity: 1,
                  },
                ],
                {
                  duration: 680,
                  delay: i * 35,
                  easing: "cubic-bezier(0.5, 0, 0.2, 1)",
                },
              );
              return () => fly.cancel();
            }}
          />
        );
      })}
    </div>
  );
}

/** The camera: marks the side it finds wherever it is, and hands it over once it is sure. */
function SideCamera({
  view,
  paused,
  onSides,
  onError,
}: {
  view: View;
  paused: boolean;
  /** Every side known, when one is new, was put right or the average moved. */
  onSides: (
    list: Side[],
    fresh: { index: number; from: Spot[] } | null,
  ) => void;
  onError: (message: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const [sides] = useState(() => new Sides());
  const calm = useRef(0);
  const [note, setNote] = useState("Abriendo la cámara…");
  const mirrored = view === "facing";

  const look = useEffectEvent((img: Frame) => {
    const c = overlay.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    const found = paused ? null : findSide(img);
    const event = sides.push(found);
    const k = 2;
    if (c.width !== WORK.width * k) {
      c.width = WORK.width * k;
      c.height = WORK.height * k;
    }
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, WORK.width, WORK.height);
    if (!found) return;
    const css = getComputedStyle(c);
    const { right: u, down: v, cells } = found;
    cells.forEach(({ at, color: lab }) => {
      const corner = (a: number, b: number) =>
        [at.x + a * u.x + b * v.x, at.y + a * u.y + b * v.y] as const;
      g.beginPath();
      g.moveTo(...corner(-0.4, -0.4));
      g.lineTo(...corner(0.4, -0.4));
      g.lineTo(...corner(0.4, 0.4));
      g.lineTo(...corner(-0.4, 0.4));
      g.closePath();
      g.fillStyle = css.getPropertyValue(COLOR[nearest(lab)].slice(4, -1));
      g.globalAlpha = 0.35 + 0.6 * sides.progress;
      g.fill();
      g.globalAlpha = 1;
      g.lineWidth = 2;
      g.lineJoin = "round";
      g.strokeStyle = "#fff";
      g.stroke();
    });
    if (!event) return;
    if (!event.fresh) {
      // The average moves a little with each frame: look at it again now and then.
      if (++calm.current % 15 === 0 && sides.list.length === 6)
        onSides(sides.list, null);
      return;
    }
    // Where each sticker is on the page, for the flight.
    const box = c.getBoundingClientRect();
    const scale = box.width / WORK.width;
    onSides(sides.list, {
      index: event.index,
      from: cells.map(({ at }) => ({
        x: box.x + (mirrored ? WORK.width - at.x : at.x) * scale,
        y: box.y + at.y * scale,
        size: Math.hypot(u.x, u.y) * 0.85 * scale,
        angle: ((Math.atan2(u.y, u.x) * 180) / Math.PI) * (mirrored ? -1 : 1),
      })),
    });
  });
  const fail = useEffectEvent((e: unknown) => onError(cameraMessage(e)));

  // The camera, on while this is on screen.
  useEffect(() => {
    let stop: (() => void) | null = null;
    let stream: MediaStream | null = null;
    let gone = false;
    const slow = setTimeout(() => setNote(SLOW_TEXT), SLOW_MS);
    openCamera(view === "facing" ? "user" : "environment")
      .finally(() => clearTimeout(slow))
      .then(async (s) => {
        const v = video.current;
        if (gone || !v) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        v.srcObject = s;
        await v.play().catch(() => {
          // Interrupted by a quick close: nothing to show.
        });
        setNote("");
        stop = watch(v, look);
      })
      .catch(fail);
    return () => {
      gone = true;
      clearTimeout(slow);
      stop?.();
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [view]);

  const mirror = mirrored ? "-scale-x-100" : "";
  return (
    <div className="relative aspect-4/3 w-full overflow-hidden rounded-3xl bg-mesa">
      <video
        ref={video}
        muted
        playsInline
        className={`size-full object-cover ${mirror}`}
      />
      <canvas
        ref={overlay}
        aria-hidden
        className={`absolute inset-0 size-full ${mirror}`}
      />
      <p
        role="status"
        className="absolute inset-x-3 bottom-3 rounded-2xl bg-black/65 px-4 py-2 text-center text-sm text-white empty:hidden"
      >
        {note}
      </p>
    </div>
  );
}
