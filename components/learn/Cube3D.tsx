import { useEffect, useEffectEvent, useRef, useState } from "react";
import { COLOR, LETTERS, turn, type Cube, type Letter } from "@/lib/learn/cube";
import {
  axesOf,
  drawArrow,
  onPicture,
  polygons,
  type Turning,
} from "@/lib/learn/draw";
import { arc } from "@/lib/learn/explain";
import type { Pose } from "@/lib/learn/vision/pose";

const TURN_MS = 260;
const START = { yaw: 0.68, pitch: 0.52 };

/**
 * The cube in 3D, turned with a finger or the mouse. A change of `cube` that is one turn (`last`) of the
 * one on screen is animated; any other is shown at once. `next` draws the arrow of the move to make.
 */
export function Cube3D({
  cube,
  last,
  next,
  mark,
  label = "Cubo",
  className = "",
}: {
  cube: Cube;
  /** The move that led to `cube`. */
  last?: string | undefined;
  next?: string | undefined;
  /** Stickers (by identity) to keep in colour; the rest go grey. */
  mark?: ((sticker: number) => boolean) | undefined;
  label?: string;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shown = useRef<Cube>(cube);
  const [angle, setAngle] = useState(START);
  const drag = useRef<{ x: number; y: number } | null>(null);

  const draw = useEffectEvent((from: Cube, turning?: Turning) => {
    const c = canvas.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    const k = window.devicePixelRatio || 1;
    const size = Math.round(c.clientWidth * k);
    if (!size) return;
    if (c.width !== size) c.width = c.height = size;
    const css = getComputedStyle(c);
    const paint = Object.fromEntries(
      LETTERS.map((l) => [l, css.getPropertyValue(COLOR[l].slice(4, -1))]),
    ) as Record<Letter, string>;
    const grey = css.getPropertyValue("--veta");
    const pose: Pose = {
      x: size / 2,
      y: size / 2,
      size: size * 0.186,
      ...angle,
      roll: 0,
    };
    g.clearRect(0, 0, size, size);
    g.lineJoin = "round";
    for (const p of polygons(from, pose, 0, turning)) {
      g.beginPath();
      p.pts.forEach((q, i) => {
        if (i) g.lineTo(q.x, q.y);
        else g.moveTo(q.x, q.y);
      });
      g.closePath();
      const plain = p.color && mark && !mark(from[p.index]!);
      g.fillStyle = p.color ? (plain ? grey : paint[p.color]) : "#0b0b0d";
      g.strokeStyle = g.fillStyle;
      g.lineWidth = p.color ? size * 0.012 : size * 0.004;
      g.fill();
      g.stroke();
    }
    if (next && !turning) {
      const axes = axesOf(pose, 0);
      drawArrow(
        g,
        arc(next).map((p) => onPicture(axes, p)),
        pose.size,
        css.getPropertyValue("--texto"),
      );
    }
  });

  // The canvas is an outside system: it is drawn after each render, and frame by frame while a turn runs.
  useEffect(() => {
    const from = shown.current;
    shown.current = cube;
    const animate =
      last !== undefined &&
      turn(from, last).join() === cube.join() &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!animate) {
      draw(cube);
      return;
    }
    const t0 = performance.now();
    let id = 0;
    const tick = () => {
      const t = (performance.now() - t0) / TURN_MS;
      if (t >= 1) {
        draw(cube);
        return;
      }
      draw(from, { move: last, t: 1 - (1 - t) ** 3 });
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, [cube, last, next, mark, angle]);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ro = new ResizeObserver(() => draw(shown.current));
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label={label}
      className={`aspect-square w-full cursor-grab touch-none active:cursor-grabbing ${className}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        const { yaw, pitch } = angle;
        setAngle({
          yaw: yaw - (e.clientX - drag.current.x) * 0.012,
          pitch: Math.max(
            -1.4,
            Math.min(1.4, pitch + (e.clientY - drag.current.y) * 0.012),
          ),
        });
        drag.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onDoubleClick={() => setAngle(START)}
    />
  );
}
