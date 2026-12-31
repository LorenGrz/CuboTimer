import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  COLOR,
  LETTERS,
  run,
  SOLVED,
  STICKERS,
  turn,
  type Cube,
  type Letter,
} from "@/lib/learn/cube";
import {
  axesOf,
  drawArrow,
  onPicture,
  polygons,
  type Point,
  type Turning,
} from "@/lib/learn/draw";
import { arc } from "@/lib/learn/explain";
import type { Pose } from "@/lib/learn/vision/pose";

const TURN_MS = 260;
/** Every turn there is, to know the one that was made. */
const TURNS = [..."URFDLBMESurfdlbxyz"].flatMap((f) => [f, `${f}'`, `${f}2`]);
/** More turns than these waiting to be shown are not: only the colours change. */
const WAITING = 2;
/** How long the colours take to change. */
const FADE_MS = 280;
/** A side just seen comes in as its stickers land on the drawing: when the first one does, and all of it. */
const LAND_MS = 540;
const GROW_MS = 320;
const NEXT_MS = 35;
const START = { yaw: 0.68, pitch: 0.52 };

/**
 * The cube in 3D, turned with a finger or the mouse. A turn is shown as it is made; if `cube` changes more
 * than that, only the colours do, softly. `next` draws the arrow of the move to make.
 */
export function Cube3D({
  cube,
  next,
  mark,
  paint,
  label = "Cubo",
  className = "",
}: {
  cube: Cube;
  next?: string | undefined;
  /** Stickers (by identity) to keep in colour; the rest go grey. */
  mark?: ((sticker: number) => boolean) | undefined;
  /** The colour of each sticker (by identity) if it is not its own: null where it is not known yet. */
  paint?: ((sticker: number) => Letter | null) | undefined;
  label?: string;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [angle, setAngle] = useState(START);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const look = SOLVED.map((i) =>
    paint ? (paint(i) ?? "-") : STICKERS[i]!.f,
  ).join("");
  /** What is on screen: a cube, the turns still to make and since when it makes the first, and the sides coming in. */
  const motion = useRef({
    cube,
    queue: [] as string[],
    t0: 0,
    look,
    /** The colours there were in each place, while they change. */
    fade: { t0: -FADE_MS, from: [] as string[] },
    grown: { t0: 0, fresh: [] as number[] },
  });

  /** `grown` says how much of a sticker is there, from 0 to 1, and `fade` how far the colours of before are gone. */
  const draw = useEffectEvent(
    (
      from: Cube,
      turning?: Turning,
      grown?: (sticker: number) => number,
      fade?: { from: readonly string[]; k: number },
    ) => {
      const c = canvas.current;
      const g = c?.getContext("2d");
      if (!c || !g) return;
      const k = window.devicePixelRatio || 1;
      const size = Math.round(c.clientWidth * k);
      if (!size) return;
      if (c.width !== size) c.width = c.height = size;
      const css = getComputedStyle(c);
      const tints = Object.fromEntries(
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
        const id = from[p.index]!;
        const fill = (color: string, k = 1) => {
          const [a, , c] = p.pts as [Point, Point, Point];
          const [x, y] = [(a.x + c.x) / 2, (a.y + c.y) / 2];
          g.beginPath();
          for (const q of p.pts) g.lineTo(x + (q.x - x) * k, y + (q.y - y) * k);
          g.closePath();
          g.fillStyle = g.strokeStyle = color;
          g.lineWidth = p.color ? size * 0.012 : size * 0.004;
          g.fill();
          g.stroke();
        };
        if (!p.color) {
          fill("#0b0b0d");
          continue;
        }
        const letter = look[id]!;
        const plain = letter === "-" || (mark && !mark(id));
        const part = plain ? 0 : (grown?.(id) ?? 1);
        if (part < 1) fill(grey);
        if (part > 0) fill(tints[letter as Letter], part);
        const old = fade?.from[p.index];
        if (!fade || old === undefined || old === letter) continue;
        g.globalAlpha = 1 - fade.k;
        fill(old === "-" ? grey : tints[old as Letter]);
        g.globalAlpha = 1;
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
    },
  );

  /** Sets how to go from what is on screen to what has to be. */
  const aim = useEffectEvent(() => {
    const m = motion.current;
    const now = performance.now();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const end = run(m.cube, m.queue);
    if (end.join() !== cube.join()) {
      const key = cube.join();
      const one =
        !still && m.queue.length < WAITING
          ? TURNS.find((t) => turn(end, t).join() === key)
          : undefined;
      if (one) {
        if (!m.queue.length) m.t0 = now;
        m.queue.push(one);
      } else {
        m.fade = {
          t0: still ? -FADE_MS : now,
          from: end.map((i) => m.look[i]!),
        };
        m.cube = cube;
        m.queue = [];
      }
    } else {
      const fresh = [...look].flatMap((c, i) =>
        c !== "-" && m.look[i] === "-" ? [i] : [],
      );
      if (fresh.length && !still) m.grown = { t0: now, fresh };
    }
    m.look = look;
  });

  /** Draws this instant; true while there is more to come. */
  const frame = useEffectEvent((): boolean => {
    const m = motion.current;
    const now = performance.now();
    const ms = TURN_MS / Math.max(1, m.queue.length);
    while (m.queue.length && now - m.t0 >= ms) {
      m.cube = turn(m.cube, m.queue.shift()!);
      m.t0 += ms;
    }
    const [move] = m.queue;
    const t = (now - m.t0) / ms;
    // Only the last one slows down: the others go on into the next.
    const eased = m.queue.length > 1 ? t : 1 - (1 - t) ** 3;
    const since = now - m.grown.t0 - LAND_MS;
    const faded = (now - m.fade.t0) / FADE_MS;
    const growing = m.grown.fresh.length > 0 && since < GROW_MS + 9 * NEXT_MS;
    draw(
      m.cube,
      move ? { move, t: eased } : undefined,
      growing
        ? (i) => {
            const k = m.grown.fresh.indexOf(i);
            if (k === -1) return 1;
            return Math.max(
              0,
              Math.min(1, (since - (k % 9) * NEXT_MS) / GROW_MS),
            );
          }
        : undefined,
      faded < 1 ? { from: m.fade.from, k: faded } : undefined,
    );
    return move !== undefined || growing || faded < 1;
  });

  // The canvas is an outside system: it is drawn after each render, and frame by frame while something moves.
  useEffect(() => {
    aim();
    let id = 0;
    const loop = () => {
      if (frame()) id = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(id);
  }, [cube, next, mark, look, angle]);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ro = new ResizeObserver(() => frame());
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
