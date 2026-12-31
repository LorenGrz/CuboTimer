import { useEffect, useEffectEvent, useRef, useState } from "react";
import { SOLVED } from "@/lib/learn/cube";
import type { Point } from "@/lib/learn/draw";
import {
  looksBack,
  openCamera,
  SLOW_MS,
  SLOW_TEXT,
  watch,
  WORK,
  type CameraError,
} from "@/lib/learn/vision/camera";
import type { Frame } from "@/lib/learn/vision/color";
import type { View } from "@/lib/learn/vision/pose";
import { Button } from "@/components/ui";
import { Cube3D } from "./Cube3D";
import { useLive, useWatcher } from "./useWatcher";

const CAMERA_ERROR: Record<CameraError, string> = {
  denied:
    "No hay permiso para usar la cámara. Activalo en el navegador y probá de nuevo.",
  missing: "No encontré ninguna cámara.",
  busy: "Otra app está usando la cámara. Cerrala y probá de nuevo.",
  unsupported: "Este navegador no deja usar la cámara acá.",
};

function message(e: unknown): string {
  const why = e instanceof Error ? e.message : "";
  return why in CAMERA_ERROR
    ? CAMERA_ERROR[why as CameraError]
    : CAMERA_ERROR.missing;
}

/** Where a point of the picture is on the page. */
export type OnPage = (p: Point) => Point;

/**
 * The camera, on in every section, with a side of the cube outlined wherever it is. Nothing is drawn, nor
 * said, when there is no cube.
 */
export function Camera({ view, id }: { view: View; id: string }) {
  const watcher = useWatcher();
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const [stuck, setStuck] = useState(false);
  const [error, setError] = useState("");
  const [round, setRound] = useState(0);
  const { reflected } = useLive();
  // As in a mirror whenever it looks at the solver, whatever the settings say.
  const [mirrored, setMirrored] = useState(true);

  const look = useEffectEvent((img: Frame) => {
    const { outline } = watcher.read(img);
    const c = overlay.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    const k = 3;
    if (c.width !== WORK.width * k) {
      c.width = WORK.width * k;
      c.height = WORK.height * k;
    }
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, WORK.width, WORK.height);
    if (!outline) return;
    // Rounded like the stickers, over a soft shadow so it is seen on any colour.
    const trace = (pts: readonly Point[], round: number) => {
      const half = (a: Point, b: Point) => ({
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
      });
      const last = half(pts.at(-1)!, pts[0]!);
      g.beginPath();
      g.moveTo(last.x, last.y);
      pts.forEach((p, i) => {
        const to = half(p, pts[(i + 1) % pts.length]!);
        g.arcTo(p.x, p.y, to.x, to.y, round);
        g.lineTo(to.x, to.y);
      });
      g.closePath();
    };
    const [a, b] = outline.edge as [Point, Point];
    const cell = Math.hypot(a.x - b.x, a.y - b.y) / 3;
    g.lineJoin = "round";
    g.strokeStyle = "#fff";
    g.shadowColor = "rgba(0,0,0,0.55)";
    g.shadowBlur = 5;
    g.lineWidth = 1.1;
    for (const c of outline.cells) {
      trace(c, cell * 0.2);
      g.stroke();
    }
    g.shadowBlur = 0;
  });
  const fail = useEffectEvent((e: unknown) => {
    setStuck(false);
    setError(message(e));
  });

  // The camera, on while this is on screen.
  useEffect(() => {
    let stop: (() => void) | null = null;
    let stream: MediaStream | null = null;
    let gone = false;
    const slow = setTimeout(() => setStuck(true), SLOW_MS);
    openCamera(view === "facing" ? "user" : "environment")
      .finally(() => clearTimeout(slow))
      .then(async (s) => {
        const v = video.current;
        if (gone || !v) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        setMirrored(looksBack(s));
        v.srcObject = s;
        await v.play().catch(() => {
          // Interrupted by a quick close: nothing to show.
        });
        setStuck(false);
        stop = watch(v, look);
      })
      .catch(fail);
    return () => {
      gone = true;
      clearTimeout(slow);
      stop?.();
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [view, round]);

  // Asks for it again without reloading, which would forget the cube.
  const retry = () => {
    setError("");
    setStuck(false);
    setRound((r) => r + 1);
  };
  if (error) return <NoCamera error={error} onRetry={retry} />;
  return (
    <div
      id={id}
      data-mirrored={mirrored}
      className="relative aspect-4/3 w-full overflow-hidden rounded-3xl bg-mesa lg:aspect-auto lg:h-full"
    >
      <video
        ref={video}
        muted
        playsInline
        className={`absolute inset-0 size-full object-cover ${mirrored === reflected ? "" : "-scale-x-100"}`}
      />
      <canvas
        ref={overlay}
        aria-hidden
        className={`absolute inset-0 size-full object-cover ${mirrored ? "-scale-x-100" : ""}`}
      />
      <div
        role="status"
        className="absolute inset-0 m-auto flex h-fit max-w-md flex-col items-center gap-4 px-6 text-center text-sm leading-relaxed empty:hidden"
      >
        {stuck && (
          <>
            <p>{SLOW_TEXT}</p>
            <Button variant="quiet" onClick={retry}>
              Probar de nuevo
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

/** Without a camera the cube is drawn instead, and the moves are marked by hand. */
function NoCamera({ error, onRetry }: { error: string; onRetry: () => void }) {
  const { cube } = useLive();
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl bg-mesa p-6">
      <div className="w-full max-w-72">
        <Cube3D cube={cube ?? SOLVED} label="El cubo ahora" />
      </div>
      <p role="alert" className="text-center text-sm text-hold">
        {error}
      </p>
      <Button variant="quiet" onClick={onRetry}>
        Probar de nuevo
      </Button>
    </div>
  );
}
