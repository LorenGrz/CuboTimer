import { useEffect, useEffectEvent, useRef } from "react";
import { createPortal } from "react-dom";
import { COLOR } from "@/lib/learn/cube";
import { WORK } from "@/lib/learn/vision/camera";
import type { Fresh } from "@/lib/learn/vision/eye";

export const CAMERA_ID = "camara";

/** The nine stickers of a side leave the cube in the camera and land on the drawing, one after another. */
export function Fly({ fresh }: { fresh: Fresh }) {
  const box = useRef<HTMLDivElement>(null);
  const start = useEffectEvent(() => {
    const view = document.getElementById(CAMERA_ID);
    const mirrored = view?.dataset.mirrored === "true";
    const camera = view?.getBoundingClientRect();
    if (
      !camera ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return [];
    // The picture fills its box and what does not fit is left out, the same on both sides.
    const k = Math.max(camera.width / WORK.width, camera.height / WORK.height);
    const left = camera.x + (camera.width - WORK.width * k) / 2;
    const top = camera.y + (camera.height - WORK.height * k) / 2;
    const size = fresh.size * 0.86 * k;
    const angle = fresh.angle * (mirrored ? -1 : 1);
    return [...(box.current?.children ?? [])].flatMap((el, i) => {
      const end = document
        .querySelector(`[data-cell="${fresh.side}${i}"]`)
        ?.getBoundingClientRect();
      if (!end) return [];
      const at = fresh.at[i]!;
      const x = left + (mirrored ? WORK.width - at.x : at.x) * k;
      const y = top + at.y * k;
      const to = (px: number, py: number, s: number, a: number) =>
        `translate(${px - size / 2}px, ${py - size / 2}px) rotate(${a}rad) scale(${s})`;
      const same = { width: `${size}px`, height: `${size}px`, opacity: 1 };
      return el.animate(
        [
          { ...same, transform: to(x, y, 1, angle) },
          { ...same, transform: to(x, y - 24, 1.12, angle / 2), offset: 0.25 },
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
          duration: 640,
          delay: i * 35,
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
  // On the page itself: inside a column that is animated, "fixed" is measured from that column.
  return createPortal(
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
    </div>,
    document.body,
  );
}
