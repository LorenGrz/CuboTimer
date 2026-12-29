import { useEffect, useEffectEvent, useRef, useState } from "react";

import { COLOR, type Cube, type Letter } from "@/lib/learn/cube";
import { drawArrow, polygons } from "@/lib/learn/draw";
import { arc } from "@/lib/learn/explain";
import {
  openCamera,
  watch,
  WORK,
  type CameraError,
} from "@/lib/learn/vision/camera";
import type { Refs } from "@/lib/learn/vision/color";
import { Follower, type FollowEvent } from "@/lib/learn/vision/follow";
import { guidePose, type View } from "@/lib/learn/vision/pose";

const CAMERA_ERROR: Record<CameraError, string> = {
  denied:
    "No hay permiso para usar la cámara. Activalo en el navegador y probá de nuevo.",
  missing: "No encontré ninguna cámara.",
  busy: "Otra app está usando la cámara. Cerrala y probá de nuevo.",
  unsupported: "Este navegador no deja usar la cámara acá.",
};

/** What to tell the person when the camera does not open. */
export function cameraMessage(e: unknown): string {
  const why = e instanceof Error ? e.message : "";
  return why in CAMERA_ERROR
    ? CAMERA_ERROR[why as CameraError]
    : CAMERA_ERROR.missing;
}

/** What the camera follows: a cube and the moves to make from it. `id` changes when it starts over. */
export type Track = {
  id: number;
  start: Cube;
  plan: readonly string[];
  done: number;
};

/** The camera picture with the cube it sees drawn on top and an arrow for the next move. */
export function Live({
  track,
  next,
  view,
  refs,
  onEvents,
  onError,
}: {
  track: Track;
  next?: string | undefined;
  view: View;
  refs?: Refs | undefined;
  onEvents: (events: FollowEvent[]) => void;
  onError: (message: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const follower = useRef<Follower>(undefined);
  const [state, setState] = useState<"off" | "search" | "on">("off");

  const paint = useEffectEvent((quality: number) => {
    const c = overlay.current;
    const g = c?.getContext("2d");
    const f = follower.current;
    if (!c || !g || !f) return;
    const k = 2;
    if (c.width !== WORK.width * k) {
      c.width = WORK.width * k;
      c.height = WORK.height * k;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.scale(k, k);
    const { locked, pose } = f.tracker;
    const css = getComputedStyle(c);
    const color = (l: Letter) => css.getPropertyValue(COLOR[l].slice(4, -1));
    const at = locked ? pose : guidePose(WORK.width, WORK.height);
    const pulse = 0.4 + 0.2 * Math.sin(performance.now() / 350);
    for (const p of polygons(f.now, at, view)) {
      if (!p.color) continue;
      g.beginPath();
      p.pts.forEach((q, i) => {
        if (i) g.lineTo(q.x, q.y);
        else g.moveTo(q.x, q.y);
      });
      g.closePath();
      if (locked) {
        g.strokeStyle = `rgba(255,255,255,${0.25 + 0.6 * quality})`;
        g.lineWidth = 1;
        g.stroke();
      } else {
        // The ghost to line the cube up with.
        g.globalAlpha = pulse;
        g.fillStyle = color(p.color);
        g.fill();
        g.globalAlpha = 1;
      }
    }
    if (locked && next) drawArrow(g, arc(next, view), pose, view, "#fff");
  });

  const hear = useEffectEvent((events: FollowEvent[]) => onEvents(events));
  const fail = useEffectEvent((e: unknown) => {
    onError(cameraMessage(e));
  });
  const begin = useEffectEvent(() => {
    follower.current = new Follower(
      track.start,
      track.plan,
      view,
      WORK.width,
      WORK.height,
      refs,
    );
    follower.current.jump(track.done);
  });

  // The camera, on while this is on screen.
  useEffect(() => {
    let stop: (() => void) | null = null;
    let stream: MediaStream | null = null;
    let gone = false;
    begin();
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
        setState("search");
        stop = watch(v, (img) => {
          const f = follower.current;
          if (!f) return;
          const { reading, events } = f.read(img);
          setState(f.tracker.locked ? "on" : "search");
          paint(reading.quality);
          if (events.length) hear(events);
        });
      })
      .catch(fail);
    return () => {
      gone = true;
      stop?.();
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [view]);

  // Another plan, or a jump made by hand: tell the follower.
  const sync = useEffectEvent(() => {
    const f = follower.current;
    if (!f) return;
    if (f.id !== track.id) f.setPlan(track.start, track.plan, track.id);
    if (f.progress.done !== track.done) f.jump(track.done);
  });
  useEffect(() => sync(), [track.id, track.done]);

  const mirror = view === "facing" ? "-scale-x-100" : "";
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
        className={`absolute inset-0 size-full ${mirror}`}
        aria-hidden
      />
      <p
        role="status"
        className="absolute inset-x-3 bottom-3 rounded-2xl bg-black/65 px-4 py-2 text-center text-sm text-white empty:hidden"
      >
        {state === "off"
          ? "Abriendo la cámara…"
          : state === "search"
            ? "Poné el cubo sobre el dibujo, con los mismos colores, hasta que lo enganche."
            : ""}
      </p>
      {state === "on" && (
        <span
          className="absolute top-3 left-3 size-3 rounded-full bg-go"
          role="img"
          aria-label="Siguiendo el cubo"
        />
      )}
    </div>
  );
}
