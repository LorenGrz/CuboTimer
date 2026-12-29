import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  COLOR,
  COLOR_NAME,
  LETTERS,
  type Cube,
  type Letter,
} from "@/lib/learn/cube";
import { readAnyTurn, type Faces, type Problem } from "@/lib/learn/facelets";
import { openCamera, watch, WORK } from "@/lib/learn/vision/camera";
import { distance2, type Refs } from "@/lib/learn/vision/color";
import type { View } from "@/lib/learn/vision/pose";
import {
  guide,
  name54,
  nearest,
  readSide,
  same,
  type Side,
} from "@/lib/learn/vision/scan";
import { buzz } from "@/lib/sound";
import { Button } from "@/components/ui";
import { cameraMessage } from "./Live";

const ORDER: { f: Letter; how: string }[] = [
  { f: "F", how: "Mostrá la cara azul, con el amarillo arriba." },
  { f: "R", how: "Girá el cubo a la izquierda: cara roja, amarillo arriba." },
  { f: "B", how: "Otra vez a la izquierda: cara verde, amarillo arriba." },
  { f: "L", how: "Una más: cara naranja, amarillo arriba." },
  { f: "U", how: "Volvé a la azul e inclinalo: cara amarilla, azul abajo." },
  { f: "D", how: "Al revés: cara blanca, azul arriba." },
];
/** Frames a side has to hold still. */
const STILL = 9;

const blank = (): Faces =>
  Object.fromEntries(
    LETTERS.map((f) => [f, Array<Letter>(9).fill(f)]),
  ) as Faces;

function explain(p: Problem): string {
  switch (p.kind) {
    case "count":
      return `Hay ${p.n} stickers de color ${COLOR_NAME[p.color]} y tienen que ser 9.`;
    case "piece":
      return "Hay una pieza que no existe en un cubo: dos colores que no pueden ir juntos. Revisá los marcados.";
    case "twist":
      return "Los colores están, pero ese cubo no se puede resolver: revisá si quedó alguna cara girada o si hay una pieza torcida.";
  }
}

/** Reads the cube side by side with the camera; what it got can be fixed by hand, or painted whole. */
export function Scanner({
  view,
  camera,
  onCube,
}: {
  view: View;
  camera: boolean;
  onCube: (cube: Cube, refs?: Refs) => void;
}) {
  const [mode, setMode] = useState<"scan" | "edit">(camera ? "scan" : "edit");
  const [faces, setFaces] = useState<Faces>(blank);
  const [refs, setRefs] = useState<Refs>();
  const [error, setError] = useState("");

  const finish = (f: Faces, r?: Refs) => {
    const read = readAnyTurn(f);
    if (read.cube) onCube(read.cube, r);
    else {
      setFaces(f);
      setMode("edit");
    }
  };

  if (mode === "scan")
    return (
      <Sides
        view={view}
        onDone={(sides) => {
          const { faces: f, refs: r } = name54(sides);
          setRefs(r);
          finish(f, r);
        }}
        onError={(m) => {
          setError(m);
          setMode("edit");
        }}
        onPaint={() => setMode("edit")}
      />
    );
  return (
    <div className="flex flex-col gap-4">
      {error && (
        <p role="alert" className="text-hold">
          {error}
        </p>
      )}
      <Editor faces={faces} onChange={setFaces} />
      <Fix faces={faces} onReady={() => finish(faces, refs)} />
      <Button
        variant="quiet"
        onClick={() => {
          setError("");
          setMode("scan");
        }}
      >
        Escanear con la cámara
      </Button>
    </div>
  );
}

function Fix({ faces, onReady }: { faces: Faces; onReady: () => void }) {
  const { problem } = readAnyTurn(faces);
  return problem ? (
    <p role="status">{explain(problem)}</p>
  ) : (
    <Button onClick={onReady}>Listo, ese es mi cubo</Button>
  );
}

