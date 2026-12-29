import { useEffect, useEffectEvent, useRef, useState } from "react";
import { SOLVED } from "@/lib/learn/cube";
import { drawArrow, onPicture, type Point } from "@/lib/learn/draw";
import { arc } from "@/lib/learn/explain";
import {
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
import { spy } from "./spy";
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
 * The camera, on in every section, with the cube outlined wherever it is and an arrow for the next
 * move. Nothing is drawn, nor said, when there is no cube.
 */
export function Camera({ view, id }: { view: View; id: string }) {
  const watcher = useWatcher();
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [round, setRound] = useState(0);
  const mirrored = view === "facing";

  const look = useEffectEvent((img: Frame) => {
    const t = performance.now();
    const seen = watcher.read(img);
    spy(img, seen, watcher, performance.now() - t);
    const { outline } = seen;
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
    const trace = (pts: readonly Point[]) => {
      g.beginPath();
      for (const p of pts) g.lineTo(p.x, p.y);
      g.closePath();
    };
    g.lineJoin = "round";
    g.strokeStyle = "#fff";
    g.lineWidth = 1.4;
    for (const cell of outline.cells) {
      trace(cell);
      g.stroke();
    }
    g.lineWidth = 2;
    trace(outline.edge);
    g.stroke();
    const { next } = watcher;
    const { axes, towards } = watcher.axes(outline);
    if (next && axes) {
      const size = Math.max(
        ...[axes.x, axes.y, axes.z].map((p) => Math.hypot(p.x, p.y)),
      );
      // It grows from where to push to where it goes, again and again.
      const t = (performance.now() % 1100) / 700;
      drawArrow(
        g,
        arc(next, towards).map((p) => onPicture(axes, p)),
        size,
        "#fff",
        Math.min(1, 0.3 + t),
      );
    }
  });
  const fail = useEffectEvent((e: unknown) => {
    setNote("");
    setError(message(e));
  });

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
  }, [view, round]);

  if (error)
    return (
      <NoCamera
        error={error}
        onRetry={() => {
          setError("");
          setRound((r) => r + 1);
        }}
      />
    );
  const mirror = mirrored ? "-scale-x-100" : "";
  return (
    <div
      id={id}
      className="relative aspect-4/3 w-full lg:max-w-[calc((100dvh-6rem)*4/3)] overflow-hidden rounded-3xl bg-mesa"
    >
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

/** Without a camera the cube is drawn instead, and the moves are marked by hand. */
function NoCamera({ error, onRetry }: { error: string; onRetry: () => void }) {
  const { cube } = useLive();
  const watcher = useWatcher();
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl bg-mesa p-6">
      <div className="w-full max-w-72">
        <Cube3D
          cube={cube ?? SOLVED}
          next={watcher.next}
          label="El cubo ahora"
        />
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