function Sides({
  view,
  onDone,
  onError,
  onPaint,
}: {
  view: View;
  onDone: (sides: Record<Letter, Side>) => void;
  onError: (m: string) => void;
  onPaint: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const got = useRef<Side[]>([]);
  const hold = useRef<{ side: Side; n: number } | null>(null);
  const [n, setN] = useState(0);
  const [twice, setTwice] = useState(false);

  const read = useEffectEvent((side: Side | null) => {
    const c = overlay.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    if (c.width !== WORK.width * 2) {
      c.width = WORK.width * 2;
      c.height = WORK.height * 2;
    }
    const css = getComputedStyle(c);
    const at = guide(c.width, c.height);
    const cell = at.size / 3;
    g.clearRect(0, 0, c.width, c.height);
    const progress = (hold.current?.n ?? 0) / STILL;
    for (let i = 0; i < 9; i++) {
      const x = at.x + (i % 3) * cell;
      const y = at.y + Math.floor(i / 3) * cell;
      g.lineWidth = 4;
      g.strokeStyle = side ? `rgba(31,194,111,${0.4 + progress})` : "#fff";
      g.strokeRect(x + 6, y + 6, cell - 12, cell - 12);
      const lab = side?.[i];
      if (!lab) continue;
      g.fillStyle = css.getPropertyValue(COLOR[nearest(lab)].slice(4, -1));
      g.fillRect(x + 14, y + 14, 26, 26);
    }
    if (!side) {
      hold.current = null;
      return;
    }
    if (hold.current && same(hold.current.side, side)) hold.current.n++;
    else hold.current = { side, n: 1 };
    if (hold.current.n < STILL) return;
    // The same side again: its centre is one already taken.
    const again = got.current.some((s) => distance2(s[4]!, side[4]!) < 13 ** 2);
    // Right after a capture it is still there; say it only if it stays.
    setTwice(again && hold.current.n > 60);
    if (again) return;
    hold.current = null;
    got.current = [...got.current, side];
    setN(got.current.length);
    buzz(40);
    if (got.current.length === 6)
      onDone(
        Object.fromEntries(
          ORDER.map(({ f }, i) => [f, got.current[i]!]),
        ) as Record<Letter, Side>,
      );
  });
  const fail = useEffectEvent((e: unknown) => {
    onError(cameraMessage(e));
  });

  // The camera, on while this is on screen.
  useEffect(() => {
    let stop: (() => void) | null = null;
    let stream: MediaStream | null = null;
    let gone = false;
    openCamera(view === "facing" ? "user" : "environment")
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
        stop = watch(v, (img) => read(readSide(img)));
      })
      .catch(fail);
    return () => {
      gone = true;
      stop?.();
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [view]);

  const mirror = view === "facing" ? "-scale-x-100" : "";
  const now = ORDER[Math.min(n, 5)]!;
  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-center">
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
      </div>
      <div className="flex flex-col gap-5">
        <div className="flex gap-2">
          {ORDER.map(({ f }, i) => (
            <span
              key={f}
              style={{ background: COLOR[f], opacity: i < n ? 1 : 0.25 }}
              className={`size-9 rounded-lg ${i === n ? "outline-2 outline-offset-2 outline-texto" : ""}`}
            />
          ))}
        </div>
        <p className="text-sm text-apagado">Cara {Math.min(n + 1, 6)} de 6</p>
        <p aria-live="polite" className="font-display text-2xl">
          {now.how}
        </p>
        <p className="text-apagado">
          Llená la grilla con la cara y quedate quieto: se saca sola.
          {twice && " Esa cara ya la tengo, mostrá la que sigue."}
        </p>
        <div className="flex gap-3">
          <Button
            variant="quiet"
            disabled={!n}
            className="disabled:opacity-40"
            onClick={() => {
              got.current = got.current.slice(0, -1);
              setN(got.current.length);
            }}
          >
            Repetir la anterior
          </Button>
          <Button variant="quiet" onClick={onPaint}>
            Pintarlo a mano
          </Button>
        </div>
      </div>
    </div>
  );
}

const SPOT: Record<Letter, [number, number]> = {
  U: [1, 0],
  L: [0, 1],
  F: [1, 1],
  R: [2, 1],
  B: [3, 1],
  D: [1, 2],
};

/** The cube unfolded: pick a colour, tap the stickers. */
function Editor({
  faces,
  onChange,
}: {
  faces: Faces;
  onChange: (f: Faces) => void;
}) {
  const [color, setColor] = useState<Letter>("U");
  return (
    <div className="flex flex-col gap-4">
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
            className="size-11 rounded-xl aria-checked:outline-3 aria-checked:outline-offset-2 aria-checked:outline-texto"
          />
        ))}
      </div>
      <div className="grid max-w-2xl grid-cols-4 grid-rows-3 gap-1.5">
        {LETTERS.map((f) => (
          <div
            key={f}
            style={{ gridColumn: SPOT[f][0] + 1, gridRow: SPOT[f][1] + 1 }}
            className="grid grid-cols-3 gap-0.5"
          >
            {faces[f].map((c, i) => (
              <button
                key={i}
                type="button"
                disabled={i === 4}
                aria-label={`Cara ${COLOR_NAME[f]}, sticker ${i + 1}: ${COLOR_NAME[c]}`}
                onClick={() =>
                  onChange({
                    ...faces,
                    [f]: faces[f].map((o, j) => (j === i ? color : o)),
                  })
                }
                style={{ background: COLOR[c] }}
                className="aspect-square rounded-sm"
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
